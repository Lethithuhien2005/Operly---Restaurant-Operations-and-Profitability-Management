import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  BillStatus,
  OrderItemStatus,
  PaymentStatus,
  ReservationStatus,
  OrderStatus,
  SessionStatus,
  TableStatus,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateTableDto } from './dto/create-table.dto.js';
import { TableQueryDto } from './dto/table-query.dto.js';
import { UpdateTableDto } from './dto/update-table.dto.js';
import { MergeTablesDto } from './dto/merge-tables.dto.js';
import { SplitTableDto } from './dto/split-table.dto.js';

@Injectable()
export class TablesService {
  constructor(private readonly prisma: PrismaService) {}

  async mergeTables(dto: MergeTablesDto) {
    if (dto.sourceTableId === dto.targetTableId) throw new BadRequestException('Choose two different tables');
    return this.prisma.$transaction(async (tx) => {
      const [source, target] = await Promise.all([
        tx.table.findUnique({ where: { id: dto.sourceTableId } }),
        tx.table.findUnique({ where: { id: dto.targetTableId } }),
      ]);
      if (!source || !target) throw new NotFoundException('Source or target table was not found');
      const sourceSession = await tx.diningSession.findFirst({ where: { tableId: source.id, status: { in: [SessionStatus.OPEN, SessionStatus.PAYING] } }, include: { orders: true } });
      if (!sourceSession) throw new BadRequestException('Source table has no open dining session');
      const targetSession = await tx.diningSession.findFirst({ where: { tableId: target.id, status: { in: [SessionStatus.OPEN, SessionStatus.PAYING] } } });
      let activeTarget = targetSession;
      if (!activeTarget) {
        const sessionCode = `SESS-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
        activeTarget = await tx.diningSession.create({
          data: {
            id: randomUUID(),
            sessionCode,
            tableId: target.id,
            openedById: sourceSession.openedById,
            customerCount: sourceSession.customerCount,
            status: SessionStatus.OPEN,
          },
        });
      }
      await tx.order.updateMany({ where: { sessionId: sourceSession.id }, data: { sessionId: activeTarget.id } });
      await tx.bill.updateMany({ where: { sessionId: sourceSession.id }, data: { sessionId: activeTarget.id } });
      await tx.diningSession.update({ where: { id: sourceSession.id }, data: { status: SessionStatus.CLOSED, endTime: new Date() } });
      await tx.table.update({ where: { id: target.id }, data: { status: TableStatus.OCCUPIED } });
      await tx.table.update({ where: { id: source.id }, data: { status: TableStatus.CLEANING } });
      return { sourceTableId: source.id, targetTableId: target.id, sessionId: activeTarget.id, movedOrders: sourceSession.orders.length };
    });
  }

  async splitTable(dto: SplitTableDto) {
    if (dto.sourceTableId === dto.targetTableId) throw new BadRequestException('Choose two different tables');
    return this.prisma.$transaction(async (tx) => {
      const [source, target] = await Promise.all([
        tx.table.findUnique({ where: { id: dto.sourceTableId } }),
        tx.table.findUnique({ where: { id: dto.targetTableId } }),
      ]);
      if (!source || !target) throw new NotFoundException('Source or target table was not found');
      const sourceSession = await tx.diningSession.findFirst({
        where: { tableId: source.id, status: { in: [SessionStatus.OPEN, SessionStatus.PAYING] } },
        include: {
          bills: {
            include: {
              promotion: true,
              loyaltyCustomer: { select: { loyaltyTier: true } },
              payments: { select: { status: true, amountPaid: true, changeAmount: true, refunds: { select: { amount: true } } } },
            },
          },
        },
      });
      if (!sourceSession) throw new BadRequestException('Source table has no open dining session');
      const activeBills = sourceSession.bills.filter((bill) => bill.status !== BillStatus.VOIDED);
      for (const bill of activeBills) {
        const collectedAmount = bill.payments
          .filter((payment) => payment.status === PaymentStatus.SUCCESS)
          .reduce((sum, payment) => sum + Math.max(
            0,
            Number(payment.amountPaid) - Number(payment.changeAmount) - payment.refunds.reduce((refundSum, refund) => refundSum + Number(refund.amount), 0),
          ), 0);
        if (bill.status === BillStatus.PARTIALLY_PAID || bill.status === BillStatus.PAID || collectedAmount > 0) {
          throw new BadRequestException('A table with a partially or fully paid bill cannot be split');
        }
      }
      if (target.status !== TableStatus.AVAILABLE) throw new BadRequestException('Target table is not available for a split');
      await tx.diningSession.updateMany({
        where: {
          tableId: target.id,
          status: { in: [SessionStatus.OPEN, SessionStatus.PAYING] },
        },
        data: {
          status: SessionStatus.CLOSED,
          endTime: new Date(),
        },
      });
      const itemIds = dto.items.map((item) => item.orderItemId);
      const selectedItems = await tx.orderItem.findMany({ where: { id: { in: itemIds }, order: { sessionId: sourceSession.id, status: { not: OrderStatus.CANCELLED } } } });
      if (selectedItems.length !== itemIds.length) throw new NotFoundException('One or more selected items do not belong to the source table');
      const selectedMap = new Map(dto.items.map((item) => [item.orderItemId, item.quantity]));
      for (const item of selectedItems) {
        const quantity = selectedMap.get(item.id)!;
        if (quantity > item.quantity || item.itemStatus === OrderItemStatus.REJECTED) throw new BadRequestException('Selected quantity is unavailable to split');
      }
      const sessionCode = `SESS-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
      const newSession = await tx.diningSession.create({ data: { id: randomUUID(), sessionCode, tableId: target.id, openedById: null, status: SessionStatus.OPEN } });
      const orderCode = `ORD-${Date.now()}-${randomUUID().slice(0, 5).toUpperCase()}`;
      const newOrder = await tx.order.create({ data: { id: randomUUID(), orderCode, sessionId: newSession.id, status: OrderStatus.CREATED, totalAmount: 0 } });
      let splitTotal = 0;
      const sourceOrderTotals = new Map<string, number>();
      for (const item of selectedItems) {
        const quantity = selectedMap.get(item.id)!;
        splitTotal += Number(item.unitPrice) * quantity;
        const parentOrder = await tx.order.findUniqueOrThrow({ where: { id: item.orderId }, select: { totalAmount: true } });
        sourceOrderTotals.set(item.orderId, (sourceOrderTotals.get(item.orderId) ?? Number(parentOrder.totalAmount)) - Number(item.unitPrice) * quantity);
        if (quantity === item.quantity) {
          await tx.orderItem.update({ where: { id: item.id }, data: { orderId: newOrder.id } });
        } else {
          await tx.orderItem.update({ where: { id: item.id }, data: { quantity: item.quantity - quantity } });
          await tx.orderItem.create({ data: { orderId: newOrder.id, menuItemId: item.menuItemId, quantity, unitPrice: item.unitPrice, costPrice: item.costPrice, notes: item.notes, itemStatus: item.itemStatus, rejectionReason: item.rejectionReason, isPriority: item.isPriority } });
        }
      }
      await Promise.all([...sourceOrderTotals].map(([id, totalAmount]) => tx.order.update({ where: { id }, data: { totalAmount } })));
      await tx.order.update({ where: { id: newOrder.id }, data: { totalAmount: splitTotal } });

      const remainingOrders = await tx.order.findMany({
        where: { sessionId: sourceSession.id, status: { not: OrderStatus.CANCELLED } },
        include: { orderItems: true },
      });
      const remainingSubtotal = remainingOrders.reduce((sum, order) => sum + order.orderItems
        .filter((item) => item.itemStatus !== 'REJECTED')
        .reduce((orderSum, item) => orderSum + Number(item.unitPrice) * item.quantity, 0), 0);

      for (const bill of activeBills) {
        // Existing uncollected payment attempts target the old amount and must not be reused after the split.
        await tx.payment.updateMany({ where: { billId: bill.id, status: PaymentStatus.PENDING }, data: { status: PaymentStatus.FAILED } });
        if (remainingSubtotal <= 0) {
          await tx.bill.update({
            where: { id: bill.id },
            data: { subtotalAmount: 0, discountAmount: 0, loyaltyDiscountAmount: 0, finalAmount: 0, status: BillStatus.VOIDED },
          });
          continue;
        }

        let promotionDiscount = 0;
        if (bill.promotion) {
          if (bill.promotion.discountPercent) {
            promotionDiscount = remainingSubtotal * (bill.promotion.discountPercent / 100);
            if (bill.promotion.maxDiscount) promotionDiscount = Math.min(promotionDiscount, Number(bill.promotion.maxDiscount));
          } else if (bill.promotion.discountAmount) {
            promotionDiscount = Math.min(Number(bill.promotion.discountAmount), remainingSubtotal);
          }
        }
        const tierDiscountPercent: Record<string, number> = { SILVER: 5, GOLD: 10, PLATINUM: 15, DIAMOND: 20 };
        const loyaltyDiscount = bill.loyaltyCustomer
          ? Math.min(
              remainingSubtotal * ((tierDiscountPercent[bill.loyaltyCustomer.loyaltyTier] || 0) / 100),
              Math.max(0, remainingSubtotal * 0.4 - promotionDiscount),
            )
          : 0;
        const discountAmount = promotionDiscount + loyaltyDiscount;
        await tx.bill.update({
          where: { id: bill.id },
          data: {
            subtotalAmount: remainingSubtotal,
            discountAmount,
            loyaltyDiscountAmount: loyaltyDiscount,
            finalAmount: Math.max(0, remainingSubtotal - discountAmount),
          },
        });
      }

      if (remainingSubtotal <= 0) {
        await tx.diningSession.update({ where: { id: sourceSession.id }, data: { status: SessionStatus.CLOSED, endTime: new Date() } });
        await tx.table.update({ where: { id: source.id }, data: { status: TableStatus.CLEANING } });
      }
      await tx.table.update({ where: { id: target.id }, data: { status: TableStatus.OCCUPIED } });
      return { sourceSessionId: sourceSession.id, targetSessionId: newSession.id, orderId: newOrder.id, splitTotal, remainingSubtotal };
    });
  }

  async create(dto: CreateTableDto) {
    const existingTable = await this.prisma.table.findUnique({
      where: { tableNumber: dto.tableNumber },
    });
    if (existingTable) {
      throw new ConflictException(
        `Table with number "${dto.tableNumber}" already exists`,
      );
    }

    const qrToken =
      dto.qrCodeToken ||
      `QR-${dto.tableNumber.toUpperCase()}-${randomUUID().slice(0, 8)}`;

    return this.prisma.table.create({
      data: {
        tableNumber: dto.tableNumber,
        floor: dto.floor,
        capacity: dto.capacity,
        status: dto.status ?? TableStatus.AVAILABLE,
        qrCodeToken: qrToken,
      },
    });
  }

  async findAll(query?: TableQueryDto) {
    const tables = await this.prisma.table.findMany({
      where: {
        ...(query?.floor ? { floor: query.floor } : {}),
        ...(query?.status ? { status: query.status } : {}),
      },
      include: {
        diningSessions: {
          where: { status: { in: [SessionStatus.OPEN, SessionStatus.PAYING] } },
          orderBy: { startTime: 'desc' },
          take: 1,
          include: {
            orders: {
              where: { status: { not: 'CANCELLED' } },
              orderBy: { createdAt: 'desc' },
              select: { id: true, orderCode: true, totalAmount: true, status: true },
            },
          },
        },
        _count: {
          select: {
            diningSessions: true,
            reservations: true,
          },
        },
      },
      orderBy: [{ floor: 'asc' }, { tableNumber: 'asc' }],
    });
    return tables.map((table) => table.status === TableStatus.AVAILABLE
      ? { ...table, diningSessions: [], activeBillTotal: 0 }
      : {
          ...table,
          activeBillTotal: table.diningSessions[0]?.orders.reduce(
            (total, order) => total + Number(order.totalAmount || 0), 0,
          ) || 0,
        });
  }

  async findOne(id: string) {
    const table = await this.prisma.table.findUnique({
      where: { id },
      include: {
        diningSessions: {
          where: {
            status: { in: [SessionStatus.OPEN, SessionStatus.PAYING] },
          },
          include: {
            orders: {
              include: {
                orderItems: {
                  include: { menuItem: true },
                },
              },
            },
          },
          take: 1,
        },
        reservations: {
          where: {
            status: { in: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED] },
          },
          orderBy: { reservationTime: 'asc' },
          take: 5,
        },
      },
    });

    if (!table) {
      throw new NotFoundException(`Table with ID "${id}" was not found`);
    }

    if (table.status === TableStatus.AVAILABLE) {
      return { ...table, diningSessions: [], activeBillTotal: 0 };
    }

    return table;
  }

  async update(id: string, dto: UpdateTableDto) {
    await this.findOne(id);

    if (dto.tableNumber) {
      const existing = await this.prisma.table.findFirst({
        where: {
          tableNumber: dto.tableNumber,
          NOT: { id },
        },
      });
      if (existing) {
        throw new ConflictException(
          `Another table with number "${dto.tableNumber}" already exists`,
        );
      }
    }

    return this.prisma.table.update({
      where: { id },
      data: {
        ...(dto.tableNumber !== undefined ? { tableNumber: dto.tableNumber } : {}),
        ...(dto.floor !== undefined ? { floor: dto.floor } : {}),
        ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.qrCodeToken !== undefined ? { qrCodeToken: dto.qrCodeToken } : {}),
      },
    });
  }

  async updateStatus(id: string, status: TableStatus) {
    await this.findOne(id);

    return this.prisma.table.update({
      where: { id },
      data: { status },
    });
  }

  async remove(id: string) {
    const table = await this.findOne(id);

    // Guard against active dining sessions
    const hasActiveSession = table.diningSessions.some(
      (s) => s.status === SessionStatus.OPEN || s.status === SessionStatus.PAYING,
    );
    if (hasActiveSession) {
      throw new BadRequestException(
        `Cannot delete table "${table.tableNumber}": An active dining session is currently in progress.`,
      );
    }

    // Guard against active reservations
    const hasActiveReservation = table.reservations.some(
      (r) =>
        r.status === ReservationStatus.PENDING ||
        r.status === ReservationStatus.CONFIRMED,
    );
    if (hasActiveReservation) {
      throw new BadRequestException(
        `Cannot delete table "${table.tableNumber}": Pending or confirmed reservations are scheduled for this table.`,
      );
    }

    return this.prisma.table.delete({
      where: { id },
    });
  }
}
