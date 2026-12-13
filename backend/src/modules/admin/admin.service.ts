import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  BillStatus,
  OrderItemStatus,
  OrderStatus,
  RoleName,
  SessionStatus,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export interface SystemConfigState {
  restaurantName: string;
  branchName: string;
  currency: string;
  timezone: string;
  vatPercent: number;
  serviceChargePercent: number;
  sessionTimeoutMinutes: number;
  requireManagerApprovalDiscountOverPct: number;
  lowStockAlertMultiplier: number;
  auditRetentionDays: number;
  maintenanceMode: boolean;
}

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  private async writeAuditLog(
    actorId: string | null,
    action: string,
    entityName: string,
    entityId: string | null,
    oldValues: unknown,
    newValues: unknown,
  ) {
    await this.prisma.auditLog.create({
      data: {
        userId: actorId,
        action,
        entityName,
        entityId,
        oldValues: oldValues ? (oldValues as any) : undefined,
        newValues: newValues ? (newValues as any) : undefined,
      },
    });
  }

  async listUsers() {
    const users = await this.prisma.user.findMany({
      include: {
        role: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      isActive: u.isActive,
      roleId: u.roleId,
      role: u.role.name,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
    }));
  }

  private async ensureNotLastActiveAdmin(targetUser: { id: string; isActive: boolean; role: { name: RoleName } }) {
    if (targetUser.role.name === RoleName.ADMIN && targetUser.isActive) {
      const activeAdmins = await this.prisma.user.count({
        where: { isActive: true, role: { name: RoleName.ADMIN } },
      });
      if (activeAdmins <= 1) {
        throw new BadRequestException('Cannot suspend, demote, or delete the last active ADMIN account');
      }
    }
  }

  async createUser(
    actorId: string,
    dto: { fullName: string; phone: string; email?: string; password: string; roleName: RoleName; isActive?: boolean },
  ) {
    const existingPhone = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
    if (existingPhone) throw new ConflictException('Phone number is already registered');

    if (dto.email) {
      const existingEmail = await this.prisma.user.findUnique({ where: { email: dto.email } });
      if (existingEmail) throw new ConflictException('Email is already registered');
    }

    const role = await this.prisma.role.findUnique({ where: { name: dto.roleName } });
    if (!role) throw new BadRequestException(`Role ${dto.roleName} not found`);

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        phone: dto.phone.trim(),
        email: dto.email?.trim() || null,
        passwordHash,
        roleId: role.id,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
      include: { role: true },
    });

    await this.writeAuditLog(actorId, 'USER_CREATED', 'User', created.id, null, {
      fullName: created.fullName,
      phone: created.phone,
      email: created.email,
      role: created.role.name,
      isActive: created.isActive,
    });

    return {
      id: created.id,
      fullName: created.fullName,
      email: created.email,
      phone: created.phone,
      isActive: created.isActive,
      roleId: created.roleId,
      role: created.role.name,
      createdAt: created.createdAt,
    };
  }

  async updateUser(
    actorId: string,
    id: string,
    dto: { fullName?: string; email?: string; phone?: string; roleName?: RoleName },
  ) {
    const user = await this.prisma.user.findUnique({ where: { id }, include: { role: true } });
    if (!user) throw new NotFoundException(`User ${id} not found`);

    if (dto.phone && dto.phone !== user.phone) {
      const dupPhone = await this.prisma.user.findFirst({ where: { phone: dto.phone, id: { not: id } } });
      if (dupPhone) throw new ConflictException('Phone number is already in use');
    }

    if (dto.email && dto.email !== user.email) {
      const dupEmail = await this.prisma.user.findFirst({ where: { email: dto.email, id: { not: id } } });
      if (dupEmail) throw new ConflictException('Email address is already in use');
    }

    let roleId = user.roleId;
    if (dto.roleName && dto.roleName !== user.role.name) {
      if (user.role.name === RoleName.ADMIN) {
        await this.ensureNotLastActiveAdmin(user);
      }
      const targetRole = await this.prisma.role.findUnique({ where: { name: dto.roleName } });
      if (!targetRole) throw new BadRequestException(`Role ${dto.roleName} not found`);
      roleId = targetRole.id;
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        fullName: dto.fullName !== undefined ? dto.fullName.trim() : user.fullName,
        email: dto.email !== undefined ? dto.email?.trim() || null : user.email,
        phone: dto.phone !== undefined ? dto.phone.trim() : user.phone,
        roleId,
      },
      include: { role: true },
    });

    await this.writeAuditLog(
      actorId,
      'USER_UPDATED',
      'User',
      id,
      { fullName: user.fullName, email: user.email, phone: user.phone, role: user.role.name },
      { fullName: updated.fullName, email: updated.email, phone: updated.phone, role: updated.role.name },
    );

    return {
      id: updated.id,
      fullName: updated.fullName,
      email: updated.email,
      phone: updated.phone,
      isActive: updated.isActive,
      roleId: updated.roleId,
      role: updated.role.name,
    };
  }

  async toggleUserStatus(actorId: string, id: string, isActive?: boolean) {
    const user = await this.prisma.user.findUnique({ where: { id }, include: { role: true } });
    if (!user) throw new NotFoundException(`User ${id} not found`);

    const nextActive = isActive !== undefined ? isActive : !user.isActive;
    if (!nextActive) {
      if (actorId === id) {
        throw new BadRequestException('You cannot suspend your own account');
      }
      await this.ensureNotLastActiveAdmin(user);
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: { isActive: nextActive },
      include: { role: true },
    });

    // Revoke active refresh tokens on suspension
    if (!nextActive) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.writeAuditLog(
      actorId,
      nextActive ? 'USER_ACTIVATED' : 'USER_SUSPENDED',
      'User',
      id,
      { isActive: user.isActive },
      { isActive: nextActive },
    );

    return {
      id: updated.id,
      fullName: updated.fullName,
      isActive: updated.isActive,
      role: updated.role.name,
    };
  }

  async deleteUser(actorId: string, id: string) {
    if (actorId === id) {
      throw new BadRequestException('You cannot delete your own account');
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        role: true,
        _count: {
          select: {
            reservations: true,
            openedSessions: true,
            closedSessions: true,
            orders: true,
            stockReceipts: true,
            stockMovements: true,
            bills: true,
            payments: true,
            refunds: true,
            shiftAssignments: true,
            attendances: true,
          },
        },
      },
    });
    if (!user) throw new NotFoundException(`User ${id} not found`);

    await this.ensureNotLastActiveAdmin(user);

    const hasBusinessHistory = Object.values(user._count).some((count) => count > 0);
    if (hasBusinessHistory) {
      // Safe archival: deactivate & revoke sessions without deleting historical business records
      await this.prisma.user.update({
        where: { id },
        data: { isActive: false },
      });
      await this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.writeAuditLog(
        actorId,
        'USER_ARCHIVED',
        'User',
        id,
        { isActive: user.isActive, fullName: user.fullName },
        { isActive: false, reason: 'Has historical business records' },
      );
      return {
        id,
        action: 'ARCHIVED',
        message: `User "${user.fullName}" has historical business records and was safely archived (deactivated).`,
      };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.auditLog.updateMany({ where: { userId: id }, data: { userId: null } });
      await tx.user.delete({ where: { id } });
    });

    await this.writeAuditLog(
      actorId,
      'USER_DELETED',
      'User',
      id,
      { fullName: user.fullName, email: user.email, role: user.role.name },
      null,
    );

    return {
      id,
      action: 'DELETED',
      message: `User "${user.fullName}" permanently deleted.`,
    };
  }

  async listRoles() {
    const roles = await this.prisma.role.findMany({
      include: {
        rolePermissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
      orderBy: { name: 'asc' },
    });

    return roles.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      userCount: r._count.users,
      permissions: r.rolePermissions.map((rp) => rp.permission),
    }));
  }

  async listPermissions() {
    return this.prisma.permission.findMany({
      orderBy: { code: 'asc' },
    });
  }

  async updateRolePermissions(actorId: string, roleId: string, permissionIds: string[]) {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      include: { rolePermissions: { include: { permission: true } } },
    });
    if (!role) throw new NotFoundException(`Role ${roleId} not found`);

    const oldCodes = role.rolePermissions.map((rp) => rp.permission.code);

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId } });
      if (permissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: permissionIds.map((permissionId) => ({ roleId, permissionId })),
        });
      }
    });

    const updated = await this.prisma.role.findUnique({
      where: { id: roleId },
      include: { rolePermissions: { include: { permission: true } } },
    });

    await this.writeAuditLog(
      actorId,
      'ROLE_PERMISSIONS_UPDATED',
      'Role',
      roleId,
      { role: role.name, permissionsCount: oldCodes.length },
      { role: role.name, permissionsCount: permissionIds.length },
    );

    return {
      id: updated!.id,
      name: updated!.name,
      permissions: updated!.rolePermissions.map((rp) => rp.permission),
    };
  }

  async listAuditLogs(query: { action?: string; search?: string; limit?: number }) {
    const logs = await this.prisma.auditLog.findMany({
      where: {
        ...(query.action && query.action !== 'All' ? { action: query.action } : {}),
        ...(query.search
          ? {
              OR: [
                { action: { contains: query.search, mode: 'insensitive' } },
                { entityName: { contains: query.search, mode: 'insensitive' } },
                { entityId: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        user: { select: { id: true, fullName: true, email: true, role: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: query.limit || 100,
    });

    return logs;
  }

  async getSystemConfig() {
    return this.prisma.systemConfig.upsert({
      where: { id: 'global' },
      create: { id: 'global' },
      update: {},
    });
  }

  async updateSystemConfig(actorId: string, partial: Partial<SystemConfigState>) {
    const oldConfig = await this.getSystemConfig();
    const allowedFields: (keyof SystemConfigState)[] = [
      'restaurantName', 'branchName', 'currency', 'timezone', 'vatPercent',
      'serviceChargePercent', 'sessionTimeoutMinutes',
      'requireManagerApprovalDiscountOverPct', 'lowStockAlertMultiplier',
      'auditRetentionDays', 'maintenanceMode',
    ];
    const data = Object.fromEntries(
      allowedFields.filter((key) => partial[key] !== undefined).map((key) => [key, partial[key]]),
    );
    const updated = await this.prisma.systemConfig.update({
      where: { id: 'global' },
      data,
    });

    await this.writeAuditLog(
      actorId,
      'SYSTEM_CONFIG_UPDATED',
      'SystemConfig',
      'global',
      oldConfig,
      updated,
    );

    return updated;
  }

  private extractTableCandidates(rawTable?: string | null, rawTitle?: string | null): string[] {
    const sources = [rawTable, rawTitle].filter(Boolean).map((s) => String(s));
    const candidates = new Set<string>();
    for (const src of sources) {
      const parenMatch = src.match(/\(([^)]+)\)\s*$/);
      const token = (parenMatch ? parenMatch[1] : src).trim();
      if (token) candidates.add(token.toUpperCase());
      const numMatch = token.match(/\d+/);
      if (numMatch) {
        const rawNum = numMatch[0];
        const padded = rawNum.padStart(2, '0');
        candidates.add(`T${padded}`);
        candidates.add(`V${padded}`);
        candidates.add(`P${padded}`);
        candidates.add(`TK${padded}`);
        candidates.add(padded);
        candidates.add(rawNum);
      }
    }
    return [...candidates];
  }

  private extractDiscountRuleFromApproval(
    request: { type?: string | null; title?: string | null; reason?: string | null; details?: string | null; notes?: string | null; amount?: unknown },
    extraNotes = '',
    sessionSubtotal = 0,
  ): { discountPercent: number | null; fixedDiscountAmount: number | null } {
    const isDiscountOverride = /discount|giảm giá/i.test(String(request.type || '') + ' ' + String(request.title || ''));
    if (!isDiscountOverride) {
      return { discountPercent: null, fixedDiscountAmount: null };
    }

    const sources = [extraNotes, request.notes, request.details, request.reason, request.title]
      .filter(Boolean)
      .map((s) => String(s));

    for (const text of sources) {
      const pctMatches = [...text.matchAll(/(\d+(?:\.\d+)?)\s*%/g)];
      if (pctMatches.length > 0) {
        const lastPct = Number(pctMatches[pctMatches.length - 1][1]);
        if (Number.isFinite(lastPct) && lastPct > 0 && lastPct <= 100) {
          return { discountPercent: lastPct, fixedDiscountAmount: null };
        }
      }
    }

    const numericAmount = request.amount !== null && request.amount !== undefined ? Number(request.amount) : 0;
    if (Number.isFinite(numericAmount) && numericAmount > 0 && (sessionSubtotal <= 0 || numericAmount < sessionSubtotal)) {
      return { discountPercent: null, fixedDiscountAmount: Math.round(numericAmount) };
    }

    return { discountPercent: 40, fixedDiscountAmount: null };
  }

  private extractSessionIdFromDetails(details?: string | null): string | null {
    if (!details) return null;
    const match = String(details).match(/\[SESSION:([0-9a-f-]{36})\]/i);
    return match ? match[1] : null;
  }

  private stripSessionTag(details?: string | null): string | null {
    if (!details) return null;
    const cleaned = String(details).replace(/\s*\[SESSION:[0-9a-f-]{36}\]/gi, '').trim();
    return cleaned || null;
  }

  private async resolveActiveSessionByApproval(request: { tableName?: string | null; title?: string | null; details?: string | null }) {
    const taggedSessionId = this.extractSessionIdFromDetails(request.details);
    if (taggedSessionId) {
      const exactSession = await this.prisma.diningSession.findFirst({
        where: {
          id: taggedSessionId,
          status: { in: [SessionStatus.OPEN, SessionStatus.PAYING] },
        },
        include: {
          table: true,
          orders: {
            where: { status: { not: OrderStatus.CANCELLED } },
            include: {
              orderItems: {
                include: { menuItem: { select: { id: true, name: true } } },
              },
            },
          },
          bills: {
            where: { status: { in: [BillStatus.UNPAID, BillStatus.PARTIALLY_PAID] } },
            orderBy: { createdAt: 'desc' },
          },
        },
      });
      if (exactSession) {
        return { table: exactSession.table, session: exactSession };
      }
      return null;
    }

    const candidates = this.extractTableCandidates(request.tableName, request.title);
    if (candidates.length === 0) return null;

    const allTables = await this.prisma.table.findMany({
      include: {
        diningSessions: {
          where: { status: { in: [SessionStatus.OPEN, SessionStatus.PAYING] } },
          orderBy: { startTime: 'desc' },
          take: 1,
          include: {
            orders: {
              where: { status: { not: OrderStatus.CANCELLED } },
              include: {
                orderItems: {
                  include: { menuItem: { select: { id: true, name: true } } },
                },
              },
            },
            bills: {
              where: { status: { in: [BillStatus.UNPAID, BillStatus.PARTIALLY_PAID] } },
              orderBy: { createdAt: 'desc' },
            },
          },
        },
      },
    });

    const matchedTable = allTables.find((tbl) => {
      const tblNum = String(tbl.tableNumber || '').toUpperCase();
      return candidates.some((c) => c === tblNum || tblNum.endsWith(c));
    });

    if (!matchedTable) return null;
    return {
      table: matchedTable,
      session: matchedTable.diningSessions[0] || null,
    };
  }

  async listApprovalRequests() {
    const requests = await this.prisma.approvalRequest.findMany({
      include: { requester: { include: { role: true } }, processedBy: true },
      orderBy: [{ processedAt: 'desc' }, { createdAt: 'desc' }],
    });
    return requests.map((request) => {
      const candidates = this.extractTableCandidates(request.tableName, request.title);
      const tableCode = candidates.find((c) => /^[TVP]K?\d{2}$/.test(c)) || candidates[0] || null;
      const rule = this.extractDiscountRuleFromApproval(request);
      const sessionId = this.extractSessionIdFromDetails(request.details);
      return {
        id: request.id,
        type: request.type,
        category: request.category,
        urgency: request.urgency[0] + request.urgency.slice(1).toLowerCase(),
        title: request.title,
        requester: request.requester.fullName,
        requesterRole: request.requesterRole,
        timestamp: request.createdAt.toISOString(),
        table: request.tableName,
        tableCode,
        sessionId,
        amount: request.amount === null ? null : Number(request.amount),
        extractedDiscountPct: rule.discountPercent,
        extractedDiscountAmount: rule.fixedDiscountAmount,
        reason: request.reason,
        details: this.stripSessionTag(request.details),
        status: request.status[0] + request.status.slice(1).toLowerCase(),
        processedAt: request.processedAt?.toISOString() || null,
        processedBy: request.processedBy?.fullName || null,
        notes: request.notes,
      };
    });
  }

  async createApprovalRequest(
    actorId: string,
    dto: {
      type: string;
      category?: string;
      urgency?: string;
      title: string;
      table?: string;
      sessionId?: string;
      amount?: number;
      discountPercent?: number;
      reason: string;
      details?: string;
    },
  ) {
    const requester = await this.prisma.user.findUnique({ where: { id: actorId }, include: { role: true } });
    if (!requester) throw new NotFoundException('Approval requester not found');
    const baseDetails = dto.discountPercent && (!dto.details || !dto.details.includes('%'))
      ? `${dto.details ? `${dto.details} ` : ''}(Requested Discount: ${dto.discountPercent}%)`.trim()
      : dto.details || '';
    const normalizedDetails = dto.sessionId
      ? `${baseDetails} [SESSION:${dto.sessionId}]`.trim()
      : baseDetails || null;
    const created = await this.prisma.approvalRequest.create({
      data: {
        type: dto.type,
        category: dto.category || (dto.type === 'Void Dish' ? 'Billing' : 'Policy'),
        urgency: (dto.urgency || 'HIGH').toUpperCase(),
        title: dto.title,
        requesterId: actorId,
        requesterRole: requester.role.name,
        tableName: dto.table || null,
        amount: dto.amount ?? null,
        reason: dto.reason,
        details: normalizedDetails,
      },
    });
    await this.writeAuditLog(actorId, 'APPROVAL_REQUESTED', 'ApprovalRequest', created.id, null, { type: created.type, status: created.status });
    return created;
  }

  async processApprovalRequest(actorId: string, id: string, status: 'APPROVED' | 'REJECTED', notes = '') {
    const request = await this.prisma.approvalRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException(`Approval request ${id} not found`);
    if (request.status !== 'PENDING') throw new BadRequestException('This approval request has already been processed');

    const updated = await this.prisma.approvalRequest.update({
      where: { id },
      data: { status, notes, processedAt: new Date(), processedById: actorId },
    });

    if (status === 'APPROVED') {
      const resolved = await this.resolveActiveSessionByApproval(updated);
      const session = resolved?.session;
      if (session) {
        const isDiscountOverride = /discount|giảm giá/i.test(String(updated.type || '') + ' ' + String(updated.title || ''));
        const isVoidDish = /void|hủy món/i.test(String(updated.type || '') + ' ' + String(updated.title || ''));

        if (isVoidDish) {
          const voidTitleMatch = String(updated.title || '').match(/Void Dish:\s*(.+?)\s*(?:\([^)]+\))?$/i);
          const rawTargetName = (voidTitleMatch?.[1] || updated.title || '').trim().toLowerCase();
          const baseTargetName = rawTargetName.replace(/\s*\([^)]*\)\s*$/, '').trim();

          let voidedOrderId: string | null = null;
          for (const order of session.orders) {
            const matchItem = order.orderItems.find((oi) => {
              if (oi.itemStatus === OrderItemStatus.REJECTED) return false;
              const dishName = String(oi.menuItem?.name || '').toLowerCase();
              const baseDishName = dishName.replace(/\s*\([^)]*\)\s*$/, '').trim();
              return (
                dishName === rawTargetName ||
                baseDishName === baseTargetName ||
                (baseTargetName && dishName.includes(baseTargetName))
              );
            });
            if (matchItem) {
              await this.prisma.orderItem.update({
                where: { id: matchItem.id },
                data: {
                  itemStatus: OrderItemStatus.REJECTED,
                  rejectionReason: notes?.trim() || updated.reason || 'Approved void by Manager',
                },
              });
              matchItem.itemStatus = OrderItemStatus.REJECTED;
              voidedOrderId = order.id;
              break;
            }
          }

          if (voidedOrderId) {
            const affectedOrder = session.orders.find((o) => o.id === voidedOrderId);
            if (affectedOrder) {
              const nextOrderTotal = affectedOrder.orderItems
                .filter((oi) => oi.itemStatus !== OrderItemStatus.REJECTED)
                .reduce((sum, oi) => sum + Number(oi.unitPrice) * oi.quantity, 0);
              await this.prisma.order.update({
                where: { id: affectedOrder.id },
                data: { totalAmount: nextOrderTotal },
              });
            }

            const newSessionSubtotal = session.orders
              .flatMap((o) => o.orderItems)
              .filter((oi) => oi.itemStatus !== OrderItemStatus.REJECTED)
              .reduce((sum, oi) => sum + Number(oi.unitPrice) * oi.quantity, 0);

            for (const bill of session.bills || []) {
              const clampedDiscount = Math.min(newSessionSubtotal, Number(bill.discountAmount || 0));
              await this.prisma.bill.update({
                where: { id: bill.id },
                data: {
                  subtotalAmount: newSessionSubtotal,
                  discountAmount: clampedDiscount,
                  finalAmount: Math.max(0, newSessionSubtotal - clampedDiscount),
                },
              });
            }
          }
        } else if (isDiscountOverride) {
          const sessionSubtotal = session.orders
            .flatMap((o) => o.orderItems)
            .filter((oi) => oi.itemStatus !== OrderItemStatus.REJECTED)
            .reduce((sum, oi) => sum + Number(oi.unitPrice) * oi.quantity, 0);
          const rule = this.extractDiscountRuleFromApproval(updated, notes, sessionSubtotal);
          const overrideDiscount =
            rule.discountPercent !== null
              ? Math.round((sessionSubtotal * rule.discountPercent) / 100)
              : Math.min(sessionSubtotal, rule.fixedDiscountAmount || 0);

          if (overrideDiscount > 0) {
            for (const bill of session.bills || []) {
              const billSubtotal = Number(bill.subtotalAmount || sessionSubtotal);
              const billDiscount =
                rule.discountPercent !== null
                  ? Math.round((billSubtotal * rule.discountPercent) / 100)
                  : Math.min(billSubtotal, overrideDiscount);
              await this.prisma.bill.update({
                where: { id: bill.id },
                data: {
                  discountAmount: billDiscount,
                  finalAmount: Math.max(0, billSubtotal - billDiscount),
                },
              });
            }
          }
        }
      }
    }

    await this.writeAuditLog(actorId, `APPROVAL_${status}`, 'ApprovalRequest', id, { status: request.status }, { status, notes });
    return updated;
  }
}
