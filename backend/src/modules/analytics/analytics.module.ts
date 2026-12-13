import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';

import { AnalyticsController } from './analytics.controller.js';
import { AnalyticsService } from './analytics.service.js';

import { RevenueAnalyticsController } from './revenue-analytics.controller.js';
import { RevenueAnalyticsService } from './revenue-analytics.service.js';

import { DishProfitabilityController } from './dish-profitability.controller.js';
import { DishProfitabilityService } from './dish-profitability.service.js';
import { FeatureExtractorService } from './ml/feature-extractor.service.js';
import { ForecastTrainerService } from './ml/forecast-trainer.service.js';
import { AnomalyDetectorService } from './ml/anomaly-detector.service.js';
import { RecommendationEngineService } from './ml/recommendation-engine.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [
    AnalyticsController,
    RevenueAnalyticsController,
    DishProfitabilityController,
  ],
  providers: [
    AnalyticsService,
    RevenueAnalyticsService,
    DishProfitabilityService,
    FeatureExtractorService,
    ForecastTrainerService,
    AnomalyDetectorService,
    RecommendationEngineService,
  ],
  exports: [
    AnalyticsService,
    FeatureExtractorService,
    ForecastTrainerService,
    AnomalyDetectorService,
    RecommendationEngineService,
  ],
})
export class AnalyticsModule {}
