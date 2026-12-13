import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

export class MergeTablesDto {
  @ApiProperty() @IsUUID() @IsNotEmpty() sourceTableId!: string;
  @ApiProperty() @IsUUID() @IsNotEmpty() targetTableId!: string;
}
