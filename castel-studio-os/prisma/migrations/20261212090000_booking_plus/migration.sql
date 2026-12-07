-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "bookedByName" TEXT,
ADD COLUMN     "bookedByPhone" TEXT,
ADD COLUMN     "duoId" TEXT;
-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "favorites" JSONB NOT NULL DEFAULT '{}';
-- AlterTable
ALTER TABLE "WaitlistEntry" ADD COLUMN     "appointmentId" TEXT;
-- CreateTable
CREATE TABLE "AppointmentTransfer" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "fromCustomerId" TEXT NOT NULL,
    "toName" TEXT NOT NULL,
    "toPhone" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AppointmentTransfer_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "AppointmentTransfer_businessId_status_idx" ON "AppointmentTransfer"("businessId", "status");
-- CreateIndex
CREATE INDEX "AppointmentTransfer_appointmentId_idx" ON "AppointmentTransfer"("appointmentId");
