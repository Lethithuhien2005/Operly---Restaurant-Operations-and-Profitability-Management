import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../auth/decorators/current-user.decorator.js';
import { Roles } from '../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import type { AuthenticatedUser } from '../../common/interfaces/jwt-payload.interface.js';
import { RoleName } from '../../generated/prisma/enums.js';
import { CreateServiceCallDto } from './dto/create-service-call.dto.js';
import { ServiceCallQueryDto } from './dto/service-call-query.dto.js';
import { ServiceCallsService } from './service-calls.service.js';

@ApiTags('Service Calls')
@ApiBearerAuth('JWT-auth')
@Controller('api/v1/service-calls')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ServiceCallsController {
  constructor(private readonly service: ServiceCallsService) {}

  @Post()
  @Roles(RoleName.CUSTOMER)
  create(@Body() dto: CreateServiceCallDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.create(user.id, dto);
  }

  @Get()
  @Roles(RoleName.CUSTOMER, RoleName.WAITER, RoleName.CASHIER, RoleName.MANAGER, RoleName.ADMIN)
  findAll(@Query() query: ServiceCallQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.findAll(query, user.roleName === RoleName.CUSTOMER ? user.id : undefined);
  }

  @Patch(':id/resolve')
  @Roles(RoleName.WAITER, RoleName.CASHIER, RoleName.MANAGER, RoleName.ADMIN)
  resolve(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.resolve(id);
  }
}
