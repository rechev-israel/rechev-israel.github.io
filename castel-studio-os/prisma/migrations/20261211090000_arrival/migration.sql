-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "arrivedAt" TIMESTAMP(3),
ADD COLUMN     "onTheWayAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ExperienceSettings" ADD COLUMN     "arrival" JSONB NOT NULL DEFAULT '{}';

