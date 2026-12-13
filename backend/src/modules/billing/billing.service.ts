import {
  BadRequestException,
  InternalServerErrorException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import nodemailer from 'nodemailer';
import {
  BillStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RoleName,
  SessionStatus,
  TableStatus,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { BillQueryDto } from './dto/bill-query.dto.js';
import { CreateBillDto } from './dto/create-bill.dto.js';
import { CreatePromotionDto } from './dto/create-promotion.dto.js';
import { CreateRefundDto } from './dto/create-refund.dto.js';
import { ProcessPaymentDto } from './dto/process-payment.dto.js';

@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  private async resolveApprovedOverrideDiscountForSession(
    dbClient: any,
    session: { id?: string | null; table?: { tableNumber?: string | null } | null; startTime?: Date | null } | null | undefined,
    subtotal: number,
  ): Promise<number> {
    if (
      typeof dbClient?.approvalRequest?.findMany !== 'function' ||
      !session?.table?.tableNumber ||
      subtotal <= 0
    ) {
      return 0;
    }

    const tableNumUpper = String(session.table.tableNumber).toUpperCase();
    const digits = tableNumUpper.match(/\d+/)?.[0];
    const sessionStartDate = session.startTime ? new Date(session.startTime) : null;

    const approvedOverrides = await dbClient.approvalRequest.findMany({
      where: {
        status: 'APPROVED',
        ...(sessionStartDate ? { createdAt: { gte: sessionStartDate } } : {}),
      },
      orderBy: [{ processedAt: 'desc' }, { createdAt: 'desc' }],
    });

    const matchedOverride = approvedOverrides.find((req: any) => {
      if (!/discount|giảm giá/i.test(`${req.type} ${req.title}`)) return false;

      // Strictly respect explicit [SESSION:uuid] tag when present so old sessions never leak
      const tagMatch = String(req.details || '').match(/\[SESSION:([0-9a-f-]{36})\]/i);
      if (tagMatch) {
        return Boolean(session.id && tagMatch[1].toLowerCase() === String(session.id).toLowerCase());
      }

      if (sessionStartDate) {
        const reqTime = new Date(req.createdAt).getTime();
        if (Number.isFinite(reqTime) && reqTime < sessionStartDate.getTime()) {
          return false;
        }
      }

      const src = `${req.tableName || ''} ${req.title || ''}`.toUpperCase();
      if (src.includes(tableNumUpper)) return true;
      if (digits) {
        const srcNums = src.match(/\d+/g) || [];
        return srcNums.some((n: string) => n.padStart(2, '0') === digits.padStart(2, '0'));
      }
      return false;
    });

    if (!matchedOverride) return 0;

    const sources = [matchedOverride.notes, matchedOverride.details, matchedOverride.reason, matchedOverride.title]
      .filter(Boolean)
      .map((s) => String(s));
    let overridePct: number | null = null;
    for (const text of sources) {
      const matches = [...text.matchAll(/(\d+(?:\.\d+)?)\s*%/g)];
      if (matches.length > 0) {
        const val = Number(matches[matches.length - 1][1]);
        if (Number.isFinite(val) && val > 0 && val <= 100) {
          overridePct = val;
          break;
        }
      }
    }
    const overrideFixed =
      overridePct === null && matchedOverride.amount && Number(matchedOverride.amount) < subtotal
        ? Number(matchedOverride.amount)
        : null;
    return overridePct !== null
      ? Math.round((subtotal * overridePct) / 100)
      : overrideFixed !== null
        ? Math.min(subtotal, Math.round(overrideFixed))
        : Math.round((subtotal * 40) / 100);
  }

  private withBillHistoryDetails(bill: any) {
    const rawTableNumber = String(bill.session?.table?.tableNumber || '');
    const tableNumber = rawTableNumber.replace(/^T/i, '');
    const tableCode = rawTableNumber
      ? (/^T/i.test(rawTableNumber) ? rawTableNumber : `T${rawTableNumber.padStart(2, '0')}`)
      : null;
    const tableName = tableNumber ? `Table ${tableNumber.padStart(2, '0')}` : null;
    const discountLabels = [bill.promotion?.name || bill.promotion?.code, bill.loyaltyCustomer ? 'Loyalty Member' : null]
      .filter(Boolean);
    const areaName = bill.session?.table?.floor != null ? `Floor ${bill.session.table.floor}` : null;
    return {
      ...bill,
      tableCode,
      tableName,
      areaName,
      zoneName: areaName,
      discountLabel: discountLabels.join(' + ') || null,
    };
  }

  async findCustomerMember(phone: string) {
    const user = await this.prisma.user.findUnique({
      where: { phone: phone.trim() },
      include: { role: true },
    });
    if (!user || user.role.name !== RoleName.CUSTOMER || !user.isActive) {
      throw new NotFoundException('No active customer membership found for this phone number');
    }
    const tierDiscountPct: Record<string, number> = {
      SILVER: 5, GOLD: 10, PLATINUM: 15, DIAMOND: 20,
    };
    return {
      id: user.id,
      name: user.fullName,
      email: user.email,
      phone: user.phone,
      loyaltyTier: user.loyaltyTier,
      loyaltyPoints: user.loyaltyPoints,
      tier: user.loyaltyTier,
      tierDiscountPct: tierDiscountPct[user.loyaltyTier] || 0,
    };
  }

  /**
   * Generates a finalized Bill for a dining session.
   * Calculates subtotal from immutable order_items.unit_price snapshots,
   * applies active promotion rules if applicable, and sets status to UNPAID.
   */
  async createBill(cashierId: string, dto: CreateBillDto) {
    const session = await this.prisma.diningSession.findUnique({
      where: { id: dto.sessionId },
      include: {
        table: true,
        bills: {
          where: {
            status: { in: [BillStatus.UNPAID, BillStatus.PARTIALLY_PAID] },
          },
          orderBy: { createdAt: 'desc' },
          include: {
            promotion: true,
            session: {
              include: {
                table: true,
              },
            },
            payments: true,
          },
        },
        orders: {
          where: { status: { not: OrderStatus.CANCELLED } },
          include: {
            orderItems: {
              where: { itemStatus: { not: 'REJECTED' } },
              include: { menuItem: true },
            },
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundException(`Dining session "${dto.sessionId}" not found`);
    }

    if (session.status === SessionStatus.CLOSED) {
      throw new BadRequestException('Dining session is already closed');
    }

    const existingBill = session.bills?.[0];
    if (existingBill) {
      const effectivePaid = (existingBill.payments || [])
        .filter((p) => p.status === PaymentStatus.SUCCESS)
        .reduce((sum, p) => sum + (Number(p.amountPaid) - Number(p.changeAmount)), 0);
      const remainingBalance = Math.max(0, Number(existingBill.finalAmount) - effectivePaid);
      return {
        ...existingBill,
        remainingBalance,
      };
    }

    // Collect all billable order items across non-cancelled orders
    const allItems = session.orders.flatMap((order) => order.orderItems);

    if (allItems.length === 0) {
      throw new BadRequestException(
        'Dining session has no valid order items available to bill',
      );
    }

    // Compute subtotal from snapshot unitPrice
    const subtotal = allItems.reduce(
      (sum, item) => sum + Number(item.unitPrice) * item.quantity,
      0,
    );

    let promotionId: string | null = null;
    let discountAmount = 0;
    let loyaltyDiscountAmount = 0;

    if (dto.promotionCode && dto.promotionCode.trim()) {
      const code = dto.promotionCode.trim().toUpperCase();
      const promotion = await this.prisma.promotion.findUnique({
        where: { code },
      });

      if (!promotion) {
        throw new NotFoundException(`Promotion voucher "${code}" not found`);
      }

      if (!promotion.isActive) {
        throw new BadRequestException(`Promotion "${code}" is inactive`);
      }

      const now = new Date();
      if (now < promotion.startDate || now > promotion.endDate) {
        throw new BadRequestException(
          `Promotion "${code}" is expired or not yet valid`,
        );
      }

      if (
        promotion.minOrderAmount &&
        subtotal < Number(promotion.minOrderAmount)
      ) {
        throw new BadRequestException(
          `Subtotal (${subtotal.toLocaleString()} VND) does not meet minimum order requirement of ${Number(promotion.minOrderAmount).toLocaleString()} VND for promotion "${code}"`,
        );
      }

      if (promotion.discountPercent) {
        discountAmount = subtotal * (promotion.discountPercent / 100);
        if (promotion.maxDiscount) {
          discountAmount = Math.min(
            discountAmount,
            Number(promotion.maxDiscount),
          );
        }
      } else if (promotion.discountAmount) {
        discountAmount = Math.min(Number(promotion.discountAmount), subtotal);
      }

      promotionId = promotion.id;
    }

    if (dto.customerId) {
      const member = await this.prisma.user.findUnique({
        where: { id: dto.customerId },
        include: { role: true },
      });
      if (!member || !member.isActive || member.role.name !== RoleName.CUSTOMER) {
        throw new BadRequestException('The selected loyalty customer is not valid');
      }
      const tierDiscountPct: Record<string, number> = {
        SILVER: 5, GOLD: 10, PLATINUM: 15, DIAMOND: 20,
      };
      const remainingDiscountCap = Math.max(0, subtotal * 0.4 - discountAmount);
      loyaltyDiscountAmount = Math.min(
        subtotal * ((tierDiscountPct[member.loyaltyTier] || 0) / 100),
        remainingDiscountCap,
      );
      discountAmount += loyaltyDiscountAmount;
    }

    // Check if Manager has approved an exceptional Discount Override for this table's active session
    const overrideAmount = await this.resolveApprovedOverrideDiscountForSession(
      this.prisma,
      session,
      subtotal,
    );
    if (overrideAmount > discountAmount) {
      discountAmount = overrideAmount;
    }

    const finalAmount = Math.max(0, subtotal - discountAmount);
    const billCode = `HD-${Date.now().toString().slice(-8)}`;

    return this.prisma.bill.create({
      data: {
        billCode,
        sessionId: session.id,
        cashierId,
        promotionId,
        loyaltyCustomerId: dto.customerId || null,
        subtotalAmount: subtotal,
        discountAmount,
        loyaltyDiscountAmount,
        finalAmount,
        status: BillStatus.UNPAID,
      },
      include: {
        promotion: true,
        session: {
          include: {
            table: true,
          },
        },
      },
    });
  }

  /**
   * List bills with optional status and session filters, paginated
   */
  async findAllBills(query: BillQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query.status) {
      where.status = query.status;
    }
    if (query.sessionId) {
      where.sessionId = query.sessionId;
    }

    const [data, total] = await Promise.all([
      this.prisma.bill.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          session: { include: { table: true } },
          cashier: {
            select: { id: true, fullName: true, phone: true },
          },
          promotion: true,
          loyaltyCustomer: { select: { id: true, fullName: true, loyaltyTier: true } },
          payments: { orderBy: { createdAt: 'desc' }, include: { refunds: true } },
        },
      }),
      this.prisma.bill.count({ where }),
    ]);

    return {
      data: data.map((bill) => this.withBillHistoryDetails(bill)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getCashierShiftSummary(cashierId: string) {
    const now = new Date();
    const dayStart = new Date(now);
    dayStart.setHours(0, 0, 0, 0);
    const assignments = await this.prisma.shiftAssignment.findMany({
      where: { userId: cashierId, assignedDate: dayStart },
      include: { shift: true },
    });
    const minuteOfDay = (time: string) => {
      const [hours, minutes] = time.split(':').map(Number);
      return hours * 60 + minutes;
    };
    const currentMinute = now.getHours() * 60 + now.getMinutes();
    const activeAssignment = assignments.find(({ shift }) => {
      const start = minuteOfDay(shift.startTime);
      const end = minuteOfDay(shift.endTime);
      return end < start
        ? currentMinute >= start || currentMinute < end
        : currentMinute >= start && currentMinute < end;
    });
    const shiftStart = new Date(dayStart);
    if (activeAssignment) {
      const [hours, minutes] = activeAssignment.shift.startTime.split(':').map(Number);
      shiftStart.setHours(hours, minutes, 0, 0);
      if (shiftStart > now) shiftStart.setDate(shiftStart.getDate() - 1);
    }
    const payments = await this.prisma.payment.findMany({
        where: { cashierId, status: { in: [PaymentStatus.SUCCESS, PaymentStatus.REFUNDED] }, createdAt: { gte: shiftStart, lte: now } },
        include: {
          refunds: true,
          bill: {
            include: {
              session: { include: { table: true } },
              cashier: { select: { id: true, fullName: true } },
              promotion: true,
              loyaltyCustomer: { select: { id: true, fullName: true, loyaltyTier: true } },
              payments: { orderBy: { createdAt: 'desc' }, include: { refunds: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    const bills = Array.from(new Map(
      payments
        .filter((payment) => payment.bill.status === BillStatus.PAID || payment.bill.status === BillStatus.PARTIALLY_PAID || payment.bill.status === BillStatus.VOIDED)
        .map((payment) => [payment.bill.id, payment.bill]),
    ).values());
    return {
      shiftName: activeAssignment?.shift.name || 'Current day',
      startsAt: shiftStart,
      salesTotal: payments.reduce((sum, payment) => sum + Number(payment.amountPaid) - Number(payment.changeAmount) - payment.refunds.reduce((refundSum, refund) => refundSum + Number(refund.amount), 0), 0),
      bills: bills.map((bill) => this.withBillHistoryDetails(bill)),
    };
  }

  /**
   * Find a specific bill by ID with session, order breakdown, cashier, payments & refunds
   */
  async findOneBill(id: string) {
    const bill = await this.prisma.bill.findUnique({
      where: { id },
      include: {
        session: {
          include: {
            table: true,
            orders: {
              include: {
                orderItems: {
                  include: { menuItem: true },
                },
              },
            },
          },
        },
        cashier: {
          select: { id: true, fullName: true, phone: true },
        },
        loyaltyCustomer: {
          select: { id: true, fullName: true, email: true, loyaltyTier: true },
        },
        promotion: true,
        payments: {
          include: {
            refunds: {
              include: {
                manager: {
                  select: { id: true, fullName: true },
                },
              },
            },
            cashier: {
              select: { id: true, fullName: true },
            },
          },
        },
      },
    });

    if (!bill) {
      throw new NotFoundException(`Bill with ID "${id}" was not found`);
    }

    // Calculate remaining balance to pay
    const effectivePaid = bill.payments
      .filter((p) => p.status === PaymentStatus.SUCCESS)
      .reduce((sum, p) => sum + (Number(p.amountPaid) - Number(p.changeAmount)), 0);

    const remainingBalance = Math.max(0, Number(bill.finalAmount) - effectivePaid);

    return {
      ...bill,
      summary: {
        subtotal: Number(bill.subtotalAmount),
        discount: Number(bill.discountAmount),
        finalAmount: Number(bill.finalAmount),
        totalPaid: effectivePaid,
        remainingBalance,
      },
    };
  }

  async sendEInvoice(id: string, recipientEmail: string) {
    const host = process.env.SMTP_HOST?.trim();
    const port = Number(process.env.SMTP_PORT);
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS;
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !pass) {
      throw new BadRequestException(
        'Email delivery is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS on the backend.',
      );
    }

    const bill = await this.findOneBill(id);
    const payments = bill.payments.filter((payment) => payment.status === PaymentStatus.SUCCESS);
    const latestPayment = payments.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    const items = bill.session.orders.flatMap((order) =>
      order.orderItems
        .filter((item) => !['CANCELLED', 'VOIDED', 'REJECTED'].includes(String(item.itemStatus)))
        .map((item) => ({
          name: item.menuItem?.name || 'Menu item',
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
          total: Number(item.unitPrice) * item.quantity,
        })),
    );
    const money = (amount: number) => `${new Intl.NumberFormat('vi-VN').format(amount)} VND`;
    const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[char]!);
    const lookupCode = `OP-${bill.billCode}`;
    const issuedAt = bill.createdAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    const itemRows = items.map((item) => `
      <tr><td style="padding:12px 8px;border-bottom:1px solid #e2e8f0">${escapeHtml(item.name)}</td>
      <td style="padding:12px 8px;border-bottom:1px solid #e2e8f0;text-align:center">${item.quantity}</td>
      <td style="padding:12px 8px;border-bottom:1px solid #e2e8f0;text-align:right">${money(item.unitPrice)}</td>
      <td style="padding:12px 8px;border-bottom:1px solid #e2e8f0;text-align:right">${money(item.total)}</td></tr>`).join('');
    const discount = Number(bill.discountAmount);
    const html = `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#0f172a">
      <div style="max-width:720px;margin:32px auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0">
      <header style="padding:28px 32px;background:#0f766e;color:#fff"><div style="font-size:12px;letter-spacing:2px;text-transform:uppercase">Operly &#272;&#224; N&#7861;ng</div><h1 style="margin:8px 0 0;font-size:24px">Electronic invoice</h1></header>
      <main style="padding:28px 32px"><div style="display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap">
      <div><div style="color:#64748b;font-size:12px">INVOICE NUMBER</div><strong style="font-size:18px">${escapeHtml(bill.billCode)}</strong></div>
      <div style="text-align:right"><div style="color:#64748b;font-size:12px">ISSUED</div><strong>${escapeHtml(issuedAt)}</strong></div></div>
      <p style="margin:18px 0 22px;color:#334155">Table: <strong>${escapeHtml(bill.session.table.tableNumber)}</strong></p>
      <table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="background:#f8fafc;color:#475569;text-align:left"><th style="padding:10px 8px">Item</th><th style="padding:10px 8px;text-align:center">Qty</th><th style="padding:10px 8px;text-align:right">Unit price</th><th style="padding:10px 8px;text-align:right">Total</th></tr></thead><tbody>${itemRows || '<tr><td colspan="4" style="padding:14px 8px">No line items</td></tr>'}</tbody></table>
      <div style="max-width:340px;margin:18px 0 0 auto;font-size:14px"><div style="display:flex;justify-content:space-between;padding:5px 0"><span>Subtotal</span><span>${money(Number(bill.subtotalAmount))}</span></div><div style="display:flex;justify-content:space-between;padding:5px 0;color:#b91c1c"><span>Discount</span><span>-${money(discount)}</span></div><div style="display:flex;justify-content:space-between;padding:5px 0;color:#64748b"><span>VAT</span><span>Included in payable total</span></div><div style="display:flex;justify-content:space-between;border-top:1px solid #cbd5e1;margin-top:8px;padding-top:12px;font-size:18px;font-weight:700"><span>Total</span><span>${money(Number(bill.finalAmount))}</span></div></div>
      <section style="margin-top:26px;padding:16px;background:#f8fafc;border-radius:10px;font-size:14px;line-height:1.8"><div>Payment method: <strong>${escapeHtml(latestPayment?.paymentMethod || '—')}</strong></div><div>Transaction reference: <strong>${escapeHtml(latestPayment?.transactionCode || '—')}</strong></div><div>Invoice lookup code: <strong style="font-family:monospace">${escapeHtml(lookupCode)}</strong></div></section>
      <p style="color:#64748b;font-size:12px;line-height:1.6;margin:22px 0 0">Please keep this invoice and its lookup code for your records.</p></main>
      <footer style="padding:18px 32px;background:#f8fafc;color:#64748b;font-size:12px">Operly &#272;&#224; N&#7861;ng · Thank you for dining with us.</footer></div></body></html>`;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
    try {
      await transporter.sendMail({
        from: { name: 'Operly \u0110\u00e0 N\u1eb5ng', address: user },
        to: recipientEmail,
        subject: `Operly e-invoice ${bill.billCode}`,
        html,
      });
    } catch {
      throw new InternalServerErrorException(
        'Unable to send the e-invoice email. Verify SMTP settings and try again.',
      );
    }
    return { billId: bill.id, billCode: bill.billCode, recipientEmail, lookupCode, sentAt: new Date().toISOString() };
  }

  /**
   * Processes a payment against a Bill.
   * Supports split billing and multi-method payments.
   * Atomically closes the DiningSession and releases the Table ONLY when all bills for the session are settled.
   */
  async processPayment(billId: string, cashierId: string, dto: ProcessPaymentDto) {
    return this.prisma.$transaction(async (tx) => {
      const bill = await tx.bill.findUnique({
        where: { id: billId },
        include: {
          payments: {
            where: { status: PaymentStatus.SUCCESS },
          },
          session: {
            include: { table: true },
          },
        },
      });

      if (!bill) {
        throw new NotFoundException(`Bill with ID "${billId}" was not found`);
      }

      if (bill.status === BillStatus.PAID) {
        throw new BadRequestException('Bill is already fully paid');
      }

      if (bill.status === BillStatus.VOIDED) {
        throw new BadRequestException('Cannot process payment on a VOIDED bill');
      }

      // Recalculate discount & finalAmount if Manager approved an exceptional Discount Override
      const billSubtotal = Number(bill.subtotalAmount || 0);
      const approvedOverrideDiscount = await this.resolveApprovedOverrideDiscountForSession(
        tx,
        bill.session,
        billSubtotal,
      );
      const existingDiscount = Number(bill.discountAmount || 0);
      const hasHigherOverride = approvedOverrideDiscount > existingDiscount;
      const effectiveDiscountAmount = hasHigherOverride
        ? Math.min(billSubtotal, approvedOverrideDiscount)
        : existingDiscount;
      const effectiveFinalAmount = hasHigherOverride
        ? Math.max(0, billSubtotal - effectiveDiscountAmount)
        : Number(bill.finalAmount);

      // Calculate outstanding balance
      const alreadySettled = bill.payments.reduce(
        (sum, p) => sum + (Number(p.amountPaid) - Number(p.changeAmount)),
        0,
      );
      const remainingBalance = effectiveFinalAmount - alreadySettled;

      if (remainingBalance > 0 && dto.amountPaid <= 0) {
        throw new BadRequestException('Payment amount must be greater than zero while balance remains');
      }

      if (remainingBalance <= 0 && !hasHigherOverride && dto.amountPaid > 0) {
        throw new BadRequestException('No outstanding balance remaining on this bill');
      }

      let changeAmount = 0;
      let payment: any = null;
      let newRemaining = Math.max(0, remainingBalance);

      if (remainingBalance > 0) {
        if (dto.amountPaid >= remainingBalance) {
          if (dto.paymentMethod === PaymentMethod.CASH) {
            changeAmount = dto.amountPaid - remainingBalance;
          } else if (dto.amountPaid > remainingBalance) {
            throw new BadRequestException(
              `Non-cash payment amount (${dto.amountPaid.toLocaleString()} VND) cannot exceed remaining balance (${remainingBalance.toLocaleString()} VND)`,
            );
          }
        }

        payment = await tx.payment.create({
          data: {
            billId: bill.id,
            cashierId,
            paymentMethod: dto.paymentMethod,
            amountPaid: dto.amountPaid,
            changeAmount,
            transactionCode: dto.transactionCode?.trim() || null,
            status: PaymentStatus.SUCCESS,
          },
        });

        const netApplied = dto.amountPaid - changeAmount;
        newRemaining = remainingBalance - netApplied;
      }

      const updatedBillStatus =
        newRemaining <= 0 ? BillStatus.PAID : BillStatus.PARTIALLY_PAID;

      const updatedBill = await tx.bill.update({
        where: { id: bill.id },
        data: {
          status: updatedBillStatus,
          ...(hasHigherOverride
            ? {
                discountAmount: effectiveDiscountAmount,
                finalAmount: effectiveFinalAmount,
              }
            : {}),
        },
      });

      // Check whether ALL bills for this dining session are now fully paid
      const allSessionBills = await tx.bill.findMany({
        where: { sessionId: bill.sessionId },
      });

      const allBillsSettled = allSessionBills.every(
        (b) => (b.id === bill.id ? updatedBillStatus : b.status) === BillStatus.PAID,
      );

      let sessionClosed = false;

      if (allBillsSettled) {
        if (typeof (tx as any).order?.updateMany === 'function') {
          await tx.order.updateMany({
            where: {
              sessionId: bill.sessionId,
              status: { not: OrderStatus.CANCELLED },
            },
            data: { status: OrderStatus.COMPLETED },
          });
        }

        // Automatically close dining session and release table (plus any merged group tables) to CLEANING
        await tx.diningSession.update({
          where: { id: bill.sessionId },
          data: {
            status: SessionStatus.CLOSED,
            endTime: new Date(),
            closedById: cashierId,
          },
        });

        const grpMatch = String(bill.session?.sessionCode || '').match(/__GRP:([A-Z0-9,_-]+)$/i);
        const mergedTableNumbers = grpMatch
          ? grpMatch[1].split(',').map((t) => t.trim()).filter(Boolean)
          : [];

        if (mergedTableNumbers.length > 0 && typeof (tx as any).table?.updateMany === 'function') {
          await tx.table.updateMany({
            where: {
              OR: [
                { id: bill.session.tableId },
                { tableNumber: { in: mergedTableNumbers } },
              ],
            },
            data: { status: TableStatus.CLEANING },
          });
        } else {
          await tx.table.update({
            where: { id: bill.session.tableId },
            data: { status: TableStatus.CLEANING },
          });
        }

        sessionClosed = true;
      }

      return {
        payment,
        bill: updatedBill,
        remainingBalance: Math.max(0, newRemaining),
        sessionClosed,
      };
    });
  }

  /**
   * Issues a refund for a successful payment.
   * Enforces Manager/Admin authorization and transaction safety.
   */
  async createRefund(paymentId: string, managerId: string, dto: CreateRefundDto) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: {
          refunds: true,
          bill: true,
        },
      });

      if (!payment) {
        throw new NotFoundException(`Payment "${paymentId}" was not found`);
      }

      if (payment.status !== PaymentStatus.SUCCESS) {
        throw new BadRequestException(
          `Cannot refund a payment with status "${payment.status}"`,
        );
      }

      const totalRefundedAlready = payment.refunds.reduce(
        (sum, r) => sum + Number(r.amount),
        0,
      );

      const netPaid = Number(payment.amountPaid) - Number(payment.changeAmount);
      const availableToRefund = netPaid - totalRefundedAlready;

      if (dto.amount > availableToRefund) {
        throw new BadRequestException(
          `Requested refund amount (${dto.amount.toLocaleString()} VND) exceeds refundable payment balance (${availableToRefund.toLocaleString()} VND)`,
        );
      }

      // Record refund
      const refund = await tx.refund.create({
        data: {
          paymentId: payment.id,
          managerId,
          amount: dto.amount,
          reason: dto.reason.trim(),
        },
      });

      // Update payment status if fully refunded
      if (totalRefundedAlready + dto.amount >= netPaid) {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: PaymentStatus.REFUNDED },
        });
      }

      const billPayments = await tx.payment.findMany({ where: { billId: payment.billId }, include: { refunds: true } });
      const remainingCollected = billPayments.reduce((sum, row) => {
        const collected = row.status === PaymentStatus.SUCCESS || row.status === PaymentStatus.REFUNDED
          ? Number(row.amountPaid) - Number(row.changeAmount)
          : 0;
        return sum + Math.max(0, collected - row.refunds.reduce((refundSum, refund) => refundSum + Number(refund.amount), 0));
      }, 0);
      const billStatus = remainingCollected <= 0 ? BillStatus.VOIDED : BillStatus.PARTIALLY_PAID;
      if (payment.bill.status !== billStatus) {
        await tx.bill.update({
          where: { id: payment.billId },
          data: { status: billStatus },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: managerId,
          action: 'PAYMENT_REFUNDED',
          entityName: 'Payment',
          entityId: payment.id,
          oldValues: { status: payment.status, billStatus: payment.bill.status },
          newValues: { amount: dto.amount, reason: dto.reason.trim(), billStatus },
        },
      });

      return refund;
    });
  }

  async voidBill(billId: string, actorId: string, reason: string) {
    return this.prisma.$transaction(async (tx) => {
      const bill = await tx.bill.findUnique({ where: { id: billId }, include: { payments: true } });
      if (!bill) throw new NotFoundException(`Bill "${billId}" was not found`);
      if (bill.status === BillStatus.VOIDED) throw new BadRequestException('Bill is already voided');
      const hasSuccessfulPayment = bill.payments.some((payment) => payment.status === PaymentStatus.SUCCESS || payment.status === PaymentStatus.REFUNDED);
      if (hasSuccessfulPayment) throw new BadRequestException('Paid bills must be refunded through the refund workflow before they can be voided');
      const updated = await tx.bill.update({ where: { id: billId }, data: { status: BillStatus.VOIDED } });
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'BILL_VOIDED',
          entityName: 'Bill',
          entityId: billId,
          oldValues: { status: bill.status },
          newValues: { status: updated.status, reason: reason.trim() },
        },
      });
      return updated;
    });
  }

  /**
   * Promotions management
   */
  async createPromotion(dto: CreatePromotionDto) {
    const existing = await this.prisma.promotion.findUnique({
      where: { code: dto.code.trim().toUpperCase() },
    });

    if (existing) {
      throw new BadRequestException(
        `Promotion with code "${dto.code.trim().toUpperCase()}" already exists`,
      );
    }

    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);

    if (start >= end) {
      throw new BadRequestException('Promotion startDate must be before endDate');
    }

    return this.prisma.promotion.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        description: dto.description?.trim() || null,
        discountPercent: dto.discountPercent ?? null,
        discountAmount: dto.discountAmount ?? null,
        maxDiscount: dto.maxDiscount ?? null,
        minOrderAmount: dto.minOrderAmount ?? null,
        startDate: start,
        endDate: end,
        isActive: true,
      },
    });
  }

  async findAllPromotions() {
    return this.prisma.promotion.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findActivePromotions() {
    const now = new Date();
    return this.prisma.promotion.findMany({
      where: {
        isActive: true,
        startDate: { lte: now },
        endDate: { gte: now },
      },
      orderBy: { endDate: 'asc' },
    });
  }

  async togglePromotion(id: string) {
    const promo = await this.prisma.promotion.findUnique({ where: { id } });
    if (!promo) {
      throw new NotFoundException(`Promotion with ID "${id}" was not found`);
    }
    return this.prisma.promotion.update({
      where: { id },
      data: { isActive: !promo.isActive },
    });
  }
}

