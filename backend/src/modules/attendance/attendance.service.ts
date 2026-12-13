import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AttendanceStatus,
  LeaveStatus,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AttendanceQueryDto } from './dto/attendance-query.dto.js';
import { ClockInDto } from './dto/clock-in.dto.js';
import { ClockOutDto } from './dto/clock-out.dto.js';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto.js';
import { LeaveRequestQueryDto } from './dto/leave-request-query.dto.js';
import { ReviewLeaveRequestDto } from './dto/review-leave-request.dto.js';

export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371e3; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  private async allocateAdHocShiftAssignment(userId: string) {
    const now = new Date();
    const assignedDate = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    for (let attempt = 1; attempt <= 20; attempt += 1) {
      const shiftName = attempt === 1 ? 'Ad-hoc Check-in' : `Ad-hoc Check-in #${attempt}`;
      let adHocShift = await this.prisma.shift.findFirst({
        where: { name: shiftName, startTime: '00:00', endTime: '23:59' },
      });
      if (!adHocShift) {
        adHocShift = await this.prisma.shift.create({
          data: { name: shiftName, startTime: '00:00', endTime: '23:59' },
        });
      }
      const candidate = await this.prisma.shiftAssignment.upsert({
        where: { userId_shiftId_assignedDate: { userId, shiftId: adHocShift.id, assignedDate } },
        update: {},
        create: { userId, shiftId: adHocShift.id, assignedDate },
        include: { shift: true, attendances: true },
      });
      if (candidate.attendances.length === 0) {
        return candidate;
      }
    }
    throw new ConflictException('Maximum daily ad-hoc shifts reached');
  }

  /**
   * Clock-in for an assigned shift with Geofence GPS verification and Wi-Fi BSSID fallback
   */
  async clockIn(userId: string, dto: ClockInDto) {
    const existingOpen = typeof this.prisma.attendance.findFirst === 'function'
      ? await this.prisma.attendance.findFirst({
          where: { userId, checkOutTime: null },
        })
      : null;
    if (existingOpen) {
      throw new ConflictException(
        'Attendance has already been clocked in for this shift assignment',
      );
    }

    let assignment = dto.shiftAssignmentId
      ? await this.prisma.shiftAssignment.findUnique({
          where: { id: dto.shiftAssignmentId },
          include: { shift: true, attendances: true },
        })
      : null;

    if (!assignment && !dto.shiftAssignmentId) {
      assignment = await this.allocateAdHocShiftAssignment(userId);
    }

    if (!assignment) {
      throw new NotFoundException(`Shift assignment "${dto.shiftAssignmentId}" not found`);
    }

    if (assignment.userId !== userId) {
      throw new BadRequestException('Cannot record attendance for another staff member');
    }

    if (assignment.attendances.length > 0) {
      const hasOpenOnAssignment = assignment.attendances.some((att) => !att.checkOutTime);
      if (hasOpenOnAssignment) {
        throw new ConflictException(
          'Attendance has already been clocked in for this shift assignment',
        );
      }
      assignment = await this.allocateAdHocShiftAssignment(userId);
    }

    // Geofence / location verification using ConfigService for single-restaurant architecture
    const restLatStr = this.configService.get<string>('RESTAURANT_LATITUDE');
    const restLonStr = this.configService.get<string>('RESTAURANT_LONGITUDE');
    const restRadiusStr = this.configService.get<string>('RESTAURANT_GEOFENCE_RADIUS');
    const configuredWifiBssid = this.configService.get<string>('RESTAURANT_WIFI_BSSID');

    const restLat = restLatStr !== undefined && restLatStr !== null ? parseFloat(restLatStr) : NaN;
    const restLon = restLonStr !== undefined && restLonStr !== null ? parseFloat(restLonStr) : NaN;
    const maxRadius = restRadiusStr !== undefined && restRadiusStr !== null ? parseFloat(restRadiusStr) : 50.0;
    const restaurantCoordinatesValid = Number.isFinite(restLat)
      && Number.isFinite(restLon)
      && restLat >= -90 && restLat <= 90
      && restLon >= -180 && restLon <= 180;
    const radiusValid = Number.isFinite(maxRadius) && maxRadius > 0;
    const posTerminalOverride = dto.posTerminalOverride === true || dto.locationSource === 'POS_TERMINAL';

    if ((!restaurantCoordinatesValid || !radiusValid) && !posTerminalOverride) {
      throw new BadRequestException('Restaurant geofence coordinates are not configured or invalid on the server');
    }

    let locationVerified = posTerminalOverride;
    let recordedLatitude: number | null = posTerminalOverride && restaurantCoordinatesValid ? restLat : null;
    let recordedLongitude: number | null = posTerminalOverride && restaurantCoordinatesValid ? restLon : null;

    if (!posTerminalOverride && dto.latitude !== undefined && dto.longitude !== undefined) {
      if (
        dto.latitude < -90 ||
        dto.latitude > 90 ||
        dto.longitude < -180 ||
        dto.longitude > 180
      ) {
        throw new BadRequestException('Invalid GPS coordinates provided');
      }

      const distance = calculateHaversineDistanceMeters(dto.latitude, dto.longitude, restLat, restLon);
      if (distance <= maxRadius) {
        locationVerified = true;
        recordedLatitude = dto.latitude;
        recordedLongitude = dto.longitude;
      }
    }

    // Wi-Fi BSSID fallback
    if (
      !locationVerified &&
      configuredWifiBssid &&
      dto.wifiBssid &&
      configuredWifiBssid.trim().toLowerCase() === dto.wifiBssid.trim().toLowerCase()
    ) {
      locationVerified = true;
    }

    if (!locationVerified) {
      throw new BadRequestException(
        `Clock-in location is outside the restaurant geofence boundary (max ${maxRadius}m) and Wi-Fi BSSID did not match`,
      );
    }

    // Evaluate punctuality against scheduled shift start time
    const now = new Date();
    let status: AttendanceStatus = AttendanceStatus.ON_TIME;

    if (assignment.shift.startTime) {
      const [startHour, startMinute] = assignment.shift.startTime
        .split(':')
        .map(Number);
      const scheduledStart = new Date(assignment.assignedDate);
      scheduledStart.setHours(startHour, startMinute, 0, 0);

      // Grace period of 5 minutes allowed
      const gracePeriodMs = 5 * 60 * 1000;
      if (now.getTime() > scheduledStart.getTime() + gracePeriodMs) {
        status = AttendanceStatus.LATE;
      }
    }

    return this.prisma.attendance.create({
      data: {
        userId,
        shiftAssignmentId: assignment.id,
        checkInTime: now,
        gpsLatitude: recordedLatitude,
        gpsLongitude: recordedLongitude,
        status,
      },
      include: {
        shiftAssignment: {
          include: { shift: true },
        },
      },
    });
  }

  /**
   * Clock-out from an active attendance punch
   */
  async clockOut(userId: string, dto: ClockOutDto) {
    const attendance = await this.prisma.attendance.findUnique({
      where: { id: dto.attendanceId },
      include: {
        shiftAssignment: {
          include: { shift: true },
        },
      },
    });

    if (!attendance) {
      throw new NotFoundException(`Attendance record "${dto.attendanceId}" was not found`);
    }

    if (attendance.userId !== userId) {
      throw new BadRequestException('Cannot clock out attendance for another staff member');
    }

    if (attendance.checkOutTime !== null) {
      throw new BadRequestException('Attendance has already been clocked out');
    }

    const checkOutNow = new Date();
    const updatedRecord = await this.prisma.attendance.update({
      where: { id: attendance.id },
      data: {
        checkOutTime: checkOutNow,
      },
      include: {
        shiftAssignment: {
          include: { shift: true },
        },
      },
    });

    if (typeof this.prisma.attendance.updateMany === 'function') {
      await this.prisma.attendance.updateMany({
        where: {
          userId,
          checkOutTime: null,
        },
        data: {
          checkOutTime: checkOutNow,
        },
      });
    }

    return updatedRecord;
  }

  /**
   * Query attendance records (Manager & Admin)
   */
  async findAllAttendance(query: AttendanceQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query.userId) {
      where.userId = query.userId;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.date) {
      where.shiftAssignment = {
        assignedDate: new Date(query.date),
      };
    }

    const [data, total] = await Promise.all([
      this.prisma.attendance.findMany({
        where,
        skip,
        take: limit,
        orderBy: { checkInTime: 'desc' },
        include: {
          user: {
            select: { id: true, fullName: true, phone: true },
          },
          shiftAssignment: {
            include: { shift: true },
          },
        },
      }),
      this.prisma.attendance.count({ where }),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Query current user's attendance records
   */
  async getMyAttendance(userId: string, query: AttendanceQueryDto) {
    const q: AttendanceQueryDto = {
      userId,
      status: query.status,
      date: query.date,
      page: query.page,
      limit: query.limit,
    };
    return this.findAllAttendance(q);
  }

  /**
   * Return current active shift attendance status & today's scheduled assignment for logged-in user
   */
  async getMyStatus(userId: string) {
    const now = new Date();
    const startOfDayUtc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const endOfDayUtc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 1));

    const [activeAttendance, todayAssignments, todayAttendances] = await Promise.all([
      this.prisma.attendance.findFirst({
        where: { userId, checkOutTime: null },
        orderBy: { checkInTime: 'desc' },
        include: {
          shiftAssignment: { include: { shift: true } },
        },
      }),
      this.prisma.shiftAssignment.findMany({
        where: {
          userId,
          assignedDate: { gte: startOfDayUtc, lt: endOfDayUtc },
        },
        include: { shift: true, attendances: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.attendance.findMany({
        where: {
          userId,
          checkInTime: { gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()) },
        },
        orderBy: { checkInTime: 'desc' },
        include: { shiftAssignment: { include: { shift: true } } },
      }),
    ]);

    const nextScheduledAssignment =
      todayAssignments.find((a) => !a.attendances || a.attendances.length === 0) ||
      todayAssignments[0] ||
      null;

    return {
      status: activeAttendance ? 'CLOCKED_IN' : 'NOT_CLOCKED_IN',
      isClockedIn: Boolean(activeAttendance),
      activeAttendance: activeAttendance || null,
      currentAssignment: activeAttendance?.shiftAssignment || nextScheduledAssignment,
      todayAttendances,
    };
  }

  /**
   * Submit a new Leave Request
   * Validates startDate <= endDate and prevents overlapping requests
   */
  async createLeaveRequest(userId: string, dto: CreateLeaveRequestDto) {
    const start = new Date(dto.startDate);
    const end = new Date(dto.endDate);

    if (start > end) {
      throw new BadRequestException('Leave startDate cannot be after endDate');
    }

    const requestType = dto.requestType || 'LEAVE';
    if (requestType === 'SHIFT_SWAP') {
      if (!dto.requestedShiftAssignmentId) throw new BadRequestException('A target shift assignment is required for a shift swap');
      const targetAssignment = await this.prisma.shiftAssignment.findUnique({ where: { id: dto.requestedShiftAssignmentId } });
      if (!targetAssignment || targetAssignment.userId === userId) throw new BadRequestException('Choose a valid shift assigned to another staff member');
      if (targetAssignment.assignedDate < start || targetAssignment.assignedDate > end) throw new BadRequestException('The target shift must fall within the requested date range');
    }

    // Check for overlapping PENDING or APPROVED leave requests
    const overlapping = await this.prisma.leaveRequest.findFirst({
      where: {
        userId,
        status: { in: [LeaveStatus.PENDING, LeaveStatus.APPROVED] },
        startDate: { lte: end },
        endDate: { gte: start },
      },
    });

    if (overlapping) {
      throw new BadRequestException(
        `An active or pending leave request already overlaps with ${dto.startDate} to ${dto.endDate}`,
      );
    }

    return this.prisma.leaveRequest.create({
      data: {
        userId,
        startDate: start,
        endDate: end,
        reason: dto.reason.trim(),
        requestType,
        fromShiftLabel: requestType === 'SHIFT_SWAP' ? dto.fromShiftLabel?.trim() || null : null,
        requestedShiftAssignmentId: requestType === 'SHIFT_SWAP' ? dto.requestedShiftAssignmentId : null,
        status: LeaveStatus.PENDING,
      },
      include: {
        user: {
          select: { id: true, fullName: true, phone: true },
        },
        requestedShiftAssignment: { include: { shift: true, user: { select: { id: true, fullName: true } } } },
      },
    });
  }

  /**
   * List leave requests (MANAGER and ADMIN)
   */
  async findAllLeaveRequests(query: LeaveRequestQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query.userId) {
      where.userId = query.userId;
    }
    if (query.status) {
      where.status = query.status;
    }

    const [data, total] = await Promise.all([
      this.prisma.leaveRequest.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, fullName: true, phone: true },
          },
          reviewedBy: {
            select: { id: true, fullName: true },
          },
          requestedShiftAssignment: { include: { shift: true, user: { select: { id: true, fullName: true } } } },
        },
      }),
      this.prisma.leaveRequest.count({ where }),
    ]);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * List current user's leave requests
   */
  async getMyLeaveRequests(userId: string, query: LeaveRequestQueryDto) {
    const q: LeaveRequestQueryDto = {
      userId,
      status: query.status,
      page: query.page,
      limit: query.limit,
    };
    return this.findAllLeaveRequests(q);
  }

  /**
   * Review leave request (MANAGER and ADMIN only)
   * Enforces status transition PENDING -> APPROVED | REJECTED
   */
  async reviewLeaveRequest(
    id: string,
    reviewerId: string,
    dto: ReviewLeaveRequestDto,
  ) {
    const leave = await this.prisma.leaveRequest.findUnique({
      where: { id },
    });

    if (!leave) {
      throw new NotFoundException(`Leave request "${id}" was not found`);
    }

    if (leave.status !== LeaveStatus.PENDING) {
      throw new BadRequestException(
        `Cannot review a leave request that is already ${leave.status}`,
      );
    }

    return this.prisma.leaveRequest.update({
      where: { id },
      data: {
        status: dto.status,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        reviewNote: dto.reviewNote?.trim() || null,
      },
      include: {
        user: {
          select: { id: true, fullName: true, phone: true },
        },
        reviewedBy: {
          select: { id: true, fullName: true },
        },
        requestedShiftAssignment: { include: { shift: true, user: { select: { id: true, fullName: true } } } },
      },
    });
  }

  /**
   * Cancel employee's own PENDING leave request
   */
  async cancelLeaveRequest(id: string, userId: string) {
    const leave = await this.prisma.leaveRequest.findUnique({
      where: { id },
    });

    if (!leave) {
      throw new NotFoundException(`Leave request "${id}" was not found`);
    }

    if (leave.userId !== userId) {
      throw new BadRequestException('Cannot cancel another employee’s leave request');
    }

    if (leave.status !== LeaveStatus.PENDING) {
      throw new BadRequestException(
        `Cannot cancel a leave request with status "${leave.status}". Only PENDING requests may be cancelled`,
      );
    }

    return this.prisma.leaveRequest.update({
      where: { id },
      data: {
        status: LeaveStatus.CANCELLED,
      },
    });
  }
}
