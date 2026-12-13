import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not configured');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  // 1. Delete empty orders (0 orderItems AND totalAmount == 0)
  const emptyOrders = await prisma.order.findMany({
    where: {
      totalAmount: 0,
      orderItems: { none: {} },
    },
    select: { id: true, orderCode: true, sessionId: true },
  });

  console.log(`Found ${emptyOrders.length} empty orders (0 items, 0 totalAmount).`);
  if (emptyOrders.length > 0) {
    const emptyIds = emptyOrders.map((o) => o.id);
    const deleted = await prisma.order.deleteMany({
      where: { id: { in: emptyIds } },
    });
    console.log(`Deleted ${deleted.count} empty orders.`);
  }

  // 2. Verify all remaining orders have valid session -> table linkage
  const remainingOrders = await prisma.order.findMany({
    include: {
      orderItems: { select: { id: true } },
      session: { include: { table: true } },
    },
  });

  const tables = await prisma.table.findMany({ orderBy: { tableNumber: 'asc' } });
  const defaultTable = tables.find((t) => t.tableNumber === 'T05') || tables[0];

  let missingTableCount = 0;
  for (const order of remainingOrders) {
    if (!order.session?.table && defaultTable) {
      missingTableCount += 1;
      await prisma.diningSession.update({
        where: { id: order.sessionId },
        data: { tableId: defaultTable.id },
      });
    }
  }

  console.log(
    `Remaining valid orders: ${remainingOrders.length}. Reassigned missing table sessions: ${missingTableCount}.`,
  );
}

main()
  .catch((err) => {
    console.error('Cleanup error:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
