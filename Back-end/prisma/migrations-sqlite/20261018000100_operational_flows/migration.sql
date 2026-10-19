-- CreateTable
CREATE TABLE "RouteRun" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "routeId" INTEGER NOT NULL,
    "serviceDate" TEXT NOT NULL,
    "driverId" INTEGER,
    "vehicleId" INTEGER,
    "boardingState" TEXT NOT NULL DEFAULT 'pending',
    "openedAt" DATETIME,
    "closedAt" DATETIME,
    "delayMinutes" INTEGER NOT NULL DEFAULT 0,
    "delayNote" TEXT,
    "substitutionReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RouteRun_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TransportRoute" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RouteRun_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "RouteRun_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Suspension" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "cityId" INTEGER NOT NULL,
    "startsOn" TEXT NOT NULL,
    "endsOn" TEXT NOT NULL,
    "routeIds" JSONB NOT NULL DEFAULT [],
    "reason" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Suspension_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BoardingRecord" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tripId" INTEGER NOT NULL,
    "runId" INTEGER NOT NULL,
    "recordedById" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "justification" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BoardingRecord_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "TripOccurrence" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BoardingRecord_runId_fkey" FOREIGN KEY ("runId") REFERENCES "RouteRun" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BoardingRecord_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StudentRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "cityId" INTEGER NOT NULL,
    "targetCityId" INTEGER,
    "kind" TEXT NOT NULL,
    "proposedData" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewNote" TEXT,
    "reviewedById" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" DATETIME,
    CONSTRAINT "StudentRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EnrollmentPeriod" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "cityId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "startsOn" TEXT NOT NULL,
    "dueOn" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EnrollmentPeriod_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EnrollmentRequirement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "periodId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "overdueNotified" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "EnrollmentRequirement_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "EnrollmentPeriod" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "EnrollmentRequirement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AgreementRouteShare" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "agreementId" INTEGER NOT NULL,
    "routeId" INTEGER NOT NULL,
    CONSTRAINT "AgreementRouteShare_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "CityAgreement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AgreementRouteShare_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TransportRoute" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PasswordReset" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Add columns without replacing existing tables or deleting any rows.
ALTER TABLE "CityAgreement" ADD COLUMN "autoRenew" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Vehicle" ADD COLUMN "maintenanceBlocked" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TripOccurrence" ADD COLUMN "userCityIdSnapshot" INTEGER;
ALTER TABLE "UserDocument" ADD COLUMN "enrollmentRequirementId" INTEGER REFERENCES "EnrollmentRequirement"("id") ON DELETE SET NULL ON UPDATE CASCADE;
UPDATE "TripOccurrence" SET "userCityIdSnapshot" = (SELECT "cityId" FROM "User" WHERE "User"."id" = "TripOccurrence"."userId");
-- CreateIndex
CREATE UNIQUE INDEX "RouteRun_routeId_serviceDate_key" ON "RouteRun"("routeId", "serviceDate");

-- CreateIndex
CREATE INDEX "Suspension_cityId_startsOn_endsOn_idx" ON "Suspension"("cityId", "startsOn", "endsOn");

-- CreateIndex
CREATE UNIQUE INDEX "BoardingRecord_tripId_key" ON "BoardingRecord"("tripId");

-- CreateIndex
CREATE INDEX "StudentRequest_cityId_status_idx" ON "StudentRequest"("cityId", "status");

-- CreateIndex
CREATE INDEX "StudentRequest_targetCityId_status_idx" ON "StudentRequest"("targetCityId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "EnrollmentRequirement_periodId_userId_key" ON "EnrollmentRequirement"("periodId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "AgreementRouteShare_agreementId_routeId_key" ON "AgreementRouteShare"("agreementId", "routeId");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordReset_tokenHash_key" ON "PasswordReset"("tokenHash");
