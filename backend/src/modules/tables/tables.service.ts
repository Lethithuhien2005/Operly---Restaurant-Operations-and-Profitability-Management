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

  private parseMergeGroupTables(sessionCode?: string | null): string[] {
    const match = String(sessionCode || '').match(/__GRP:([A-Z0-9,_-]+)$/i);
    if (!match) return [];
    return match[1]
      .split(',')
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean);
  }

  private stripMergeGroupSuffix(sessionCode?: string | null): string {
    return String(sessionCode || '').replace(/__GRP:[A-Z0-9,_-]+$/i, '');
  }

  async mergeTables(dto: MergeTablesDto) {
    const requestedIds = Array.isArray(dto.memberTableIds) && dto.memberTableIds.length >= 2
      ? [...new Set(dto.memberTableIds)]
      : [dto.targetTableId, dto.sourceTableId].filter((id): id is string => Boolean(id));

    if (requestedIds.length < 2) {
      throw new BadRequestException('Choose at least two different tables to merge');
    }

    const primaryId =
      dto.primaryTableId && requestedIds.includes(dto.primaryTableId)
        ? dto.primaryTableId
        : dto.targetTableId && requestedIds.includes(dto.targetTableId)
          ? dto.targetTableId
          : requestedIds[0];

    const secondaryIds = requestedIds.filter((id) => id !== primaryId);

    return this.prisma.$transaction(async (tx) => {
      const tables = await tx.table.findMany({
        where: { id: { in: requestedIds } },
        orderBy: [{ floor: 'asc' }, { tableNumber: 'asc' }],
      });

      if (tables.length !== requestedIds.length) {
        throw new NotFoundException('One or more selected tables were not found');
      }

      const primaryTable = tables.find((t) => t.id === primaryId)!;
      const secondaryTables = tables.filter((t) => t.id !== primaryId);

      // Include any existing open sessions from both primary and secondary tables
      const openSessions = await tx.diningSession.findMany({
        where: {
          tableId: { in: requestedIds },
          status: { in: [SessionStatus.OPEN, SessionStatus.PAYING] },
        },
        include: { orders: true },
        orderBy: { startTime: 'asc' },
      });

      // Preserve any previously merged member table numbers on the primary session
      const existingGroupNumbers = new Set<string>();
      for (const s of openSessions) {
        for (const num of this.parseMergeGroupTables(s.sessionCode)) {
          existingGroupNumbers.add(num);
        }
      }
      for (const t of tables) {
        existingGroupNumbers.add(t.tableNumber.toUpperCase());
      }
      const memberTableNumbers = [...existingGroupNumbers];

      // Resolve all member table records (in case primary was already merged with another table earlier)
      const allGroupTables = await tx.table.findMany({
        where: { tableNumber: { in: memberTableNumbers } },
        orderBy: [{ floor: 'asc' }, { tableNumber: 'asc' }],
      });
      const allGroupIds = allGroupTables.map((t) => t.id);
      const totalCapacity = allGroupTables.reduce((sum, t) => sum + Number(t.capacity || 0), 0);

      let primarySession = openSessions.find((s) => s.tableId === primaryTable.id) || null;
      const totalCustomerCount = openSessions.reduce((sum, s) => sum + Number(s.customerCount || 0), 0);

      if (!primarySession) {
        const baseCode = `SESS-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
        primarySession = await tx.diningSession.create({
          data: {
            id: randomUUID(),
            sessionCode: `${baseCode}__GRP:${memberTableNumbers.join(',')}`,
            tableId: primaryTable.id,
            openedById: openSessions[0]?.openedById || null,
            customerCount: Math.max(1, totalCustomerCount || totalCapacity),
            status: SessionStatus.OPEN,
          },
          include: { orders: true },
        });
      } else {
        const cleanBase = this.stripMergeGroupSuffix(primarySession.sessionCode);
        primarySession = await tx.diningSession.update({
          where: { id: primarySession.id },
          data: {
            sessionCode: `${cleanBase}__GRP:${memberTableNumbers.join(',')}`,
            customerCount: Math.max(primarySession.customerCount || 1, totalCustomerCount || primarySession.customerCount || 1),
          },
          include: { orders: true },
        });
      }

      let movedOrdersCount = 0;
      for (const secSession of openSessions) {
        if (secSession.id === primarySession.id) continue;
        movedOrdersCount += secSession.orders.length;
        await tx.order.updateMany({
          where: { sessionId: secSession.id },
          data: { sessionId: primarySession.id },
        });
        await tx.bill.updateMany({
          where: { sessionId: secSession.id },
          data: { sessionId: primarySession.id },
        });
        await tx.diningSession.update({
          where: { id: secSession.id },
          data: { status: SessionStatus.CLOSED, endTime: new Date() },
        });
      }

      // Keep ALL tables in the merged group OCCUPIED (primary + all secondary member tables)
      await tx.table.updateMany({
        where: { id: { in: allGroupIds } },
        data: { status: TableStatus.OCCUPIED },
      });

      return {
        primaryTableId: primaryTable.id,
        primaryTableNumber: primaryTable.tableNumber,
        memberTableIds: allGroupIds,
        memberTableNumbers,
        totalCapacity,
        sessionId: primarySession.id,
        movedOrders: movedOrdersCount,
        secondaryTableIds: secondaryIds,
      };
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
    const allGroupSessions = await this.prisma.diningSession.findMany({
      where: {
        status: { in: [SessionStatus.OPEN, SessionStatus.PAYING] },
        sessionCode: { contains: '__GRP:' },
      },
      include: {
        table: { select: { id: true, tableNumber: true, capacity: true } },
      },
    });

    const allTablesForCap = allGroupSessions.length > 0
      ? await this.prisma.table.findMany({ select: { id: true, tableNumber: true, capacity: true } })
      : [];
    const capByNum = new Map<string, number>();
    for (const t of allTablesForCap) {
      capByNum.set(String(t.tableNumber || '').toUpperCase(), Number(t.capacity || 0));
    }

    const secondaryGroupMap = new Map<
      string,
      {
        isPrimary: boolean;
        primaryTableId: string;
        primaryTableNumber: string;
        primarySessionId: string;
        memberTableNumbers: string[];
        totalCapacity: number;
        mergedIntoTableNumber: string;
      }
    >();

    for (const gs of allGroupSessions) {
      const members = this.parseMergeGroupTables(gs.sessionCode);
      if (members.length < 2) continue;
      const primaryNum = String(gs.table?.tableNumber || '').toUpperCase();
      const totalCapacity = members.reduce((sum, num) => sum + (capByNum.get(num) || 0), 0);
      for (const m of members) {
        if (m !== primaryNum) {
          secondaryGroupMap.set(m, {
            isPrimary: false,
            primaryTableId: gs.tableId,
            primaryTableNumber: gs.table.tableNumber,
            primarySessionId: gs.id,
            memberTableNumbers: members,
            totalCapacity,
            mergedIntoTableNumber: gs.table.tableNumber,
          });
        }
      }
    }

    return tables.map((table) => {
      const numUpper = String(table.tableNumber || '').toUpperCase();
      if (table.status === TableStatus.AVAILABLE) {
        return { ...table, diningSessions: [], activeBillTotal: 0, mergeGroup: null };
      }

      const activeSess = table.diningSessions[0];
      const primaryMembers = activeSess ? this.parseMergeGroupTables(activeSess.sessionCode) : [];
      if (activeSess && primaryMembers.length >= 2) {
        const totalCapacity = primaryMembers.reduce((sum, num) => sum + (capByNum.get(num) || 0), 0) || table.capacity;
        return {
          ...table,
          mergeGroup: {
            isPrimary: true,
            primaryTableId: table.id,
            primaryTableNumber: table.tableNumber,
            primarySessionId: activeSess.id,
            memberTableNumbers: primaryMembers,
            totalCapacity,
            mergedIntoTableNumber: null,
          },
          activeBillTotal:
            activeSess.orders.reduce((total, order) => total + Number(order.totalAmount || 0), 0) || 0,
        };
      }

      const secInfo = secondaryGroupMap.get(numUpper);
      if (secInfo) {
        return {
          ...table,
          diningSessions: [],
          activeBillTotal: 0,
          mergeGroup: secInfo,
        };
      }

      return {
        ...table,
        mergeGroup: null,
        activeBillTotal:
          activeSess?.orders.reduce((total, order) => total + Number(order.totalAmount || 0), 0) || 0,
      };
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
