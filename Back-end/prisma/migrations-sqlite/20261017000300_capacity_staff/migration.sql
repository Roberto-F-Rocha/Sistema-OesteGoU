-- Additive SQLite migration: preserve existing tables, rows and indexes.
ALTER TABLE "User" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "authVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "passwordChangedAt" DATETIME;
ALTER TABLE "Reservation" ADD COLUMN "weeklyGroupId" TEXT;
ALTER TABLE "TripOccurrence" ADD COLUMN "isRegular" BOOLEAN NOT NULL DEFAULT true;
UPDATE "TripOccurrence" SET "isRegular" = CASE WHEN EXISTS (
  SELECT 1 FROM "Reservation" AS r WHERE r.id = "TripOccurrence"."reservationId"
  AND r."routeId" = "TripOccurrence"."routeId"
) THEN true ELSE false END;
CREATE TABLE "RouteCapacityState" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "routeId" INTEGER NOT NULL,
  "serviceDate" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "currentCount" INTEGER NOT NULL,
  "capacity" INTEGER NOT NULL,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "RouteCapacityState_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TransportRoute" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "RouteCapacityState_routeId_serviceDate_key" ON "RouteCapacityState"("routeId", "serviceDate");