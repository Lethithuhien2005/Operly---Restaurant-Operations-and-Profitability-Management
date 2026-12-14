import { Injectable } from '@nestjs/common';
import { OrderItemStatus, OrderStatus, StockMovementType } from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../prisma/prisma.service.js';

export interface DailyRevenuePoint {
  date: string;
  weekday: number; // 0 = Sun .. 6 = Sat
  revenue: number;
  orderCount: number;
}

export interface DishDemandFeature {
  menuItemId: string;
  name: string;
  category: string;
  price: number;
  costPrice: number;
  totalSold: number;
  dailyAvgVelocity: number;
  isRecommendable: boolean;
  isAvailable: boolean;
  recipeCount: number;
}

export interface InventoryUsageFeature {
  id: string;
  itemName: string;
  unit: string;
  currentStock: number;
  minAlertThreshold: number;
  actualCookingOut: number;
  expectedBomUsage: number;
  spoilageQty: number;
  latestUnitPrice: number;
}

@Injectable()
export class FeatureExtractorService {
  constructor(private readonly prisma: PrismaService) {}

  async extractDailyRevenueSeries(lookbackDays = 60): Promise<DailyRevenuePoint[]> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - lookbackDays);

    const orders = await this.prisma.order.findMany({
      where: {
        status: { not: OrderStatus.CANCELLED },
        createdAt: { gte: cutoff },
      },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true, totalAmount: true },
    });

    // If recent window is sparse, include all historical non-cancelled orders for training stability
    const sourceOrders =
      orders.length >= 7
        ? orders
        : await this.prisma.order.findMany({
            where: { status: { not: OrderStatus.CANCELLED } },
            orderBy: { createdAt: 'asc' },
            select: { createdAt: true, totalAmount: true },
          });

    const dailyMap = new Map<string, DailyRevenuePoint>();
    for (const order of sourceOrders) {
      const dt = new Date(order.createdAt);
      const dateStr = dt.toISOString().slice(0, 10);
      const existing = dailyMap.get(dateStr) || {
        date: dateStr,
        weekday: dt.getUTCDay(),
        revenue: 0,
        orderCount: 0,
      };
      existing.revenue += Number(order.totalAmount || 0);
      existing.orderCount += 1;
      dailyMap.set(dateStr, existing);
    }

    return Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  }

  async extractDishDemandFeatures(lookbackDays = 30): Promise<DishDemandFeature[]> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - lookbackDays);

    const [menuItems, recentOrderItems] = await Promise.all([
      this.prisma.menuItem.findMany({
        include: {
          category: { select: { name: true } },
          _count: { select: { recipes: true } },
        },
      }),
      this.prisma.orderItem.findMany({
        where: {
          itemStatus: { not: OrderItemStatus.REJECTED },
          createdAt: { gte: cutoff },
        },
        select: { menuItemId: true, quantity: true },
      }),
    ]);

    const sourceItems =
      recentOrderItems.length > 0
        ? recentOrderItems
        : await this.prisma.orderItem.findMany({
            where: { itemStatus: { not: OrderItemStatus.REJECTED } },
            select: { menuItemId: true, quantity: true },
          });

    const soldMap = new Map<string, number>();
    for (const oi of sourceItems) {
      soldMap.set(oi.menuItemId, (soldMap.get(oi.menuItemId) || 0) + oi.quantity);
    }

    const activeDays = Math.max(7, Math.min(lookbackDays, 30));
    return menuItems.map((m) => {
      const totalSold = soldMap.get(m.id) || 0;
      const price = Number(m.price || 0);
      return {
        menuItemId: m.id,
        name: m.name,
        category: m.category?.name || 'General',
        price,
        costPrice: m.costPrice ? Number(m.costPrice) : Math.round(price * 0.35),
        totalSold,
        dailyAvgVelocity: Number((totalSold / activeDays).toFixed(3)),
        isRecommendable: m.isRecommendable,
        isAvailable: m.isAvailable,
        recipeCount: m._count?.recipes || 0,
      };
    });
  }

  async extractInventoryAndConsumptionFeatures(lookbackDays = 30): Promise<InventoryUsageFeature[]> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - lookbackDays);

    const [inventoryItems, recipes, orderItems, movements, latestReceipts] = await Promise.all([
      this.prisma.inventoryItem.findMany({ orderBy: { itemName: 'asc' } }),
      this.prisma.recipe.findMany(),
      this.prisma.orderItem.findMany({
        where: {
          itemStatus: { notIn: [OrderItemStatus.REJECTED, OrderItemStatus.PENDING] },
          createdAt: { gte: cutoff },
        },
        select: { menuItemId: true, quantity: true },
      }),
      this.prisma.stockMovement.findMany({
        where: { createdAt: { gte: cutoff } },
        select: { inventoryItemId: true, movementType: true, quantity: true },
      }),
      this.prisma.stockReceiptDetail.findMany({
        orderBy: { stockReceipt: { createdAt: 'desc' } },
        select: { inventoryItemId: true, unitPrice: true },
      }),
    ]);

    const qtySoldByDish = new Map<string, number>();
    for (const oi of orderItems) {
      qtySoldByDish.set(oi.menuItemId, (qtySoldByDish.get(oi.menuItemId) || 0) + oi.quantity);
    }

    const expectedByInv = new Map<string, number>();
    for (const r of recipes) {
      const dishSold = qtySoldByDish.get(r.menuItemId) || 0;
      expectedByInv.set(
        r.inventoryItemId,
        (expectedByInv.get(r.inventoryItemId) || 0) + dishSold * Number(r.quantityRequired),
      );
    }

    const cookingOutByInv = new Map<string, number>();
    const spoilageByInv = new Map<string, number>();
    for (const m of movements) {
      const absQty = Math.abs(Number(m.quantity || 0));
      if (m.movementType === StockMovementType.OUT_COOKING) {
        cookingOutByInv.set(m.inventoryItemId, (cookingOutByInv.get(m.inventoryItemId) || 0) + absQty);
      } else if (m.movementType === StockMovementType.WASTE_SPOILED) {
        spoilageByInv.set(m.inventoryItemId, (spoilageByInv.get(m.inventoryItemId) || 0) + absQty);
      }
    }

    const latestPriceMap = new Map<string, number>();
    for (const rec of latestReceipts) {
      if (!latestPriceMap.has(rec.inventoryItemId)) {
        latestPriceMap.set(rec.inventoryItemId, Number(rec.unitPrice || 0));
      }
    }

    return inventoryItems.map((inv) => ({
      id: inv.id,
      itemName: inv.itemName,
      unit: inv.unit,
      currentStock: Number(inv.currentStock),
      minAlertThreshold: Number(inv.minAlertThreshold),
      actualCookingOut: Number((cookingOutByInv.get(inv.id) || 0).toFixed(3)),
      expectedBomUsage: Number((expectedByInv.get(inv.id) || 0).toFixed(3)),
      spoilageQty: Number((spoilageByInv.get(inv.id) || 0).toFixed(3)),
      latestUnitPrice: latestPriceMap.get(inv.id) || 0,
    }));
  }
}
