import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateOrderItemPriorityDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  isPriority!: boolean;
}
