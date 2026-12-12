import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { ServiceCallStatus } from '../../../generated/prisma/enums.js';

export class ServiceCallQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  tableId?: string;

  @ApiPropertyOptional({ enum: ServiceCallStatus })
  @IsOptional()
  @IsEnum(ServiceCallStatus)
  status?: ServiceCallStatus;
}
