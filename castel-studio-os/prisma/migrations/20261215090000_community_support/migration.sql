-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "notifSeenAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "CustomerPhoto" ADD COLUMN     "publicConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "publicConsentAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "CommunityPost" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "bytes" INTEGER NOT NULL,
    "captionHe" TEXT NOT NULL DEFAULT '',
    "captionEn" TEXT NOT NULL DEFAULT '',
    "styleName" TEXT NOT NULL DEFAULT '',
    "lookOfWeek" BOOLEAN NOT NULL DEFAULT false,
    "customerId" TEXT,
    "photoId" TEXT,
    "reports" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommunityPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityReport" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "reporter" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommunityReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StylePoll" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "questionEn" TEXT NOT NULL DEFAULT '',
    "options" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "closesAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StylePoll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StyleVote" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "optionId" TEXT NOT NULL,
    "voterHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StyleVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportRequest" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "appointmentId" TEXT,
    "photoId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "answer" TEXT,
    "answeredAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CommunityPost_businessId_kind_status_createdAt_idx" ON "CommunityPost"("businessId", "kind", "status", "createdAt");

-- CreateIndex
CREATE INDEX "CommunityPost_photoId_idx" ON "CommunityPost"("photoId");

-- CreateIndex
CREATE UNIQUE INDEX "CommunityReport_postId_reporter_key" ON "CommunityReport"("postId", "reporter");

-- CreateIndex
CREATE INDEX "StylePoll_businessId_status_idx" ON "StylePoll"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "StyleVote_pollId_voterHash_key" ON "StyleVote"("pollId", "voterHash");

-- CreateIndex
CREATE INDEX "SupportRequest_businessId_status_createdAt_idx" ON "SupportRequest"("businessId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "SupportRequest_customerId_createdAt_idx" ON "SupportRequest"("customerId", "createdAt");

-- AddForeignKey
ALTER TABLE "StyleVote" ADD CONSTRAINT "StyleVote_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "StylePoll"("id") ON DELETE CASCADE ON UPDATE CASCADE;

