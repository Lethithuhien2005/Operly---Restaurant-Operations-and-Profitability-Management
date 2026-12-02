import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { RevenueAnalyticsController } from './revenue-analytics.controller.js';
import { RevenueAnalyticsService } from './revenue-analytics.service.js';
import { DishProfitabilityController } from './dish-profitability.controller.js';
import { DishProfitabilityService } from './dish-profitability.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [RevenueAnalyticsController, DishProfitabilityController],
  providers: [RevenueAnalyticsService, DishProfitabilityService],
  exports: [RevenueAnalyticsService, DishProfitabilityService],
})
export class AnalyticsModule {}
