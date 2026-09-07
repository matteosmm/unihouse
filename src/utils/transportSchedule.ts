/** Display guard only; the database's clock is authoritative for reservations. */
export const hasTransportDeparted = (departureAt: string | null | undefined, now = Date.now()): boolean => {
  const departure = departureAt ? Date.parse(departureAt) : NaN;
  return !Number.isFinite(departure) || departure <= now;
};
