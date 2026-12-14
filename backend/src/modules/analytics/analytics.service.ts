import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  AnomalyStatus,
  RecommendationStatus,
} from '../../generated/prisma/enums.js';
import { ForecastTrainerService } from './ml/forecast-trainer.service.js';
import { AnomalyDetectorService } from './ml/anomaly-detector.service.js';
import { RecommendationEngineService } from './ml/recommendation-engine.service.js';

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly forecastTrainer: ForecastTrainerService,
    private readonly anomalyDetector: AnomalyDetectorService,
    private readonly recommendationEngine: RecommendationEngineService,
  ) {}

  async getDashboardSummary() {
    const [
      orders,
      bills,
      menuItems,
      inventoryItems,
      tables,
      reservations,
      anomalies,
      recommendations,
      orderItems,
    ] = await Promise.all([
      this.prisma.order.findMany({ include: { orderItems: true } }),
      this.prisma.bill.findMany(),
      this.prisma.menuItem.findMany({ include: { category: true, recipes: { include: { inventoryItem: true } } } }),
      this.prisma.inventoryItem.findMany(),
      this.prisma.table.findMany(),
      this.prisma.reservation.findMany({ where: { status: { in: ['PENDING', 'CONFIRMED'] } } }),
      this.prisma.aiAnomaly.findMany({ orderBy: { detectedAt: 'desc' } }),
      this.prisma.aiRecommendation.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.orderItem.findMany({ include: { menuItem: { include: { category: true } } } }),
    ]);

    const totalRevenueFromBills = bills
      .filter((b) => b.status === 'PAID')
      .reduce((sum, b) => sum + Number(b.finalAmount), 0);
    const totalRevenueFromOrders = orders
      .filter((o) => o.status !== 'CANCELLED')
      .reduce((sum, o) => sum + Number(o.totalAmount), 0);
    const totalRevenue = totalRevenueFromBills > 0 ? totalRevenueFromBills : totalRevenueFromOrders;

    const totalOrders = orders.length;
    const activeOrders = orders.filter((o) => ['CREATED', 'CONFIRMED', 'IN_PROGRESS', 'SERVED'].includes(o.status)).length;
    const occupiedTables = tables.filter((t) => t.status === 'OCCUPIED').length;
    const lowStockItems = inventoryItems.filter((i) => Number(i.currentStock) <= Number(i.minAlertThreshold));

    // Top selling dishes from orderItems
    const dishSalesMap = new Map<string, { id: string; name: string; category: string; qty: number; revenue: number; cost: number }>();
    for (const oi of orderItems) {
      if (oi.itemStatus === 'REJECTED') continue;
      const key = oi.menuItemId;
      const prev = dishSalesMap.get(key) || {
        id: key,
        name: oi.menuItem?.name || 'Unknown Dish',
        category: oi.menuItem?.category?.name || 'General',
        qty: 0,
        revenue: 0,
        cost: 0,
      };
      prev.qty += oi.quantity;
      prev.revenue += Number(oi.unitPrice) * oi.quantity;
      prev.cost += Number(oi.costPrice || oi.menuItem?.costPrice || Number(oi.unitPrice) * 0.35) * oi.quantity;
      dishSalesMap.set(key, prev);
    }

    // If orderItems is sparse, include menuItems baseline so manager sees full catalog analytics
    const topDishes = Array.from(dishSalesMap.values()).sort((a, b) => b.revenue - a.revenue);
    const totalCost = topDishes.reduce((s, d) => s + d.cost, 0);
    const grossProfit = totalRevenue - totalCost;
    const grossMarginPct = totalRevenue > 0 ? Number(((grossProfit / totalRevenue) * 100).toFixed(1)) : 0;

    return {
      kpis: {
        totalRevenue,
        grossProfit,
        grossMarginPct,
        totalCost,
        totalOrders,
        activeOrders,
        occupiedTables,
        totalTables: tables.length,
        pendingReservations: reservations.length,
        lowStockCount: lowStockItems.length,
        totalMenuItems: menuItems.length,
        openAnomaliesCount: anomalies.filter((a) => a.status === 'OPEN' || a.status === 'INVESTIGATING').length,
        pendingRecommendationsCount: recommendations.filter((r) => r.status === 'PENDING').length,
      },
      topDishes: topDishes.slice(0, 8),
      lowStockItems: lowStockItems.map((i) => ({
        id: i.id,
        itemName: i.itemName,
        unit: i.unit,
        currentStock: Number(i.currentStock),
        minAlertThreshold: Number(i.minAlertThreshold),
      })),
      recentAnomalies: anomalies.slice(0, 5),
      pendingRecommendations: recommendations.filter((r) => r.status === 'PENDING').slice(0, 5),
    };
  }

  async getRevenueAnalytics(period: 'daily' | 'weekly' | 'monthly' = 'daily') {
    const [orders, bills, menuItems, orderItems] = await Promise.all([
      this.prisma.order.findMany({ orderBy: { createdAt: 'asc' } }),
      this.prisma.bill.findMany({ orderBy: { createdAt: 'asc' } }),
      this.prisma.menuItem.findMany({ include: { category: true } }),
      this.prisma.orderItem.findMany({ include: { menuItem: { include: { category: true } } } }),
    ]);

    // Group revenue by bucket
    const bucketMap = new Map<string, { label: string; revenue: number; cost: number; profit: number; orders: number }>();

    for (const o of orders) {
      if (o.status === 'CANCELLED') continue;
      const d = new Date(o.createdAt);
      let label: string;
      if (period === 'monthly') {
        label = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      } else if (period === 'weekly') {
        const weekStart = new Date(d);
        weekStart.setDate(d.getDate() - d.getDay());
        label = `Wk ${weekStart.toISOString().slice(5, 10)}`;
      } else {
        label = d.toISOString().slice(0, 10);
      }

      const rev = Number(o.totalAmount);
      const estCost = rev * 0.34;
      const prev = bucketMap.get(label) || { label, revenue: 0, cost: 0, profit: 0, orders: 0 };
      prev.revenue += rev;
      prev.cost += estCost;
      prev.profit += rev - estCost;
      prev.orders += 1;
      bucketMap.set(label, prev);
    }

    const totalRevenue = Array.from(bucketMap.values()).reduce((s, b) => s + b.revenue, 0);
    const totalCost = Array.from(bucketMap.values()).reduce((s, b) => s + b.cost, 0);
    const totalOrders = Array.from(bucketMap.values()).reduce((s, b) => s + b.orders, 0);

    // Dish breakdown
    const dishStats = new Map<string, { id: string; name: string; category: string; unitsSold: number; revenue: number; cogs: number; profit: number; marginPct: number }>();
    for (const m of menuItems) {
      dishStats.set(m.id, {
        id: m.id,
        name: m.name,
        category: m.category?.name || 'General',
        unitsSold: 0,
        revenue: 0,
        cogs: 0,
        profit: 0,
        marginPct: 0,
      });
    }

    for (const oi of orderItems) {
      if (oi.itemStatus === 'REJECTED') continue;
      const existing = dishStats.get(oi.menuItemId);
      if (existing) {
        const rev = Number(oi.unitPrice) * oi.quantity;
        const cogs = Number(oi.costPrice || Number(oi.unitPrice) * 0.35) * oi.quantity;
        existing.unitsSold += oi.quantity;
        existing.revenue += rev;
        existing.cogs += cogs;
        existing.profit = existing.revenue - existing.cogs;
        existing.marginPct = existing.revenue > 0 ? Number(((existing.profit / existing.revenue) * 100).toFixed(1)) : 0;
      }
    }

    const dishes = Array.from(dishStats.values()).sort((a, b) => b.revenue - a.revenue);

    return {
      period,
      summary: {
        totalRevenue,
        totalCost,
        grossProfit: totalRevenue - totalCost,
        grossMarginPct: totalRevenue > 0 ? Number((((totalRevenue - totalCost) / totalRevenue) * 100).toFixed(1)) : 0,
        totalOrders,
        avgTicketSize: totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0,
        paidBillsCount: bills.filter((b) => b.status === 'PAID').length,
      },
      timeline: Array.from(bucketMap.values()),
      dishes,
    };
  }

  async getRevenueForecast(horizon: '7d' | '4w' | '3m' = '7d') {
    return this.forecastTrainer.generateRevenueForecast(horizon);
  }

  async getDemandForecast(days = 7) {
    return this.forecastTrainer.generateDishDemandForecast(days);
  }

  async getProfitabilityAnalysis() {
    const [dbProfit, menuItems, orderItems, latestReceipts] = await Promise.all([
      this.prisma.dishProfitability.findMany({ include: { menuItem: { include: { category: true } } } }),
      this.prisma.menuItem.findMany({
        include: {
          category: true,
          recipes: { include: { inventoryItem: true } },
        },
      }),
      this.prisma.orderItem.findMany(),
      this.prisma.stockReceiptDetail.findMany({
        orderBy: { stockReceipt: { createdAt: 'desc' } },
      }),
    ]);

    const latestUnitPriceByInv = new Map<string, number>();
    for (const r of latestReceipts) {
      if (!latestUnitPriceByInv.has(r.inventoryItemId)) {
        latestUnitPriceByInv.set(r.inventoryItemId, Number(r.unitPrice));
      }
    }

    const soldMap = new Map<string, { qty: number; revenue: number; cost: number }>();
    for (const oi of orderItems) {
      if (oi.itemStatus === 'REJECTED') continue;
      const prev = soldMap.get(oi.menuItemId) || { qty: 0, revenue: 0, cost: 0 };
      prev.qty += oi.quantity;
      prev.revenue += Number(oi.unitPrice) * oi.quantity;
      prev.cost += Number(oi.costPrice) * oi.quantity;
      soldMap.set(oi.menuItemId, prev);
    }

    const items = menuItems.map((m) => {
      const sales = soldMap.get(m.id);
      const dbRow = dbProfit.find((p) => p.menuItemId === m.id);
      const unitPrice = Number(m.price);

      // Compute BOM ingredient cost from recipes + latest stock receipt unit prices if available
      let bomUnitCost = 0;
      if (m.recipes.length > 0) {
        for (const rec of m.recipes) {
          const ingUnitCost = latestUnitPriceByInv.get(rec.inventoryItemId) || 0;
          bomUnitCost += Number(rec.quantityRequired) * ingUnitCost;
        }
      }

      const costSource =
        bomUnitCost > 0
          ? 'BOM_RECIPE'
          : m.costPrice
          ? 'MENU_COST_PRICE'
          : 'ESTIMATED_35_PCT';

      const unitCost =
        bomUnitCost > 0
          ? Math.round(bomUnitCost)
          : m.costPrice
          ? Number(m.costPrice)
          : Math.round(unitPrice * 0.35);

      const unitsSold = sales?.qty ?? dbRow?.totalQuantitySold ?? 0;
      const totalRevenue = sales?.revenue ?? (dbRow ? Number(dbRow.totalRevenue) : 0);
      const totalCost = sales?.cost ?? (dbRow ? Number(dbRow.totalCost) : unitsSold * unitCost);
      const grossProfit = totalRevenue - totalCost;
      const unitMarginPct = unitPrice > 0 ? Number((((unitPrice - unitCost) / unitPrice) * 100).toFixed(1)) : 0;
      const realizedMarginPct = totalRevenue > 0 ? Number(((grossProfit / totalRevenue) * 100).toFixed(1)) : unitMarginPct;

      // BCG Menu Engineering Matrix
      const isHighMargin = unitMarginPct >= 60;
      const isPopular = unitsSold >= 2;
      const classification =
        isHighMargin && isPopular
          ? 'Star'
          : !isHighMargin && isPopular
          ? 'Plowhorse'
          : isHighMargin && !isPopular
          ? 'Puzzle'
          : 'Dog';

      return {
        menuItemId: m.id,
        name: m.name,
        category: m.category?.name || 'General',
        unitPrice,
        unitCost,
        costSource,
        unitProfit: unitPrice - unitCost,
        unitsSold,
        totalRevenue,
        totalCost,
        grossProfit,
        profitMarginPct: realizedMarginPct,
        classification,
        recipeCount: m.recipes.length,
      };
    });

    const totalRevenue = items.reduce((s, i) => s + i.totalRevenue, 0);
    const totalCost = items.reduce((s, i) => s + i.totalCost, 0);
    const grossProfit = totalRevenue - totalCost;

    return {
      summary: {
        totalRevenue,
        totalCost,
        grossProfit,
        profitType: 'Gross Profit (Revenue - COGS); Net Profit excludes unmodeled operating overhead.',
        averageMarginPct: totalRevenue > 0 ? Number(((grossProfit / totalRevenue) * 100).toFixed(1)) : 0,
        starsCount: items.filter((i) => i.classification === 'Star').length,
        dogsCount: items.filter((i) => i.classification === 'Dog').length,
      },
      items: items.sort((a, b) => b.grossProfit - a.grossProfit),
    };
  }

  async getInventoryIntelligence(days = 7) {
    const [inventoryItems, recipes, demandData] = await Promise.all([
      this.prisma.inventoryItem.findMany({
        include: {
          recipes: { include: { menuItem: true } },
        },
        orderBy: { itemName: 'asc' },
      }),
      this.prisma.recipe.findMany({ include: { menuItem: true, inventoryItem: true } }),
      this.getDemandForecast(days),
    ]);

    const demandByDish = new Map<string, number>();
    for (const d of demandData.items) {
      demandByDish.set(d.menuItemId, d.predictedQty);
    }

    const leadTimeDays = 2;
    const items = inventoryItems.map((inv) => {
      let predictedRequirement = 0;
      const linkedDishes: Array<{ dishName: string; qtyPerServing: number; predictedServings: number }> = [];

      for (const r of recipes) {
        if (r.inventoryItemId === inv.id) {
          const servings = demandByDish.get(r.menuItemId) || 0;
          const qtyPerServing = Number(r.quantityRequired);
          predictedRequirement += servings * qtyPerServing;
          linkedDishes.push({
            dishName: r.menuItem?.name || 'Dish',
            qtyPerServing,
            predictedServings: servings,
          });
        }
      }

      const currentStock = Number(inv.currentStock);
      const minThreshold = Number(inv.minAlertThreshold);
      const avgDailyDemand = Number((predictedRequirement / Math.max(days, 1)).toFixed(3));
      const safetyStock = Number((minThreshold * 1.2).toFixed(2));
      const reorderPoint = Number((avgDailyDemand * leadTimeDays + safetyStock).toFixed(2));
      const shortage = Math.max(0, Number((predictedRequirement - currentStock).toFixed(2)));
      const recommendedOrderQty =
        currentStock <= reorderPoint ? Math.max(shortage, Number((reorderPoint * 1.5 - currentStock).toFixed(2))) : 0;

      let status = 'Optimal';
      let risk = 'Low';
      if (currentStock <= minThreshold * 0.5 || currentStock <= 0) {
        status = 'Critical Low';
        risk = 'High';
      } else if (currentStock <= reorderPoint || shortage > 0) {
        status = 'Reorder Required';
        risk = 'Medium';
      } else if (predictedRequirement > 0 && currentStock > predictedRequirement * 3) {
        status = 'Overstock Risk';
        risk = 'Medium';
      }

      return {
        id: inv.id,
        itemName: inv.itemName,
        unit: inv.unit,
        currentStock,
        minAlertThreshold: minThreshold,
        safetyStock,
        reorderPoint,
        avgDailyDemand,
        predictedRequirement: Number(predictedRequirement.toFixed(2)),
        shortage,
        recommendedOrderQty,
        status,
        risk,
        linkedDishes,
      };
    });

    return {
      days,
      leadTimeDays,
      formula: 'ROP = (AverageDailyDemand × LeadTime) + SafetyStock',
      summary: {
        totalItems: items.length,
        criticalCount: items.filter((i) => i.status === 'Critical Low').length,
        reorderCount: items.filter((i) => i.status === 'Reorder Required').length,
        overstockCount: items.filter((i) => i.status === 'Overstock Risk').length,
      },
      items,
    };
  }

  async getAnomalies() {
    return this.anomalyDetector.getAnomaliesReport();
  }

  async runAnomalyScan() {
    return this.anomalyDetector.scanAndPersistAnomalies();
  }

  async updateAnomalyStatus(id: string, status: AnomalyStatus) {
    return this.anomalyDetector.updateAnomalyStatus(id, status);
  }

  async getRecommendations() {
    return this.recommendationEngine.getRecommendations();
  }

  async updateRecommendationStatus(id: string, status: RecommendationStatus | string) {
    return this.recommendationEngine.updateRecommendationStatus(id, status);
  }

  async trainAndRefreshMlInsights() {
    const [forecastTrain, anomalyScan, recs] = await Promise.all([
      this.forecastTrainer.persistTrainedForecasts(),
      this.anomalyDetector.scanAndPersistAnomalies(),
      this.recommendationEngine.getRecommendations(),
    ]);
    return {
      trainedAt: new Date().toISOString(),
      forecastTrain,
      anomalyScan,
      recommendationsTotal: recs.summary.total,
    };
  }
}
