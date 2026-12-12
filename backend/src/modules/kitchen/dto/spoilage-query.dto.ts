import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class SpoilageQueryDto {
  @ApiPropertyOptional({ description: 'Filter by order item UUID' })
  @IsOptional()
  @IsUUID('4')
  orderItemId?: string;

  @ApiPropertyOptional({ description: 'Maximum rows to return', default: 100, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 100;
}
