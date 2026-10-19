-- CreateTable
CREATE TABLE "TripOccurrence" (
    "id" SERIAL NOT NULL,
    "reservationId" INTEGER NOT NULL,
    "serviceDate" TEXT NOT NULL,
    "departureAt" TIMESTAMP(3) NOT NULL,
    "dayOfWeek" TEXT NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'confirmed',
    "userId" INTEGER NOT NULL,
    "scheduleId" INTEGER NOT NULL,
    "routeId" INTEGER,
    "pickupPointId" INTEGER,
    "changedAt" TIMESTAMP(3),
    "changeReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripOccurrence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TripOccurrence_serviceDate_routeId_status_idx" ON "TripOccurrence"("serviceDate", "routeId", "status");

-- CreateIndex
CREATE INDEX "TripOccurrence_userId_serviceDate_idx" ON "TripOccurrence"("userId", "serviceDate");

-- CreateIndex
CREATE UNIQUE INDEX "TripOccurrence_reservationId_serviceDate_key" ON "TripOccurrence"("reservationId", "serviceDate");

-- AddForeignKey
ALTER TABLE "TripOccurrence" ADD CONSTRAINT "TripOccurrence_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripOccurrence" ADD CONSTRAINT "TripOccurrence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripOccurrence" ADD CONSTRAINT "TripOccurrence_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "Schedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripOccurrence" ADD CONSTRAINT "TripOccurrence_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TransportRoute"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripOccurrence" ADD CONSTRAINT "TripOccurrence_pickupPointId_fkey" FOREIGN KEY ("pickupPointId") REFERENCES "PickupPoint"("id") ON DELETE SET NULL ON UPDATE CASCADE;
