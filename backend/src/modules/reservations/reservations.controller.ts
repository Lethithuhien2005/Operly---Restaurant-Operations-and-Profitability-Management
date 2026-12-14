import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../auth/guards/roles.guard.js';
import { RoleName } from '../../generated/prisma/enums.js';
import { CurrentUser } from '../../auth/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/jwt-payload.interface.js';
import { CancelReservationDto } from './dto/cancel-reservation.dto.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { ReservationQueryDto } from './dto/reservation-query.dto.js';
import { UpdateReservationStatusDto } from './dto/update-reservation-status.dto.js';
import { UpdateReservationDto } from './dto/update-reservation.dto.js';
import { ReservationsService } from './reservations.service.js';

@ApiTags('Dining Sessions & Orders')
@Controller('api/v1/reservations')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.CUSTOMER, RoleName.WAITER, RoleName.MANAGER, RoleName.ADMIN)
  @ApiBearerAuth('JWT-auth')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Book a table reservation with 90-minute conflict buffer and branch verification',
  })
  @ApiResponse({ status: 201, description: 'Reservation registered successfully' })
  @ApiResponse({ status: 400, description: 'Validation failed or table capacity insufficient' })
  @ApiResponse({ status: 404, description: 'Customer, branch, or table not found' })
  @ApiResponse({ status: 409, description: 'Table conflict within 90-minute buffer window' })
  create(@Body() dto: CreateReservationDto, @CurrentUser() user: AuthenticatedUser) {
    if (user.roleName === RoleName.CUSTOMER) {
      dto.customerId = user.id;
      dto.guestName = user.fullName;
      dto.guestPhone = user.phone;
    }
    return this.reservationsService.create(dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.CUSTOMER, RoleName.WAITER, RoleName.MANAGER, RoleName.ADMIN)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Query reservations with optional tableId, customerId, status, and date filters',
  })
  @ApiResponse({ status: 200, description: 'List of matching reservations' })
  findAll(@Query() query: ReservationQueryDto, @CurrentUser() user: AuthenticatedUser) {
    if (user.roleName === RoleName.CUSTOMER) query.customerId = user.id;
    return this.reservationsService.findAll(query);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.CUSTOMER, RoleName.WAITER, RoleName.MANAGER, RoleName.ADMIN)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get full reservation details by UUID' })
  @ApiParam({ name: 'id', description: 'Reservation UUID', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Reservation details' })
  @ApiResponse({ status: 404, description: 'Reservation not found' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    const reservation = await this.reservationsService.findOne(id);
    if (user.roleName === RoleName.CUSTOMER && reservation.customerId !== user.id) {
      throw new NotFoundException('Reservation not found');
    }
    return reservation;
  }

  @Post(':id/deposit/confirm')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.CUSTOMER)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Confirm that the reservation deposit transfer was made and send email confirmation' })
  confirmDeposit(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body?: { email?: string },
  ) {
    return this.reservationsService.confirmDeposit(id, user.id, body?.email);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN, RoleName.MANAGER, RoleName.CUSTOMER)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Update reservation details / table reassignment' })
  @ApiParam({ name: 'id', description: 'Reservation UUID', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Reservation updated' })
  @ApiResponse({ status: 400, description: 'Cannot update completed or cancelled reservation' })
  @ApiResponse({ status: 404, description: 'Reservation or table not found' })
  @ApiResponse({ status: 409, description: 'Table conflict with updated time/table' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReservationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (user.roleName === RoleName.CUSTOMER) {
      const reservation = await this.reservationsService.findOne(id);
      if (reservation.customerId !== user.id) throw new NotFoundException('Reservation not found');
    }
    return this.reservationsService.update(id, dto);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.ADMIN, RoleName.MANAGER, RoleName.WAITER)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Transition reservation status (CONFIRMED, COMPLETED, CANCELLED)' })
  @ApiParam({ name: 'id', description: 'Reservation UUID', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Status transitioned successfully' })
  @ApiResponse({ status: 400, description: 'Invalid status transition' })
  @ApiResponse({ status: 404, description: 'Reservation not found' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReservationStatusDto,
  ) {
    return this.reservationsService.updateStatus(id, dto.status);
  }

  @Patch(':id/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.CUSTOMER, RoleName.WAITER, RoleName.MANAGER, RoleName.ADMIN)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Cancel reservation with automatic refund and table release' })
  @ApiParam({ name: 'id', description: 'Reservation UUID', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Reservation cancelled successfully' })
  @ApiResponse({ status: 400, description: 'Cannot cancel completed reservation' })
  @ApiResponse({ status: 404, description: 'Reservation not found' })
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelReservationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (user.roleName === RoleName.CUSTOMER) {
      const reservation = await this.reservationsService.findOne(id);
      if (reservation.customerId !== user.id) throw new NotFoundException('Reservation not found');
    }
    return this.reservationsService.cancel(id, dto.reason);
  }
}
