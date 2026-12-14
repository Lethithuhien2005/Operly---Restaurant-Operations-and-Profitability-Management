import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AnomalyStatus,
  RecommendationPriority,
  RecommendationStatus,
  RecommendationType,
} from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { FeatureExtractorService } from './feature-extractor.service.js';

export type RecommendationSourceModule =
  | 'Demand'
  | 'Inventory'
  | 'Revenue'
  | 'Profitability'
  | 'Anomaly';

@Injectable()
export class RecommendationEngineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly featureExtractor: FeatureExtractorService,
  ) {}

  private mapSourceModule(recType: RecommendationType, title: string): RecommendationSourceModule {
    const lower = title.toLowerCase();
    if (recType === RecommendationType.INVENTORY) return 'Inventory';
    if (recType === RecommendationType.PRICING) return 'Profitability';
    if (recType === RecommendationType.STAFFING || lower.includes('demand') || lower.includes('peak')) {
      return 'Demand';
    }
    if (lower.includes('anomaly') || lower.includes('spoilage') || lower.includes('variance')) {
      return 'Anomaly';
    }
    if (recType === RecommendationType.BUSINESS) return 'Revenue';
    return 'Demand';
  }

  private normalizeIncomingStatus(statusInput: string): RecommendationStatus {
    const upper = String(statusInput || '').trim().toUpperCase();
    if (upper === 'APPROVED' || upper === 'ACCEPTED') return RecommendationStatus.ACCEPTED;
    if (upper === 'DISMISSED' || upper === 'REJECTED') return RecommendationStatus.REJECTED;
    if (upper === 'COMPLETED') return RecommendationStatus.COMPLETED;
    return RecommendationStatus.PENDING;
  }

  /**
   * Generates rules from live DB metrics while guaranteeing zero duplicates:
   * checks ALL historical statuses (PENDING, ACCEPTED, REJECTED, COMPLETED) before creating.
   */
  async getRecommendations() {
    const [existingAll, invFeatures, dishFeatures, openAnomalies] = await Promise.all([
      this.prisma.aiRecommendation.findMany({ orderBy: { createdAt: 'desc' } }),
      this.featureExtractor.extractInventoryAndConsumptionFeatures(30),
      this.featureExtractor.extractDishDemandFeatures(30),
      this.prisma.aiAnomaly.findMany({ where: { status: AnomalyStatus.OPEN } }),
    ]);

    const existsAnywhere = (relatedEntityId: string | null, titleSnippet: string) =>
      existingAll.some(
        (r) =>
          (relatedEntityId && r.relatedEntityId === relatedEntityId) ||
          r.title.toLowerCase() === titleSnippet.toLowerCase(),
      );

    // Rule 1: Critical low inventory reorder recommendations
    for (const inv of invFeatures) {
      if (inv.currentStock <= inv.minAlertThreshold * 1.2) {
        const title = `Restock ${inv.itemName} immediately`;
        if (!existsAnywhere(inv.id, title)) {
          const safetyStock = Number((inv.minAlertThreshold * 1.2).toFixed(2));
          const recommendedPo = Number(Math.max(inv.minAlertThreshold * 1.5 - inv.currentStock, 5).toFixed(2));
          const created = await this.prisma.aiRecommendation.create({
            data: {
              recommendationType: RecommendationType.INVENTORY,
              title,
              description: `Stock (${inv.currentStock} ${inv.unit}) is below Safety Stock (${safetyStock} ${inv.unit}). Recommended purchase order: +${recommendedPo} ${inv.unit}.`,
              priority: inv.currentStock <= inv.minAlertThreshold * 0.5
                ? RecommendationPriority.CRITICAL
                : RecommendationPriority.HIGH,
              relatedEntityId: inv.id,
              status: RecommendationStatus.PENDING,
            },
          });
          existingAll.unshift(created);
        }
      }
    }

    // Rule 2: High-demand staffing / prep recommendation
    const topDish = [...dishFeatures].sort((a, b) => b.totalSold - a.totalSold)[0];
    if (topDish && topDish.totalSold > 0) {
      const demandTitle = `Increase prep capacity for top-selling ${topDish.name}`;
      if (!existsAnywhere(topDish.menuItemId, demandTitle)) {
        const created = await this.prisma.aiRecommendation.create({
          data: {
            recommendationType: RecommendationType.STAFFING,
            title: demandTitle,
            description: `${topDish.name} reached ${topDish.totalSold} portions sold (~${topDish.dailyAvgVelocity}/day). Pre-batch mise-en-place +20% before weekend dinner service.`,
            priority: RecommendationPriority.HIGH,
            relatedEntityId: topDish.menuItemId,
            status: RecommendationStatus.PENDING,
          },
        });
        existingAll.unshift(created);
      }
    }

    // Rule 3: Low-margin pricing review
    const lowMarginDish = dishFeatures.find(
      (d) => d.price > 0 && (d.price - d.costPrice) / d.price < 0.55,
    );
    if (lowMarginDish) {
      const marginPct = Math.round(((lowMarginDish.price - lowMarginDish.costPrice) / lowMarginDish.price) * 100);
      const pricingTitle = `Review margin & menu pricing for ${lowMarginDish.name}`;
      if (!existsAnywhere(lowMarginDish.menuItemId, pricingTitle)) {
        const created = await this.prisma.aiRecommendation.create({
          data: {
            recommendationType: RecommendationType.PRICING,
            title: pricingTitle,
            description: `Current gross margin is ${marginPct}% (target >= 60%). Consider +8% price adjustment or portion cost audit.`,
            priority: RecommendationPriority.MEDIUM,
            relatedEntityId: lowMarginDish.menuItemId,
            status: RecommendationStatus.PENDING,
          },
        });
        existingAll.unshift(created);
      }
    }

    // Rule 4: Open anomaly investigation rule
    if (openAnomalies.length > 0) {
      const firstAnomaly = openAnomalies[0];
      const anomalyRuleTitle = 'Audit open stock variance & wastage anomaly';
      if (!existsAnywhere(firstAnomaly.id, anomalyRuleTitle)) {
        const created = await this.prisma.aiRecommendation.create({
          data: {
            recommendationType: RecommendationType.BUSINESS,
            title: anomalyRuleTitle,
            description: `${openAnomalies.length} open operational anomaly alert(s) require shift audit and variance reconciliation.`,
            priority: RecommendationPriority.HIGH,
            relatedEntityId: firstAnomaly.id,
            status: RecommendationStatus.PENDING,
          },
        });
        existingAll.unshift(created);
      }
    }

    // Deduplicate in-memory display by title/entity while preserving rule index
    const seenKeys = new Set<string>();
    const uniqueItems = existingAll.filter((r) => {
      const key = `${r.relatedEntityId || ''}:${r.title.toLowerCase()}`;
      if (seenKeys.has(key)) return false;
      seenKeys.add(key);
      return true;
    });

    const formattedItems = uniqueItems.map((r, idx) => ({
      ...r,
      ruleCode: `RULE-${String(idx + 1).padStart(2, '0')}`,
      sourceModule: this.mapSourceModule(r.recommendationType, r.title),
    }));

    return {
      summary: {
        total: formattedItems.length,
        pending: formattedItems.filter((r) => r.status === RecommendationStatus.PENDING).length,
        accepted: formattedItems.filter((r) => r.status === RecommendationStatus.ACCEPTED).length,
        rejected: formattedItems.filter((r) => r.status === RecommendationStatus.REJECTED).length,
        completed: formattedItems.filter((r) => r.status === RecommendationStatus.COMPLETED).length,
      },
      items: formattedItems,
    };
  }

  async updateRecommendationStatus(id: string, statusInput: string) {
    const existing = await this.prisma.aiRecommendation.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Recommendation ${id} not found`);

    const normalizedStatus = this.normalizeIncomingStatus(statusInput);
    const updated = await this.prisma.aiRecommendation.update({
      where: { id },
      data: { status: normalizedStatus },
    });

    return {
      ...updated,
      sourceModule: this.mapSourceModule(updated.recommendationType, updated.title),
    };
  }
}
