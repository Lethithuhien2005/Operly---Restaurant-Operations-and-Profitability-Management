import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateLeaveRequestDto {
  @ApiProperty({ enum: ['LEAVE', 'SHIFT_SWAP'], required: false, default: 'LEAVE' })
  @IsOptional() @IsIn(['LEAVE', 'SHIFT_SWAP'])
  requestType?: 'LEAVE' | 'SHIFT_SWAP';

  @ApiProperty({ required: false, description: 'Target shift assignment for a shift swap' })
  @IsOptional() @IsUUID()
  requestedShiftAssignmentId?: string;

  @ApiProperty({ required: false, description: 'Current shift label for a shift swap' })
  @IsOptional() @IsString()
  fromShiftLabel?: string;

  @ApiProperty({ description: 'Leave start date (YYYY-MM-DD)', example: '2026-11-25' })
  @IsDateString()
  @IsNotEmpty()
  startDate!: string;

  @ApiProperty({ description: 'Leave end date (YYYY-MM-DD)', example: '2026-11-26' })
  @IsDateString()
  @IsNotEmpty()
  endDate!: string;

  @ApiProperty({ description: 'Detailed reason for leave request', example: 'Family personal matter' })
  @IsString()
  @IsNotEmpty()
  reason!: string;
}
