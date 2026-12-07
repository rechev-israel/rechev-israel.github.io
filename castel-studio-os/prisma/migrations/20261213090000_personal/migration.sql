-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "ratedAt" TIMESTAMP(3),
ADD COLUMN     "ratingNext" TEXT,
ADD COLUMN     "ratingNote" TEXT,
ADD COLUMN     "ratingOverall" INTEGER,
ADD COLUMN     "ratingStyle" INTEGER;

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "reminderPrefs" JSONB;

-- AlterTable
ALTER TABLE "CustomerPhoto" ADD COLUMN     "appointmentId" TEXT,
ADD COLUMN     "kind" TEXT,
ADD COLUMN     "styleName" TEXT;

-- AlterTable
ALTER TABLE "HaircutProfile" ADD COLUMN     "goals" JSONB,
ADD COLUMN     "hair" JSONB;

-- CreateTable
CREATE TABLE "ConsultationRequest" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "preferredStyle" TEXT,
    "goals" TEXT,
    "inspoPhotoId" TEXT,
    "currentPhotoId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "answer" TEXT,
    "answeredAt" TIMESTAMP(3),
    "answeredById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsultationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConsultationRequest_businessId_status_createdAt_idx" ON "ConsultationRequest"("businessId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "ConsultationRequest_customerId_createdAt_idx" ON "ConsultationRequest"("customerId", "createdAt");

