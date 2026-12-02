import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Equals,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { isValidCalendarDate } from '../utils/date-range.util.js';

@ValidatorConstraint({ name: 'isChronologicalDateRange', async: false })
export class IsChronologicalDateRangeConstraint implements ValidatorConstraintInterface {
  validate(_value: unknown, args: ValidationArguments): boolean {
    const obj = args.object as { startDate?: string; endDate?: string };
    if (!obj.startDate || !obj.endDate) {
      return true; // Let required checks handle missing values
    }

    if (!isValidCalendarDate(obj.startDate) || !isValidCalendarDate(obj.endDate)) {
      return false;
    }

    return obj.startDate <= obj.endDate;
  }

  defaultMessage(args: ValidationArguments): string {
    const obj = args.object as { startDate?: string; endDate?: string };
    if (obj.startDate && !isValidCalendarDate(obj.startDate)) {
      return `startDate "${obj.startDate}" is not a valid calendar date`;
    }
    if (obj.endDate && !isValidCalendarDate(obj.endDate)) {
      return `endDate "${obj.endDate}" is not a valid calendar date`;
    }
    return `startDate (${obj.startDate}) cannot be after endDate (${obj.endDate})`;
  }
}

export function IsChronologicalDateRange(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      constraints: [],
      validator: IsChronologicalDateRangeConstraint,
    });
  };
}

export class DateRangeQueryDto {
  @ApiProperty({
    description: 'Inclusive start date in YYYY-MM-DD format (interpreted in Asia/Ho_Chi_Minh)',
    example: '2026-10-01',
  })
  @IsNotEmpty()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'startDate must be formatted as YYYY-MM-DD',
  })
  startDate!: string;

  @ApiProperty({
    description:
      'Inclusive end date in YYYY-MM-DD format from consumer perspective. Internally extends to 00:00:00 of following day.',
    example: '2026-10-31',
  })
  @IsNotEmpty()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'endDate must be formatted as YYYY-MM-DD',
  })
  @IsChronologicalDateRange()
  endDate!: string;

  @ApiPropertyOptional({
    description:
      'Reporting timezone identifier. Only "Asia/Ho_Chi_Minh" (UTC+7) is supported. Defaults to "Asia/Ho_Chi_Minh".',
    example: 'Asia/Ho_Chi_Minh',
    default: 'Asia/Ho_Chi_Minh',
    enum: ['Asia/Ho_Chi_Minh'],
  })
  @IsOptional()
  @IsString()
  @Equals('Asia/Ho_Chi_Minh', {
    message: 'Only timezone "Asia/Ho_Chi_Minh" is supported',
  })
  timezone?: string = 'Asia/Ho_Chi_Minh';
}
