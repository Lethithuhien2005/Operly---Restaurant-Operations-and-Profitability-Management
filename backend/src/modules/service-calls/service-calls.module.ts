import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { ServiceCallsController } from './service-calls.controller.js';
import { ServiceCallsService } from './service-calls.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [ServiceCallsController],
  providers: [ServiceCallsService],
  exports: [ServiceCallsService],
})
export class ServiceCallsModule {}
