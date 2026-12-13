import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsUUID } from 'class-validator';

export class ClockOutDto {
  @ApiProperty({ description: 'Active attendance record ID', example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11' })
  @IsUUID()
  @IsNotEmpty()
  attendanceId!: string;

  @ApiPropertyOptional({ description: 'Indicates that clock-out was performed at a trusted POS terminal' })
  @IsOptional()
  @IsBoolean()
  posTerminalOverride?: boolean;

  @ApiPropertyOptional({ enum: ['POS_TERMINAL'] })
  @IsOptional()
  @IsIn(['POS_TERMINAL'])
  locationSource?: 'POS_TERMINAL';
}
