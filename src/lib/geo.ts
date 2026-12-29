export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function classifySiteStatus(
  distanceM: number | null,
  radiusM: number,
  speedMps: number | null,
): "on_site" | "en_route" | "off_site" {
  if (distanceM == null) return "off_site";
  if (distanceM <= radiusM) return "on_site";
  if ((speedMps ?? 0) > 1.2 && distanceM <= radiusM * 8) return "en_route";
  return "off_site";
}
