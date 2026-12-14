CREATE TYPE "ApprovalRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "approval_requests" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "urgency" TEXT NOT NULL DEFAULT 'HIGH',
    "title" TEXT NOT NULL,
    "requester_id" UUID NOT NULL,
    "requester_role" TEXT NOT NULL,
    "table_name" TEXT,
    "amount" DECIMAL(12,2),
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" "ApprovalRequestStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),
    "processed_by_id" UUID,
    "notes" TEXT,
    CONSTRAINT "approval_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "approval_requests_status_created_at_idx" ON "approval_requests"("status", "created_at");
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_requester_id_fkey"
    FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_processed_by_id_fkey"
    FOREIGN KEY ("processed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
