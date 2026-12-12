import { Injectable, NotFoundException } from '@nestjs/common';
import { ServiceCallStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateServiceCallDto } from './dto/create-service-call.dto.js';
import { ServiceCallQueryDto } from './dto/service-call-query.dto.js';

@Injectable()
export class ServiceCallsService {
  constructor(private readonly prisma: PrismaService) {}

  create(customerId: string, dto: CreateServiceCallDto) {
    return this.prisma.serviceCall.create({
      data: { customerId, tableId: dto.tableId, type: dto.type, note: dto.note },
      include: {
        table: { select: { id: true, tableNumber: true } },
        customer: { select: { id: true, fullName: true } },
      },
    });
  }

  findAll(query: ServiceCallQueryDto, customerId?: string) {
    return this.prisma.serviceCall.findMany({
      where: {
        ...(query.tableId ? { tableId: query.tableId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(customerId ? { customerId } : {}),
      },
      include: {
        table: { select: { id: true, tableNumber: true } },
        customer: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async resolve(id: string) {
    const existing = await this.prisma.serviceCall.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Service call not found');
    return this.prisma.serviceCall.update({
      where: { id },
      data: { status: ServiceCallStatus.RESOLVED, resolvedAt: new Date() },
    });
  }
}
