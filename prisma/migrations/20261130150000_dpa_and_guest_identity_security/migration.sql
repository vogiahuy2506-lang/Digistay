-- AlterTable
ALTER TABLE "properties"
ADD COLUMN "dpaAcceptedAt" TIMESTAMP(3),
ADD COLUMN "dpaAcceptedById" TEXT,
ADD COLUMN "dpaVersion" TEXT,
ADD COLUMN "idDocumentRetentionDays" INTEGER NOT NULL DEFAULT 30;

-- AlterTable
ALTER TABLE "bookings"
ADD COLUMN "guestIdDocumentUrl" TEXT;
