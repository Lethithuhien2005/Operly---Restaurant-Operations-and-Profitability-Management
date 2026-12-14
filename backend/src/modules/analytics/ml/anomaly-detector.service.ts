import { Injectable, NotFoundException } from '@nestjs/common';
import { AnomalySeverity, AnomalyStatus, AnomalyType } from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { FeatureExtractorService } from './feature-extractor.service.js';

export interface AnomalyFeatureComparison {
  key: 'daily_revenue' | 'ingredient_usage' | 'stock_wastage';
  observedValue: number;
  expectedValue: number;
  variancePct: number;
  unit: string;
}

@Injectable()
export class AnomalyDetectorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly featureExtractor: FeatureExtractorService,
  ) {}

  private computeNormalizedScore(detected: number, expected: number, severity: AnomalySeverity): number {
    if (expected > 0) {
      const ratio = Math.abs(detected - expected) / expected;
      const base = severity === AnomalySeverity.CRITICAL ? 0.88 : severity === AnomalySeverity.HIGH ? 0.78 : 0.62;
      return Number(Math.min(0.98, Math.max(0.45, base + Math.min(0.16, ratio * 0.2))).toFixed(2));
    }
    return severity === AnomalySeverity.CRITICAL ? 0.94 : severity === AnomalySeverity.HIGH ? 0.84 : 0.68;
  }

  async getAnomaliesReport() {
    const [anomalies, revenueSeries, invFeatures] = await Promise.all([
      this.prisma.aiAnomaly.findMany({ orderBy: { detectedAt: 'desc' } }),
      this.featureExtractor.extractDailyRevenueSeries(60),
      this.featureExtractor.extractInventoryAndConsumptionFeatures(30),
    ]);

    // 1. Daily Revenue feature comparison (Observed latest day vs Expected rolling average)
    const meanRev =
      revenueSeries.length > 0
        ? revenueSeries.reduce((s, r) => s + r.revenue, 0) / revenueSeries.length
        : 8500000;
    const peakOrLatestRev =
      revenueSeries.length > 0 ? revenueSeries[revenueSeries.length - 1].revenue : meanRev;
    const revVariancePct =
      meanRev > 0 ? Number((((peakOrLatestRev - meanRev) / meanRev) * 100).toFixed(1)) : 0;

    // 2. Ingredient Usage feature comparison (Observed cooking depletion vs Expected BOM)
    const totalActualUsage = invFeatures.reduce((s, i) => s + i.actualCookingOut, 0);
    const totalExpectedBom = invFeatures.reduce((s, i) => s + i.expectedBomUsage, 0);
    const usageVariancePct =
      totalExpectedBom > 0
        ? Number((((totalActualUsage - totalExpectedBom) / totalExpectedBom) * 100).toFixed(1))
        : 0;

    // 3. Stock Variance & Wastage feature comparison
    const totalSpoilage = invFeatures.reduce((s, i) => s + i.spoilageQty, 0);
    const expectedSpoilageCeiling = Math.max(2, Number((totalExpectedBom * 0.03).toFixed(2)));
    const wastageVariancePct =
      expectedSpoilageCeiling > 0
        ? Number((((totalSpoilage - expectedSpoilageCeiling) / expectedSpoilageCeiling) * 100).toFixed(1))
        : 0;

    const featureComparisons: AnomalyFeatureComparison[] = [
      {
        key: 'daily_revenue',
        observedValue: Math.round(peakOrLatestRev),
        expectedValue: Math.round(meanRev),
        variancePct: revVariancePct,
        unit: 'VND',
      },
      {
        key: 'ingredient_usage',
        observedValue: Number(totalActualUsage.toFixed(2)),
        expectedValue: Number(totalExpectedBom.toFixed(2)),
        variancePct: usageVariancePct,
        unit: 'units',
      },
      {
        key: 'stock_wastage',
        observedValue: Number(totalSpoilage.toFixed(2)),
        expectedValue: expectedSpoilageCeiling,
        variancePct: wastageVariancePct,
        unit: 'units',
      },
    ];

    const enrichedItems = anomalies.map((a) => {
      const detectedValue = Number(a.detectedValue);
      const expectedValue = Number(a.expectedValue);
      const score = this.computeNormalizedScore(detectedValue, expectedValue, a.severity);
      return {
        ...a,
        detectedValue,
        expectedValue,
        anomalyScore: score,
        score100: Math.round(score * 100),
      };
    });

    const topAlert =
      enrichedItems.find((i) => i.status === AnomalyStatus.OPEN) || enrichedItems[0] || null;

    return {
      summary: {
        total: enrichedItems.length,
        critical: enrichedItems.filter((a) => a.severity === AnomalySeverity.CRITICAL).length,
        high: enrichedItems.filter((a) => a.severity === AnomalySeverity.HIGH).length,
        open: enrichedItems.filter(
          (a) => a.status === AnomalyStatus.OPEN || a.status === AnomalyStatus.INVESTIGATING,
        ).length,
      },
      topAlert,
      featureComparisons,
      items: enrichedItems,
    };
  }

  async scanAndPersistAnomalies() {
    const [invFeatures, revenueSeries, existingAnomalies] = await Promise.all([
      this.featureExtractor.extractInventoryAndConsumptionFeatures(30),
      this.featureExtractor.extractDailyRevenueSeries(60),
      this.prisma.aiAnomaly.findMany(),
    ]);

    const hasExisting = (type: AnomalyType, snippet: string) =>
      existingAnomalies.some((a) => a.anomalyType === type && a.description.includes(snippet));

    const created = [];

    for (const inv of invFeatures) {
      if (inv.currentStock <= inv.minAlertThreshold * 0.5) {
        const snippet = `stock depletion detected for ${inv.itemName}`;
        if (!hasExisting(AnomalyType.INVENTORY, inv.itemName)) {
          const item = await this.prisma.aiAnomaly.create({
            data: {
              anomalyType: AnomalyType.INVENTORY,
              description: `Severe ${snippet}: current stock ${inv.currentStock} ${inv.unit} vs threshold ${inv.minAlertThreshold} ${inv.unit}`,
              severity: inv.currentStock <= 0 ? AnomalySeverity.CRITICAL : AnomalySeverity.HIGH,
              detectedValue: inv.currentStock,
              expectedValue: inv.minAlertThreshold,
              status: AnomalyStatus.OPEN,
            },
          });
          created.push(item);
        }
      }

      if (inv.expectedBomUsage > 0 && inv.actualCookingOut > inv.expectedBomUsage * 1.25) {
        if (!hasExisting(AnomalyType.CONSUMPTION, inv.itemName)) {
          const item = await this.prisma.aiAnomaly.create({
            data: {
              anomalyType: AnomalyType.CONSUMPTION,
              description: `Abnormal ingredient usage for ${inv.itemName}: observed ${inv.actualCookingOut} ${inv.unit} vs BOM expected ${inv.expectedBomUsage} ${inv.unit}`,
              severity: AnomalySeverity.HIGH,
              detectedValue: inv.actualCookingOut,
              expectedValue: inv.expectedBomUsage,
              status: AnomalyStatus.OPEN,
            },
          });
          created.push(item);
        }
      }
    }

    if (revenueSeries.length >= 3) {
      const avgRev = revenueSeries.reduce((s, r) => s + r.revenue, 0) / revenueSeries.length;
      const latest = revenueSeries[revenueSeries.length - 1];
      if (avgRev > 0 && Math.abs(latest.revenue - avgRev) / avgRev >= 0.25) {
        if (!hasExisting(AnomalyType.REVENUE, latest.date)) {
          const item = await this.prisma.aiAnomaly.create({
            data: {
              anomalyType: AnomalyType.REVENUE,
              description: `Daily revenue variance spike on ${latest.date}: observed ${Math.round(latest.revenue)} VND vs expected ${Math.round(avgRev)} VND`,
              severity: AnomalySeverity.HIGH,
              detectedValue: Math.round(latest.revenue),
              expectedValue: Math.round(avgRev),
              status: AnomalyStatus.OPEN,
            },
          });
          created.push(item);
        }
      }
    }

    return {
      scannedAt: new Date().toISOString(),
      newAnomaliesDetected: created.length,
      created,
    };
  }

  async updateAnomalyStatus(id: string, status: AnomalyStatus) {
    const existing = await this.prisma.aiAnomaly.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Anomaly ${id} not found`);

    return this.prisma.aiAnomaly.update({
      where: { id },
      data: { status },
    });
  }
}
