import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';

export class ClockInDto {
  @ApiPropertyOptional({ description: 'Shift assignment ID. Omit to create an ad-hoc shift for today.', example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11' })
  @IsOptional()
  @IsUUID()
  shiftAssignmentId?: string;

  @ApiPropertyOptional({ description: 'Current device GPS latitude', example: 10.7769 })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ description: 'Current device GPS longitude', example: 106.7009 })
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ description: 'Connected restaurant Wi-Fi BSSID / MAC address', example: '00:14:22:01:23:45' })
  @IsOptional()
  @IsString()
  wifiBssid?: string;

  @ApiPropertyOptional({ description: 'Allow staff clock-in at a trusted POS terminal without browser GPS/Wi-Fi verification' })
  @IsOptional()
  @IsBoolean()
  posTerminalOverride?: boolean;

  @ApiPropertyOptional({ enum: ['POS_TERMINAL'], description: 'Explicit attendance source for an in-restaurant POS terminal' })
  @IsOptional()
  @IsIn(['POS_TERMINAL'])
  locationSource?: 'POS_TERMINAL';
}
