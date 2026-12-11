import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ServiceCallType } from '../../../generated/prisma/enums.js';

export class CreateServiceCallDto {
  @ApiProperty({ description: 'Database UUID of the dining table' })
  @IsUUID('4')
  tableId!: string;

  @ApiProperty({ enum: ServiceCallType })
  @IsEnum(ServiceCallType)
  type!: ServiceCallType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
