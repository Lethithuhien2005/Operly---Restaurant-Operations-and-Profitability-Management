-- CreateTable
CREATE TABLE "spoilage_logs" (
    "id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "notes" TEXT,
    "cost_impact" DECIMAL(12,2) NOT NULL,
    "refired" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "spoilage_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "spoilage_logs_order_item_id_created_at_idx" ON "spoilage_logs"("order_item_id", "created_at");

-- CreateIndex
CREATE INDEX "spoilage_logs_created_by_id_created_at_idx" ON "spoilage_logs"("created_by_id", "created_at");

-- AddForeignKey
ALTER TABLE "spoilage_logs" ADD CONSTRAINT "spoilage_logs_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "spoilage_logs" ADD CONSTRAINT "spoilage_logs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
