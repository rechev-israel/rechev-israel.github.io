-- AlterTable
ALTER TABLE "ExperienceSettings" ADD COLUMN     "loyalty" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "PointsEntry" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "refKey" TEXT NOT NULL,
    "label" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PointsEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyOffer" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'offer',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "eligibility" TEXT NOT NULL DEFAULT 'all',
    "conditions" TEXT,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "capacity" INTEGER,
    "serviceId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoyaltyOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyOfferClaim" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoyaltyOfferClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyChallenge" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "eligibility" TEXT NOT NULL DEFAULT 'all',
    "metric" TEXT NOT NULL DEFAULT 'visits',
    "target" INTEGER NOT NULL DEFAULT 3,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "rewardLabel" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoyaltyChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardShopItem" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "cost" INTEGER NOT NULL,
    "stock" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RewardShopItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MembershipPlan" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "monthlyPrice" INTEGER,
    "serviceIds" TEXT[],
    "haircutsPerMonth" INTEGER NOT NULL DEFAULT 1,
    "durationMonths" INTEGER,
    "renewal" TEXT,
    "cancellation" TEXT,
    "benefits" TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MembershipPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerMembership" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerMembership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PointsEntry_refKey_key" ON "PointsEntry"("refKey");

-- CreateIndex
CREATE INDEX "PointsEntry_customerId_createdAt_idx" ON "PointsEntry"("customerId", "createdAt");

-- CreateIndex
CREATE INDEX "LoyaltyOffer_businessId_active_idx" ON "LoyaltyOffer"("businessId", "active");

-- CreateIndex
CREATE INDEX "LoyaltyOfferClaim_offerId_idx" ON "LoyaltyOfferClaim"("offerId");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyOfferClaim_offerId_customerId_key" ON "LoyaltyOfferClaim"("offerId", "customerId");

-- CreateIndex
CREATE INDEX "LoyaltyChallenge_businessId_active_idx" ON "LoyaltyChallenge"("businessId", "active");

-- CreateIndex
CREATE INDEX "RewardShopItem_businessId_active_idx" ON "RewardShopItem"("businessId", "active");

-- CreateIndex
CREATE INDEX "MembershipPlan_businessId_active_idx" ON "MembershipPlan"("businessId", "active");

-- CreateIndex
CREATE INDEX "CustomerMembership_customerId_status_idx" ON "CustomerMembership"("customerId", "status");

