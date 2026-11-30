-- AlterTable
ALTER TABLE "properties"
ADD COLUMN "legalEntityType" TEXT DEFAULT 'ENTERPRISE',
ADD COLUMN "securityCertNumber" TEXT;
