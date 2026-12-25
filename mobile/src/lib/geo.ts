import type { Coords } from './types';

export const GEOFENCE_M = 200;
export const MAX_ACCURACY_M = 100;

export function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

export function nearest<T extends { lat: number; lng: number }>(list: T[], lat: number, lng: number, n = 1) {
  return list
    .map((item) => ({ item, distance: haversineM(lat, lng, item.lat, item.lng) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, n);
}

/** A preview for the user. The server makes the real decision. */
export function isAtMarket(coords: Coords, market: { lat: number; lng: number }): boolean {
  return (coords.accuracy ?? Infinity) <= MAX_ACCURACY_M
    && haversineM(coords.lat, coords.lng, market.lat, market.lng) <= GEOFENCE_M;
}
