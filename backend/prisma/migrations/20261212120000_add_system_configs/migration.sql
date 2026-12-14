CREATE TABLE "system_configs" (
    "id" TEXT NOT NULL DEFAULT 'global',
    "restaurant_name" TEXT NOT NULL DEFAULT 'OPERLY Dining & Hotpot',
    "branch_name" TEXT NOT NULL DEFAULT 'Da Nang Central',
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "vat_percent" DOUBLE PRECISION NOT NULL DEFAULT 8,
    "service_charge_percent" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "session_timeout_minutes" INTEGER NOT NULL DEFAULT 60,
    "require_manager_approval_discount_over_pct" DOUBLE PRECISION NOT NULL DEFAULT 15,
    "low_stock_alert_multiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.2,
    "audit_retention_days" INTEGER NOT NULL DEFAULT 365,
    "maintenance_mode" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_configs_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "bills"
    ADD COLUMN "loyalty_customer_id" UUID,
    ADD COLUMN "loyalty_discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0;

ALTER TABLE "bills"
    ADD CONSTRAINT "bills_loyalty_customer_id_fkey"
    FOREIGN KEY ("loyalty_customer_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

