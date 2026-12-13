import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import {
  BillStatus,
  OrderItemStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  SessionStatus,
} from '../generated/prisma/enums.js';
import { FeatureExtractorService } from '../modules/analytics/ml/feature-extractor.service.js';
import { ForecastTrainerService } from '../modules/analytics/ml/forecast-trainer.service.js';
import { AnomalyDetectorService } from '../modules/analytics/ml/anomaly-detector.service.js';
import { RecommendationEngineService } from '../modules/analytics/ml/recommendation-engine.service.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not configured');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function seedRecentHistoricalTransactions() {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 45);

  const existingRecentCount = await prisma.order.count({
    where: { createdAt: { gte: cutoff }, status: { not: OrderStatus.CANCELLED } },
  });

  if (existingRecentCount >= 40) {
    console.log(`Recent 45-day orders already sufficient (${existingRecentCount} orders). Skipping historical generation.`);
    return;
  }

  const [tables, menuItems, staffUsers] = await Promise.all([
    prisma.table.findMany({ orderBy: { tableNumber: 'asc' } }),
    prisma.menuItem.findMany({ where: { isAvailable: true }, orderBy: { name: 'asc' } }),
    prisma.user.findMany({
      include: { role: true },
      where: { isActive: true },
    }),
  ]);

  if (tables.length === 0 || menuItems.length === 0) {
    console.log('No tables or menu items found; cannot seed historical analytics.');
    return;
  }

  const cashier =
    staffUsers.find((u) => u.role?.name === 'CASHIER') ||
    staffUsers.find((u) => u.role?.name === 'MANAGER') ||
    staffUsers[0];
  const waiter = staffUsers.find((u) => u.role?.name === 'WAITER') || cashier;

  const methods = [
    PaymentMethod.CASH,
    PaymentMethod.VNPAY,
    PaymentMethod.BANK_TRANSFER,
    PaymentMethod.MOMO,
  ];

  let createdCount = 0;
  const now = new Date();

  for (let dayOffset = 45; dayOffset >= 1; dayOffset -= 1) {
    const day = new Date(now);
    day.setDate(now.getDate() - dayOffset);
    const dayKey = day.toISOString().slice(0, 10);
    const isWeekend = day.getDay() === 0 || day.getDay() === 6;
    const ordersForDay = isWeekend ? 3 : 2;

    for (let seq = 1; seq <= ordersForDay; seq += 1) {
      const sessionCode = `ML-SESS-${dayKey}-${seq}`;
      const existingSession = await prisma.diningSession.findUnique({ where: { sessionCode } });
      if (existingSession) continue;

      const table = tables[(dayOffset + seq) % tables.length];
      const d1 = menuItems[(dayOffset + seq) % menuItems.length];
      const d2 = menuItems[(dayOffset * 2 + seq + 1) % menuItems.length];
      const qty1 = 1 + ((dayOffset + seq) % 3);
      const qty2 = 1 + (seq % 2);
      const total = Number(d1.price) * qty1 + Number(d2.price) * qty2;
      const startTime = new Date(day);
      startTime.setHours(11 + seq * 3, 15, 0, 0);
      const endTime = new Date(startTime.getTime() + 55 * 60000);

      await prisma.$transaction(async (tx) => {
        const session = await tx.diningSession.create({
          data: {
            sessionCode,
            tableId: table.id,
            openedById: waiter?.id || null,
            closedById: cashier?.id || null,
            customerCount: 2 + (seq % 4),
            status: SessionStatus.CLOSED,
            startTime,
            endTime,
          },
        });

        await tx.order.create({
          data: {
            orderCode: `ML-ORD-${dayKey}-${seq}`,
            sessionId: session.id,
            waiterId: waiter?.id || null,
            status: OrderStatus.COMPLETED,
            totalAmount: total,
            createdAt: startTime,
            updatedAt: endTime,
            orderItems: {
              create: [
                {
                  menuItemId: d1.id,
                  quantity: qty1,
                  unitPrice: d1.price,
                  costPrice: d1.costPrice ?? Number(d1.price) * 0.35,
                  itemStatus: OrderItemStatus.SERVED,
                  createdAt: startTime,
                },
                {
                  menuItemId: d2.id,
                  quantity: qty2,
                  unitPrice: d2.price,
                  costPrice: d2.costPrice ?? Number(d2.price) * 0.35,
                  itemStatus: OrderItemStatus.SERVED,
                  createdAt: startTime,
                },
              ],
            },
          },
        });

        if (cashier) {
          const bill = await tx.bill.create({
            data: {
              billCode: `ML-BILL-${dayKey}-${seq}`,
              sessionId: session.id,
              cashierId: cashier.id,
              subtotalAmount: total,
              discountAmount: 0,
              loyaltyDiscountAmount: 0,
              finalAmount: total,
              status: BillStatus.PAID,
              createdAt: endTime,
              updatedAt: endTime,
            },
          });

          await tx.payment.create({
            data: {
              billId: bill.id,
              cashierId: cashier.id,
              paymentMethod: methods[(dayOffset + seq) % methods.length],
              amountPaid: total,
              changeAmount: 0,
              transactionCode: `ML-TXN-${dayKey}-${seq}`,
              status: PaymentStatus.SUCCESS,
              createdAt: endTime,
            },
          });
        }
      });

      createdCount += 1;
    }
  }

  console.log(`Seeded ${createdCount} historical 45-day analytics session(s)/order(s).`);
}

async function deduplicateExistingRecommendations() {
  const allRecs = await prisma.aiRecommendation.findMany({ orderBy: { createdAt: 'desc' } });
  const seen = new Set<string>();
  const duplicateIds: string[] = [];

  for (const r of allRecs) {
    const key = `${r.relatedEntityId || ''}:${r.title.toLowerCase()}`;
    if (seen.has(key)) {
      duplicateIds.push(r.id);
    } else {
      seen.add(key);
    }
  }

  if (duplicateIds.length > 0) {
    await prisma.aiRecommendation.deleteMany({ where: { id: { in: duplicateIds } } });
    console.log(`Cleaned ${duplicateIds.length} duplicate AI recommendation row(s).`);
  }
}

async function main() {
  await seedRecentHistoricalTransactions();
  await deduplicateExistingRecommendations();

  const prismaAdapter = prisma as any;
  const featureExtractor = new FeatureExtractorService(prismaAdapter);
  const forecastTrainer = new ForecastTrainerService(prismaAdapter, featureExtractor);
  const anomalyDetector = new AnomalyDetectorService(prismaAdapter, featureExtractor);
  const recommendationEngine = new RecommendationEngineService(prismaAdapter, featureExtractor);

  const forecastRes = await forecastTrainer.persistTrainedForecasts();
  const anomalyRes = await anomalyDetector.scanAndPersistAnomalies();
  const recRes = await recommendationEngine.getRecommendations();

  console.log('ML Training Complete:', {
    forecastsPersisted: forecastRes.insertedOrUpdated,
    modelVersion: forecastRes.modelVersion,
    newAnomaliesDetected: anomalyRes.newAnomaliesDetected,
    recommendationsTotal: recRes.summary.total,
  });
}

main()
  .catch((err) => {
    console.error('seed-analytics failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
