ALTER TABLE "order_items"
ADD COLUMN "is_priority" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "leave_requests"
ADD COLUMN "request_type" TEXT NOT NULL DEFAULT 'LEAVE',
ADD COLUMN "from_shift_label" TEXT,
ADD COLUMN "requested_shift_assignment_id" UUID;

ALTER TABLE "leave_requests"
ADD CONSTRAINT "leave_requests_requested_shift_assignment_id_fkey"
FOREIGN KEY ("requested_shift_assignment_id")
REFERENCES "shift_assignments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "leave_requests_requested_shift_assignment_id_idx"
ON "leave_requests"("requested_shift_assignment_id");
