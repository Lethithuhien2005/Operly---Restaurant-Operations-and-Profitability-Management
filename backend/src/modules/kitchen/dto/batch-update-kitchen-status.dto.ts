import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsUUID } from 'class-validator';
import { OrderItemStatus } from '../../../generated/prisma/enums.js';

export class BatchUpdateKitchenStatusDto {
  @ApiProperty({ type: [String], description: 'Order item UUIDs to transition atomically' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  itemIds!: string[];

  @ApiProperty({ enum: [OrderItemStatus.COOKING, OrderItemStatus.READY] })
  @IsIn([OrderItemStatus.COOKING, OrderItemStatus.READY])
  itemStatus!: OrderItemStatus;
}
