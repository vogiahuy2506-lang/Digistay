-- AlterTable
ALTER TABLE "bookings"
ADD COLUMN "privacyConsentAt" TIMESTAMP(3),
ADD COLUMN "privacyPolicyVersion" TEXT,
ADD COLUMN "privacyConsentText" TEXT,
ADD COLUMN "marketingConsent" BOOLEAN NOT NULL DEFAULT false;
