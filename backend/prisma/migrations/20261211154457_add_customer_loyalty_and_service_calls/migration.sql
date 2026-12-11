/*
  Warnings:

  - You are about to drop the column `branch_id` on the `reservations` table. All the data in the column will be lost.
  - You are about to drop the column `branch_id` on the `tables` table. All the data in the column will be lost.
  - You are about to drop the `branches` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `restaurants` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "LoyaltyTier" AS ENUM ('SILVER', 'GOLD', 'PLATINUM', 'DIAMOND');

-- CreateEnum
CREATE TYPE "ServiceCallType" AS ENUM ('CALL_WAITER', 'REQUEST_BILL');

-- CreateEnum
CREATE TYPE "ServiceCallStatus" AS ENUM ('PENDING', 'RESOLVED');

-- DropForeignKey
ALTER TABLE "branches" DROP CONSTRAINT "branches_restaurant_id_fkey";

-- DropForeignKey
ALTER TABLE "reservations" DROP CONSTRAINT "reservations_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "tables" DROP CONSTRAINT "tables_branch_id_fkey";

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "customer_id" UUID;

-- AlterTable
ALTER TABLE "reservations" DROP COLUMN "branch_id";

-- AlterTable
ALTER TABLE "tables" DROP COLUMN "branch_id";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "loyalty_points" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "loyalty_tier" "LoyaltyTier" NOT NULL DEFAULT 'SILVER';

-- DropTable
DROP TABLE "branches";

-- DropTable
DROP TABLE "restaurants";

-- CreateTable
CREATE TABLE "service_calls" (
    "id" UUID NOT NULL,
    "table_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "type" "ServiceCallType" NOT NULL,
    "note" TEXT,
    "status" "ServiceCallStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "service_calls_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "service_calls_table_id_status_created_at_idx" ON "service_calls"("table_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "service_calls_customer_id_created_at_idx" ON "service_calls"("customer_id", "created_at");

-- CreateIndex
CREATE INDEX "orders_customer_id_created_at_idx" ON "orders"("customer_id", "created_at");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_calls" ADD CONSTRAINT "service_calls_table_id_fkey" FOREIGN KEY ("table_id") REFERENCES "tables"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_calls" ADD CONSTRAINT "service_calls_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "stock_movements_order_item_id_inventory_item_id_movement_type_k" RENAME TO "stock_movements_order_item_id_inventory_item_id_movement_ty_key";
