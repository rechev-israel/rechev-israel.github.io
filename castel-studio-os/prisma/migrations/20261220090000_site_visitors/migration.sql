-- CreateTable
CREATE TABLE "SiteVisitor" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "visitorHash" TEXT NOT NULL,
    "firstDay" TEXT NOT NULL,
    "lastDay" TEXT NOT NULL,
    "days" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "SiteVisitor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteVisit" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "visitorHash" TEXT NOT NULL,
    "step" INTEGER NOT NULL DEFAULT 0,
    "events" INTEGER NOT NULL DEFAULT 0,
    "returning" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "SiteVisit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SiteVisitor_businessId_lastDay_idx" ON "SiteVisitor"("businessId", "lastDay");

-- CreateIndex
CREATE UNIQUE INDEX "SiteVisitor_businessId_visitorHash_key" ON "SiteVisitor"("businessId", "visitorHash");

-- CreateIndex
CREATE INDEX "SiteVisit_businessId_day_idx" ON "SiteVisit"("businessId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "SiteVisit_businessId_day_visitorHash_key" ON "SiteVisit"("businessId", "day", "visitorHash");

