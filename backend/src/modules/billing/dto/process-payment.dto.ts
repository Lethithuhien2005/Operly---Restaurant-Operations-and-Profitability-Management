import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { PaymentMethod } from '../../../generated/prisma/enums.js';

export class ProcessPaymentDto {
  @ApiProperty({
    description: 'Payment method',
    enum: PaymentMethod,
    example: PaymentMethod.CASH,
  })
  @IsEnum(PaymentMethod)
  @IsNotEmpty()
  paymentMethod!: PaymentMethod;

  @ApiProperty({
    description: 'Amount paid by customer',
    example: 250000,
    minimum: 0,
  })
  @IsNumber()
  @Min(0)
  @IsNotEmpty()
  amountPaid!: number;

  @ApiPropertyOptional({
    description: 'Transaction / reference code for electronic payments (Bank transfer, VNPay, MoMo)',
    example: 'VNP12345678',
  })
  @IsOptional()
  @IsString()
  transactionCode?: string;
}
