import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsOptional, IsUUID } from 'class-validator';

export class MergeTablesDto {
  @ApiPropertyOptional({ description: 'Legacy single source table UUID' })
  @IsOptional()
  @IsUUID()
  sourceTableId?: string;

  @ApiPropertyOptional({ description: 'Legacy single target/primary table UUID' })
  @IsOptional()
  @IsUUID()
  targetTableId?: string;

  @ApiPropertyOptional({ description: 'Primary table UUID representing the merged group bill' })
  @IsOptional()
  @IsUUID()
  primaryTableId?: string;

  @ApiPropertyOptional({ description: 'All member table UUIDs included in the merge group (2 or more)' })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @IsUUID('all', { each: true })
  memberTableIds?: string[];
}
