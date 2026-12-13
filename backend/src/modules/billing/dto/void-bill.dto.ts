import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class VoidBillDto {
  @ApiProperty({ example: 'Duplicate bill created in error' })
  @IsString() @IsNotEmpty() @MaxLength(500)
  reason!: string;
}
