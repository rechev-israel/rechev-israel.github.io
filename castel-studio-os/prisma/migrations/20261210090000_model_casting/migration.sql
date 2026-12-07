-- AlterTable
ALTER TABLE "ModelApplication" ADD COLUMN     "castingId" TEXT;

-- CreateTable
CREATE TABLE "ModelCasting" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "hairLength" TEXT,
    "hairType" TEXT,
    "currentStyle" TEXT,
    "concept" TEXT,
    "requirements" TEXT,
    "dates" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ModelCasting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ModelCasting_businessId_status_idx" ON "ModelCasting"("businessId", "status");

