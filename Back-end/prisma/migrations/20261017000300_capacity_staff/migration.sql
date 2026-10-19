-- AlterTable
ALTER TABLE "User" ADD COLUMN     "accessibilityCategories" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "accessibilityNeeds" TEXT,
ADD COLUMN     "authVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "passwordChangedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Reservation" ADD COLUMN     "weeklyGroupId" TEXT;

-- AlterTable
ALTER TABLE "TripOccurrence" ADD COLUMN     "isRegular" BOOLEAN NOT NULL DEFAULT true;
UPDATE "TripOccurrence" AS trip SET "isRegular" = EXISTS (
    SELECT 1 FROM "Reservation" AS plan
    WHERE plan.id = trip."reservationId" AND plan."routeId" = trip."routeId"
);

-- CreateTable
CREATE TABLE "RouteCapacityState" (
    "id" SERIAL NOT NULL,
    "routeId" INTEGER NOT NULL,
    "serviceDate" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "currentCount" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RouteCapacityState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RouteCapacityState_routeId_serviceDate_key" ON "RouteCapacityState"("routeId", "serviceDate");

-- AddForeignKey
ALTER TABLE "RouteCapacityState" ADD CONSTRAINT "RouteCapacityState_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TransportRoute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
