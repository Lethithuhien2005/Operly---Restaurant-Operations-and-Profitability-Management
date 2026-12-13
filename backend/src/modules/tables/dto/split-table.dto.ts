import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsInt, IsNotEmpty, IsUUID, Min, ValidateNested } from 'class-validator';

class SplitTableItemDto {
  @ApiProperty() @IsUUID() @IsNotEmpty() orderItemId!: string;
  @ApiProperty({ minimum: 1 }) @Type(() => Number) @IsInt() @Min(1) quantity!: number;
}

export class SplitTableDto {
  @ApiProperty() @IsUUID() @IsNotEmpty() sourceTableId!: string;
  @ApiProperty() @IsUUID() @IsNotEmpty() targetTableId!: string;
  @ApiProperty({ type: [SplitTableItemDto] }) @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => SplitTableItemDto) items!: SplitTableItemDto[];
}
