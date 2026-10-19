-- Additive migration: preserve existing users and trips.
ALTER TABLE "User" ADD COLUMN "accessibilityCategories" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "User" ADD COLUMN "accessibilityNeeds" TEXT;
