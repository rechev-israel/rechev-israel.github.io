-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "seriesId" TEXT;

-- AlterTable
ALTER TABLE "ExperienceSettings" ADD COLUMN     "recurring" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "RecurringSeries" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "staffId" TEXT,
    "weekday" INTEGER NOT NULL,
    "startMin" INTEGER NOT NULL,
    "intervalWeeks" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "nextDate" TEXT NOT NULL,
    "skipped" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecurringSeries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RecurringSeries_businessId_status_idx" ON "RecurringSeries"("businessId", "status");

-- CreateIndex
CREATE INDEX "RecurringSeries_customerId_idx" ON "RecurringSeries"("customerId");

