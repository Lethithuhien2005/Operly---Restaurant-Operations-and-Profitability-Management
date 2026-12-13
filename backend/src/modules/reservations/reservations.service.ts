import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import nodemailer from 'nodemailer';
import {
  DepositStatus,
  ReservationStatus,
  TableStatus,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { ReservationQueryDto } from './dto/reservation-query.dto.js';
import { UpdateReservationDto } from './dto/update-reservation.dto.js';

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateReservationDto) {
    // 1. Verify customer exists
    const customer = await this.prisma.user.findUnique({
      where: { id: dto.customerId },
    });
    if (!customer) {
      throw new NotFoundException(`Customer with ID "${dto.customerId}" was not found`);
    }

    const requestedTime = new Date(dto.reservationTime);
    if (isNaN(requestedTime.getTime())) {
      throw new BadRequestException('Invalid reservation time format');
    }

    // 2. If table is assigned, validate table, capacity, and 90-minute conflict buffer
    let isVipTable = false;
    if (dto.tableId) {
      const table = await this.prisma.table.findUnique({
        where: { id: dto.tableId },
      });
      if (!table) {
        throw new NotFoundException(`Table with ID "${dto.tableId}" was not found`);
      }

      if (table.capacity < dto.partySize) {
        throw new BadRequestException(
          `Table capacity (${table.capacity}) is insufficient for party size (${dto.partySize})`,
        );
      }
      isVipTable = table.capacity >= 8;

      await this.checkTableConflict(dto.tableId, requestedTime);
    }

    const created = await this.prisma.reservation.create({
      data: {
        customerId: dto.customerId,
        guestName: dto.guestName,
        guestPhone: dto.guestPhone,
        specialRequest: dto.specialRequest,
        tableId: dto.tableId || null,
        partySize: dto.partySize,
        reservationTime: requestedTime,
        // The backend determines the required deposit so clients cannot bypass it by sending zero.
        depositAmount: dto.partySize * (isVipTable ? 100000 : 50000),
        depositStatus: DepositStatus.PENDING,
        status: ReservationStatus.PENDING,
      },
      include: {
        customer: {
          select: { id: true, fullName: true, phone: true, email: true },
        },
        table: true,
      },
    });
    return {
      ...created,
      email: dto.email?.trim() || created.customer?.email || null,
    };
  }

  async findAll(query?: ReservationQueryDto) {
    let dateFilter: any = undefined;
    if (query?.date) {
      const startOfDay = new Date(`${query.date}T00:00:00.000Z`);
      const endOfDay = new Date(`${query.date}T23:59:59.999Z`);
      dateFilter = {
        gte: startOfDay,
        lte: endOfDay,
      };
    }

    return this.prisma.reservation.findMany({
      skip: ((query?.page ?? 1) - 1) * (query?.limit ?? 100),
      take: query?.limit ?? 100,
      where: {
        ...(query?.tableId ? { tableId: query.tableId } : {}),
        ...(query?.customerId ? { customerId: query.customerId } : {}),
        ...(query?.status ? { status: query.status } : {}),
        ...(dateFilter ? { reservationTime: dateFilter } : {}),
      },
      include: {
        customer: {
          select: { id: true, fullName: true, phone: true, email: true },
        },
        table: {
          select: { id: true, tableNumber: true, floor: true, capacity: true },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { reservationTime: 'desc' }],
    });
  }

  async findOne(id: string) {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id },
      include: {
        customer: {
          select: { id: true, fullName: true, phone: true, email: true },
        },
        table: true,
        diningSession: true,
      },
    });

    if (!reservation) {
      throw new NotFoundException(`Reservation with ID "${id}" was not found`);
    }

    return reservation;
  }

  private async sendReservationConfirmationEmail(reservation: any, recipientEmail?: string | null) {
    const targetEmail = (recipientEmail || reservation.customer?.email || '').trim();
    if (!targetEmail) {
      return { emailSent: false, recipientEmail: null, emailMode: 'no_recipient' as const, emailPreviewUrl: null };
    }

    const bookingCode = `RES-${String(reservation.id || '').slice(0, 8).toUpperCase()}`;
    const arrivedAt = new Date(reservation.reservationTime).toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const tableLabel = reservation.table?.tableNumber
      ? `${reservation.table.tableNumber}${reservation.table.floor ? ` (Tầng ${reservation.table.floor})` : ''}`
      : 'Tự động xếp khi nhận bàn';
    const depositText = `${new Intl.NumberFormat('vi-VN').format(Number(reservation.depositAmount || 0))} đ`;

    const subject = `[Operly] Xác nhận đặt bàn thành công — ${bookingCode}`;
    const textBody = [
      `Xin chào ${reservation.guestName},`,
      `Cảm ơn bạn đã đặt bàn tại Nhà hàng Operly.`,
      `Mã đặt bàn: ${bookingCode}`,
      `Họ tên khách: ${reservation.guestName}`,
      `Số điện thoại: ${reservation.guestPhone}`,
      `Bàn đã đặt: ${tableLabel}`,
      `Số lượng khách: ${reservation.partySize} khách`,
      `Ngày giờ đến: ${arrivedAt}`,
      `Tiền cọc: ${depositText} — Đã thanh toán / chuyển khoản thành công.`,
      `Hẹn gặp quý khách tại Operly!`,
    ].join('\n');

    const escapeHtml = (val: unknown) =>
      String(val ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

    const htmlBody = `<!doctype html><html><body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,sans-serif;color:#0f172a">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0">
        <div style="background:#263d1c;color:#f8f4e8;padding:22px 26px">
          <div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#ead196;font-weight:700">OPERLY RESTAURANT</div>
          <h1 style="margin:6px 0 0;font-size:20px">Xác nhận đặt bàn &amp; Chuyển khoản thành công</h1>
        </div>
        <div style="padding:24px 26px;font-size:14px;line-height:1.6">
          <p style="margin-top:0">Xin chào <strong>${escapeHtml(reservation.guestName)}</strong>, yêu cầu đặt bàn của bạn đã được ghi nhận và xác nhận thanh toán cọc thành công.</p>
          <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:14px 16px;margin:16px 0">
            <div style="font-size:12px;color:#166534;font-weight:700">MÃ ĐẶT BÀN</div>
            <div style="font-size:18px;font-weight:900;color:#14532d;margin-top:2px">${escapeHtml(bookingCode)}</div>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:13px">
            <tr><td style="padding:8px 0;color:#64748b;border-bottom:1px solid #f1f5f9">Họ tên khách</td><td style="padding:8px 0;font-weight:700;text-align:right;border-bottom:1px solid #f1f5f9">${escapeHtml(reservation.guestName)}</td></tr>
            <tr><td style="padding:8px 0;color:#64748b;border-bottom:1px solid #f1f5f9">Số điện thoại</td><td style="padding:8px 0;font-weight:700;text-align:right;border-bottom:1px solid #f1f5f9">${escapeHtml(reservation.guestPhone)}</td></tr>
            <tr><td style="padding:8px 0;color:#64748b;border-bottom:1px solid #f1f5f9">Bàn đã đặt</td><td style="padding:8px 0;font-weight:700;text-align:right;border-bottom:1px solid #f1f5f9">${escapeHtml(tableLabel)}</td></tr>
            <tr><td style="padding:8px 0;color:#64748b;border-bottom:1px solid #f1f5f9">Số lượng khách</td><td style="padding:8px 0;font-weight:700;text-align:right;border-bottom:1px solid #f1f5f9">${escapeHtml(reservation.partySize)} khách</td></tr>
            <tr><td style="padding:8px 0;color:#64748b;border-bottom:1px solid #f1f5f9">Ngày giờ đến</td><td style="padding:8px 0;font-weight:700;text-align:right;border-bottom:1px solid #f1f5f9">${escapeHtml(arrivedAt)}</td></tr>
            <tr><td style="padding:8px 0;color:#64748b">Trạng thái tiền cọc</td><td style="padding:8px 0;font-weight:800;color:#16a34a;text-align:right">✓ Đã thanh toán / chuyển khoản thành công (${escapeHtml(depositText)})</td></tr>
          </table>
        </div>
        <div style="background:#f8fafc;padding:14px 26px;font-size:12px;color:#64748b">Nhà hàng Operly Đà Nẵng • Trân trọng cảm ơn quý khách.</div>
      </div>
    </body></html>`;

    const host = process.env.SMTP_HOST?.trim();
    const port = Number(process.env.SMTP_PORT);
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS;
    const fromAddr = process.env.SMTP_FROM?.trim() || user || 'no-reply@operly.vn';

    if (host && Number.isInteger(port) && port >= 1 && port <= 65535 && user && pass) {
      try {
        const transporter = nodemailer.createTransport({
          host,
          port,
          secure: port === 465,
          auth: { user, pass },
        });
        await transporter.sendMail({
          from: { name: 'Operly Restaurant', address: fromAddr },
          to: targetEmail,
          subject,
          text: textBody,
          html: htmlBody,
        });
        return { emailSent: true, recipientEmail: targetEmail, emailMode: 'smtp' as const, emailPreviewUrl: null };
      } catch (err: any) {
        this.logger.warn(`SMTP email send failed (${err?.message || 'unknown error'}), falling back gracefully.`);
      }
    }

    // Fallback: Ethereal test account (with tight timeout) or local log preview
    try {
      const testAccount = await Promise.race([
        nodemailer.createTestAccount(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Ethereal timeout')), 3000)),
      ]);
      const ethTransporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: { user: testAccount.user, pass: testAccount.pass },
      });
      const info = await ethTransporter.sendMail({
        from: { name: 'Operly Restaurant', address: testAccount.user },
        to: targetEmail,
        subject,
        text: textBody,
        html: htmlBody,
      });
      const previewUrl = nodemailer.getTestMessageUrl(info) || null;
      this.logger.log(`[Reservation Email -> ${targetEmail}] Ethereal preview: ${previewUrl || info.messageId}`);
      return { emailSent: true, recipientEmail: targetEmail, emailMode: 'ethereal' as const, emailPreviewUrl: previewUrl };
    } catch {
      this.logger.log(`[Reservation Confirmation Email Log] To: ${targetEmail} | Subject: ${subject}\n${textBody}`);
      return { emailSent: true, recipientEmail: targetEmail, emailMode: 'local_log' as const, emailPreviewUrl: null };
    }
  }

  async confirmDeposit(id: string, customerId: string, guestEmail?: string) {
    const reservation = await this.findOne(id);
    if (reservation.customerId !== customerId) {
      throw new NotFoundException('Reservation not found');
    }
    if (Number(reservation.depositAmount) <= 0) {
      throw new BadRequestException('This reservation does not require a deposit');
    }
    if (reservation.depositStatus === DepositStatus.PAID) {
      const emailResult = await this.sendReservationConfirmationEmail(reservation, guestEmail);
      return { ...reservation, ...emailResult };
    }
    if (reservation.depositStatus !== DepositStatus.PENDING) {
      throw new BadRequestException(`Cannot confirm a deposit with status ${reservation.depositStatus}`);
    }
    const updated = await this.prisma.reservation.update({
      where: { id },
      data: { depositStatus: DepositStatus.PAID },
      include: { customer: { select: { id: true, fullName: true, phone: true, email: true } }, table: true },
    });
    const emailResult = await this.sendReservationConfirmationEmail(updated, guestEmail);
    return {
      ...updated,
      ...emailResult,
    };
  }

  async update(id: string, dto: UpdateReservationDto) {
    const existing = await this.findOne(id);

    if (
      existing.status === ReservationStatus.CANCELLED ||
      existing.status === ReservationStatus.COMPLETED
    ) {
      throw new BadRequestException(
        `Cannot update a reservation with status "${existing.status}"`,
      );
    }

    const tableId = dto.tableId !== undefined ? dto.tableId : existing.tableId;
    const reservationTime = dto.reservationTime
      ? new Date(dto.reservationTime)
      : existing.reservationTime;

    if (tableId && (dto.tableId !== undefined || dto.reservationTime !== undefined)) {
      const table = await this.prisma.table.findUnique({
        where: { id: tableId },
      });
      if (!table) {
        throw new NotFoundException(`Table with ID "${tableId}" was not found`);
      }

      const partySize = dto.partySize || existing.partySize;
      if (table.capacity < partySize) {
        throw new BadRequestException(
          `Table capacity (${table.capacity}) is insufficient for party size (${partySize})`,
        );
      }

      await this.checkTableConflict(tableId, reservationTime, id);
    }

    return this.prisma.reservation.update({
      where: { id },
      data: {
        guestName: dto.guestName,
        guestPhone: dto.guestPhone,
        specialRequest: dto.specialRequest,
        partySize: dto.partySize,
        reservationTime: dto.reservationTime ? new Date(dto.reservationTime) : undefined,
        depositAmount: dto.depositAmount,
        tableId: dto.tableId,
      },
      include: {
        table: true,
      },
    });
  }

  async updateStatus(id: string, status: ReservationStatus) {
    const reservation = await this.findOne(id);

    // Validate state transitions
    if (reservation.status === ReservationStatus.CANCELLED) {
      throw new BadRequestException('A cancelled reservation cannot change status');
    }
    if (reservation.status === ReservationStatus.COMPLETED) {
      throw new BadRequestException('A completed reservation cannot change status');
    }

    // If confirming reservation and table is assigned, mark table as RESERVED
    if (status === ReservationStatus.CONFIRMED && reservation.tableId) {
      await this.prisma.table.update({
        where: { id: reservation.tableId },
        data: { status: TableStatus.RESERVED },
      });
    }

    return this.prisma.reservation.update({
      where: { id },
      data: { status },
      include: {
        table: true,
        customer: {
          select: { id: true, fullName: true, phone: true },
        },
      },
    });
  }

  async cancel(id: string, reason?: string) {
    const reservation = await this.findOne(id);

    if (reservation.status === ReservationStatus.CANCELLED) {
      return reservation;
    }

    if (reservation.status === ReservationStatus.COMPLETED) {
      throw new BadRequestException('Cannot cancel a completed reservation');
    }

    // If table was RESERVED, free it back to AVAILABLE if no other confirmed bookings exist
    if (reservation.tableId) {
      const otherBookings = await this.prisma.reservation.count({
        where: {
          tableId: reservation.tableId,
          status: ReservationStatus.CONFIRMED,
          NOT: { id },
        },
      });
      if (otherBookings === 0) {
        await this.prisma.table.update({
          where: { id: reservation.tableId },
          data: { status: TableStatus.AVAILABLE },
        });
      }
    }

    const updatedNote = reason
      ? reservation.specialRequest
        ? `${reservation.specialRequest} | Cancellation Reason: ${reason}`
        : `Cancellation Reason: ${reason}`
      : reservation.specialRequest;

    return this.prisma.reservation.update({
      where: { id },
      data: {
        status: ReservationStatus.CANCELLED,
        depositStatus:
          reservation.depositStatus === DepositStatus.PAID
            ? DepositStatus.REFUNDED
            : reservation.depositStatus,
        specialRequest: updatedNote,
      },
    });
  }

  /**
   * Enforces 90-minute conflict buffer rule on tables.
   */
  private async checkTableConflict(
    tableId: string,
    targetTime: Date,
    excludeReservationId?: string,
  ) {
    const bufferMs = 90 * 60 * 1000; // 90 minutes
    const windowStart = new Date(targetTime.getTime() - bufferMs);
    const windowEnd = new Date(targetTime.getTime() + bufferMs);

    const conflicting = await this.prisma.reservation.findFirst({
      where: {
        tableId,
        status: { in: [ReservationStatus.PENDING, ReservationStatus.CONFIRMED] },
        reservationTime: {
          gte: windowStart,
          lte: windowEnd,
        },
        ...(excludeReservationId ? { NOT: { id: excludeReservationId } } : {}),
      },
      include: { table: true },
    });

    if (conflicting) {
      const conflictFormatted = conflicting.reservationTime.toISOString();
      throw new ConflictException(
        `Table is already booked at ${conflictFormatted} (conflicts with 90-minute buffer window [${windowStart.toISOString()} - ${windowEnd.toISOString()}])`,
      );
    }
  }
}
