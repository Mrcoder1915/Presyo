import * as Location from 'expo-location';
import { api } from './api';
import { defaultPlace, guessTown, markets, townByCode } from './data';
import { nearest } from './geo';
import type { Coords, Place } from './types';

/** Returns null if permission is refused or no fix arrives in time. */
export async function getCoords(): Promise<Coords | null> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return null;
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 12000)),
    ]);
    const fix = position ?? (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60000 }));
    return fix ? { lat: fix.coords.latitude, lng: fix.coords.longitude, accuracy: fix.coords.accuracy } : null;
  } catch {
    return null;
  }
}

export async function detectPlace(): Promise<Place | null> {
  const coords = await getCoords();
  if (!coords) return null;
  // Boundaries from the server when reachable; the offline guess otherwise.
  const code = await api.townAt(coords.lat, coords.lng).catch(() => null);
  const town = (code ? townByCode(code) : undefined) ?? guessTown(coords.lat, coords.lng);
  const closest = nearest(markets.filter((m) => m.town === town.code), coords.lat, coords.lng)[0];
  return closest ? { town: town.code, market: closest.item.id } : defaultPlace(town);
}
