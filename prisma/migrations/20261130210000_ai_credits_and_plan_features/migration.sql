-- Add AI Credit & granular AI feature toggles to platform_plans, and create ai_usage_logs table

ALTER TABLE "platform_plans"
  ADD COLUMN IF NOT EXISTS "monthlyAiCredits" INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS "hasAiWebsiteBuilder" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "hasAiPropertyTools" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "ai_usage_logs" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "workspaceId" TEXT,
  "propertyId" TEXT,
  "feature" TEXT NOT NULL,
  "credits" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ai_usage_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ai_usage_logs_userId_createdAt_idx" ON "ai_usage_logs"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "ai_usage_logs_workspaceId_createdAt_idx" ON "ai_usage_logs"("workspaceId", "createdAt");
