import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderItemStatus, OrderStatus, SessionStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { KitchenQueryDto } from './dto/kitchen-query.dto.js';
import { BatchUpdateKitchenStatusDto } from './dto/batch-update-kitchen-status.dto.js';
import { CreateSpoilageLogDto } from './dto/create-spoilage-log.dto.js';
import { SpoilageQueryDto } from './dto/spoilage-query.dto.js';

@Injectable()
export class KitchenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
  ) {}

  /**
   * Retrieves active tickets and order items currently in kitchen preparation stages (PENDING, COOKING, READY)
   */
  async getKitchenQueue(query: KitchenQueryDto) {
    const activeStatuses = query.status
      ? [query.status]
      : [OrderItemStatus.PENDING, OrderItemStatus.COOKING, OrderItemStatus.READY];

    const orders = await this.prisma.order.findMany({
      where: {
        status: { in: [OrderStatus.CREATED, OrderStatus.CONFIRMED, OrderStatus.IN_PROGRESS] },
        session: {
          status: { in: [SessionStatus.OPEN, SessionStatus.PAYING] },
        },
        orderItems: {
          some: {
            itemStatus: { in: activeStatuses },
          },
        },
      },
      include: {
        session: {
          include: {
            table: {
              select: { id: true, tableNumber: true, floor: true },
            },
          },
        },
        orderItems: {
          where: {
            itemStatus: { in: activeStatuses },
            menuItem: query.category
              ? {
                  category: {
                    name: { contains: query.category, mode: 'insensitive' },
                  },
                }
              : undefined,
          },
          include: {
            menuItem: {
              select: {
                id: true,
                name: true,
                imageUrl: true,
                categoryId: true,
                category: { select: { name: true } },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return orders.map((order) => {
      const elapsedMinutes = Math.floor(
        (Date.now() - new Date(order.createdAt).getTime()) / 60000,
      );

      return {
        orderId: order.id,
        orderCode: order.orderCode,
          sessionId: order.sessionId,
        tableId: order.session.table.id,
        tableNumber: order.session.table.tableNumber,
        floor: order.session.table.floor,
        createdAt: order.createdAt,
        elapsedMinutes,
        status: order.status,
        items: order.orderItems.map((item) => ({
          itemId: item.id,
          menuItemId: item.menuItemId,
          dishName: item.menuItem.name,
          categoryName: item.menuItem.category.name,
          quantity: item.quantity,
          status: item.itemStatus,
          notes: item.notes,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice,
          rejectionReason: item.rejectionReason,
          isPriority: item.isPriority,
          createdAt: item.createdAt,
        })),
      };
    });
  }

  /**
   * Validates state transitions for order items:
   * PENDING -> COOKING -> READY -> SERVED
   * PENDING or COOKING -> REJECTED (requires rejection reason)
   */
  private validateStatusTransition(currentStatus: OrderItemStatus, newStatus: OrderItemStatus): void {
    if (currentStatus === newStatus) {
      return; // No-op
    }

    const validTransitions: Record<OrderItemStatus, OrderItemStatus[]> = {
      [OrderItemStatus.PENDING]: [OrderItemStatus.COOKING, OrderItemStatus.REJECTED],
      [OrderItemStatus.COOKING]: [OrderItemStatus.READY, OrderItemStatus.REJECTED],
      [OrderItemStatus.READY]: [OrderItemStatus.SERVED],
      [OrderItemStatus.SERVED]: [], // Terminal state
      [OrderItemStatus.REJECTED]: [], // Terminal state
    };

    const allowed = validTransitions[currentStatus] || [];
    if (!allowed.includes(newStatus)) {
      throw new BadRequestException(
        `Invalid order item status transition from "${currentStatus}" to "${newStatus}". Allowed transitions: [${allowed.join(', ')}]`,
      );
    }
  }

  /**
   * Unified, transaction-safe item status progression with automatic BOM inventory deduction.
   */
  async updateItemStatusWithInventory(
    itemId: string,
    newStatus: OrderItemStatus,
    rejectionReason?: string | null,
    chefId?: string,
    orderId?: string,
  ) {
    return this.prisma.$transaction((tx) =>
      this.transitionItemInTransaction(tx, itemId, newStatus, rejectionReason, chefId, orderId),
    );
  }

  async batchUpdateItemStatuses(dto: BatchUpdateKitchenStatusDto, chefId: string) {
    if (new Set(dto.itemIds).size !== dto.itemIds.length) {
      throw new BadRequestException('itemIds must not contain duplicates');
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = [];
      for (const itemId of dto.itemIds) {
        updated.push(
          await this.transitionItemInTransaction(tx, itemId, dto.itemStatus, undefined, chefId),
        );
      }
      return updated;
    });
  }

  private async transitionItemInTransaction(
    tx: any,
    itemId: string,
    newStatus: OrderItemStatus,
    rejectionReason?: string | null,
    chefId?: string,
    orderId?: string,
  ) {
    if (newStatus === OrderItemStatus.REJECTED && (!rejectionReason || !rejectionReason.trim())) {
      throw new BadRequestException('A non-empty rejectionReason is required when marking an item as REJECTED');
    }
    const item = await tx.orderItem.findFirst({
      where: { id: itemId, orderId: orderId || undefined },
      include: { menuItem: true },
    });
    if (!item) throw new NotFoundException(`Order item "${itemId}" was not found`);

    this.validateStatusTransition(item.itemStatus, newStatus);
    if (newStatus === OrderItemStatus.COOKING && item.itemStatus !== OrderItemStatus.COOKING) {
      await this.inventoryService.deductIngredientsForOrderItem(
        tx,
        item.id,
        item.menuItemId,
        item.quantity,
        chefId,
      );
      await tx.order.updateMany({
        where: { id: item.orderId, status: { in: [OrderStatus.CREATED, OrderStatus.CONFIRMED] } },
        data: { status: OrderStatus.IN_PROGRESS },
      });
    }

    const updatedItem = await tx.orderItem.update({
      where: { id: itemId },
      data: {
        itemStatus: newStatus,
        rejectionReason: newStatus === OrderItemStatus.REJECTED ? rejectionReason?.trim() : null,
      },
      include: { menuItem: true },
    });
    const remainingItems = await tx.orderItem.count({
      where: {
        orderId: item.orderId,
        itemStatus: { notIn: [OrderItemStatus.SERVED, OrderItemStatus.REJECTED] },
      },
    });
    if (remainingItems === 0) {
      await tx.order.update({ where: { id: item.orderId }, data: { status: OrderStatus.SERVED } });
    }
    return updatedItem;
  }

  async createSpoilageLog(dto: CreateSpoilageLogDto, createdById: string) {
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.orderItem.findUnique({
        where: { id: dto.orderItemId },
        include: { menuItem: true },
      });
      if (!item) throw new NotFoundException(`Order item "${dto.orderItemId}" was not found`);
      if (item.itemStatus !== OrderItemStatus.COOKING) {
        throw new BadRequestException('Spoilage can only be logged for cooking items');
      }
      if (dto.quantity > item.quantity) {
        throw new BadRequestException('Spoilage quantity cannot exceed the current order item quantity');
      }

      const costImpact = Number(item.costPrice) * dto.quantity;
      const log = await tx.spoilageLog.create({
        data: {
          orderItemId: item.id,
          createdById,
          quantity: dto.quantity,
          reason: dto.reason.trim(),
          notes: dto.notes?.trim() || null,
          costImpact,
          refired: dto.refire,
        },
        include: {
          orderItem: { include: { menuItem: { select: { id: true, name: true } } } },
          createdBy: { select: { id: true, fullName: true } },
        },
      });

      if (dto.refire) {
        const prefix = `[RE-FIRE: ${dto.reason.trim()}]`;
        const notes = item.notes?.includes(prefix)
          ? item.notes
          : [prefix, item.notes].filter(Boolean).join(' ');
        await tx.orderItem.update({
          where: { id: item.id },
          data: { itemStatus: OrderItemStatus.COOKING, notes, rejectionReason: null },
        });
      } else {
        const remainingQuantity = item.quantity - dto.quantity;
        await tx.orderItem.update({
          where: { id: item.id },
          data: {
            quantity: remainingQuantity > 0 ? remainingQuantity : item.quantity,
            itemStatus: remainingQuantity > 0 ? item.itemStatus : OrderItemStatus.REJECTED,
            rejectionReason: remainingQuantity > 0 ? undefined : dto.reason.trim(),
          },
        });
        await tx.order.update({
          where: { id: item.orderId },
          data: { totalAmount: { decrement: Number(item.unitPrice) * dto.quantity } },
        });
      }
      return log;
    });
  }

  async findSpoilageLogs(query: SpoilageQueryDto) {
    return this.prisma.spoilageLog.findMany({
      where: query.orderItemId ? { orderItemId: query.orderItemId } : undefined,
      take: query.limit ?? 100,
      orderBy: { createdAt: 'desc' },
      include: {
        orderItem: { include: { menuItem: { select: { id: true, name: true } } } },
        createdBy: { select: { id: true, fullName: true } },
      },
    });
  }
}
