-- AlterTable
ALTER TABLE "CityAgreement" ADD COLUMN     "autoRenew" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "UserDocument" ADD COLUMN     "enrollmentRequirementId" INTEGER;

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "maintenanceBlocked" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "TripOccurrence" ADD COLUMN     "userCityIdSnapshot" INTEGER;

-- CreateTable
CREATE TABLE "RouteRun" (
    "id" SERIAL NOT NULL,
    "routeId" INTEGER NOT NULL,
    "serviceDate" TEXT NOT NULL,
    "driverId" INTEGER,
    "vehicleId" INTEGER,
    "boardingState" TEXT NOT NULL DEFAULT 'pending',
    "openedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "delayMinutes" INTEGER NOT NULL DEFAULT 0,
    "delayNote" TEXT,
    "substitutionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RouteRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Suspension" (
    "id" SERIAL NOT NULL,
    "cityId" INTEGER NOT NULL,
    "startsOn" TEXT NOT NULL,
    "endsOn" TEXT NOT NULL,
    "routeIds" JSONB NOT NULL DEFAULT '[]',
    "reason" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Suspension_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoardingRecord" (
    "id" SERIAL NOT NULL,
    "tripId" INTEGER NOT NULL,
    "runId" INTEGER NOT NULL,
    "recordedById" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "justification" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BoardingRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentRequest" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "cityId" INTEGER NOT NULL,
    "targetCityId" INTEGER,
    "kind" TEXT NOT NULL,
    "proposedData" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewNote" TEXT,
    "reviewedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "StudentRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnrollmentPeriod" (
    "id" SERIAL NOT NULL,
    "cityId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "startsOn" TEXT NOT NULL,
    "dueOn" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EnrollmentPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnrollmentRequirement" (
    "id" SERIAL NOT NULL,
    "periodId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "overdueNotified" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "EnrollmentRequirement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgreementRouteShare" (
    "id" SERIAL NOT NULL,
    "agreementId" INTEGER NOT NULL,
    "routeId" INTEGER NOT NULL,

    CONSTRAINT "AgreementRouteShare_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordReset" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordReset_pkey" PRIMARY KEY ("id")
);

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

-- AddForeignKey
ALTER TABLE "UserDocument" ADD CONSTRAINT "UserDocument_enrollmentRequirementId_fkey" FOREIGN KEY ("enrollmentRequirementId") REFERENCES "EnrollmentRequirement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteRun" ADD CONSTRAINT "RouteRun_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TransportRoute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteRun" ADD CONSTRAINT "RouteRun_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteRun" ADD CONSTRAINT "RouteRun_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Suspension" ADD CONSTRAINT "Suspension_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardingRecord" ADD CONSTRAINT "BoardingRecord_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "TripOccurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardingRecord" ADD CONSTRAINT "BoardingRecord_runId_fkey" FOREIGN KEY ("runId") REFERENCES "RouteRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardingRecord" ADD CONSTRAINT "BoardingRecord_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentRequest" ADD CONSTRAINT "StudentRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnrollmentPeriod" ADD CONSTRAINT "EnrollmentPeriod_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnrollmentRequirement" ADD CONSTRAINT "EnrollmentRequirement_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "EnrollmentPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnrollmentRequirement" ADD CONSTRAINT "EnrollmentRequirement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgreementRouteShare" ADD CONSTRAINT "AgreementRouteShare_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "CityAgreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgreementRouteShare" ADD CONSTRAINT "AgreementRouteShare_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TransportRoute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordReset" ADD CONSTRAINT "PasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
