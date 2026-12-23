-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "messagePrefs" JSONB;

-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "descriptionEn" TEXT,
ADD COLUMN     "descriptionHe" TEXT;

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "lookId" TEXT;

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "passwordHash" TEXT;

-- CreateTable
CREATE TABLE "PublicMedia" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "bytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicMedia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalleryLook" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "nameHe" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL DEFAULT '',
    "descriptionHe" TEXT NOT NULL DEFAULT '',
    "descriptionEn" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT '',
    "serviceId" TEXT,
    "images" TEXT[],
    "videoUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GalleryLook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LookFavorite" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "lookId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LookFavorite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteContent" (
    "businessId" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteContent_pkey" PRIMARY KEY ("businessId")
);

-- CreateTable
CREATE TABLE "MirrorJob" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "ownerHash" TEXT NOT NULL,
    "style" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'processing',
    "provider" TEXT NOT NULL,
    "model" TEXT,
    "mime" TEXT,
    "data" BYTEA,
    "error" TEXT,
    "costAgorot" INTEGER NOT NULL DEFAULT 0,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "day" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MirrorJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseModule" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "titleHe" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "videoUrl" TEXT,
    "homework" TEXT NOT NULL DEFAULT '',
    "published" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseModule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModuleProgress" (
    "id" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "moduleId" TEXT NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ModuleProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HomeworkSubmission" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "moduleId" TEXT,
    "text" TEXT NOT NULL DEFAULT '',
    "linkUrl" TEXT,
    "mediaIds" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "feedback" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "portfolio" BOOLEAN NOT NULL DEFAULT false,
    "publicConsentAt" TIMESTAMP(3),
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HomeworkSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentMedia" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "bytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentMedia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentTestimonial" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentTestimonial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentSession" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PublicMedia_businessId_idx" ON "PublicMedia"("businessId");

-- CreateIndex
CREATE INDEX "GalleryLook_businessId_active_idx" ON "GalleryLook"("businessId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "LookFavorite_customerId_lookId_key" ON "LookFavorite"("customerId", "lookId");

-- CreateIndex
CREATE INDEX "MirrorJob_businessId_day_idx" ON "MirrorJob"("businessId", "day");

-- CreateIndex
CREATE INDEX "MirrorJob_ownerHash_day_idx" ON "MirrorJob"("ownerHash", "day");

-- CreateIndex
CREATE INDEX "MirrorJob_expiresAt_idx" ON "MirrorJob"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "CourseModule_courseId_number_key" ON "CourseModule"("courseId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "ModuleProgress_enrollmentId_moduleId_key" ON "ModuleProgress"("enrollmentId", "moduleId");

-- CreateIndex
CREATE INDEX "HomeworkSubmission_businessId_status_idx" ON "HomeworkSubmission"("businessId", "status");

-- CreateIndex
CREATE INDEX "HomeworkSubmission_studentId_idx" ON "HomeworkSubmission"("studentId");

-- CreateIndex
CREATE INDEX "StudentMedia_studentId_idx" ON "StudentMedia"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentTestimonial_studentId_key" ON "StudentTestimonial"("studentId");

-- CreateIndex
CREATE INDEX "StudentTestimonial_businessId_published_idx" ON "StudentTestimonial"("businessId", "published");

-- CreateIndex
CREATE UNIQUE INDEX "StudentSession_tokenHash_key" ON "StudentSession"("tokenHash");

-- CreateIndex
CREATE INDEX "StudentSession_studentId_idx" ON "StudentSession"("studentId");

