import * as Location from 'expo-location';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface CapturedLocation extends Coordinates {
  address?: string | null;
}

/**
 * Request permission and capture the device's current GPS position.
 * Returns null if permission is denied or the fix fails.
 */
export const captureCurrentLocation = async (): Promise<CapturedLocation | null> => {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return null;
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });

    const coords: CapturedLocation = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    };

    // Best-effort reverse geocode for a human-readable address.
    try {
      const [place] = await Location.reverseGeocodeAsync({
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      if (place) {
        coords.address = [place.name, place.street, place.district, place.city]
          .filter(Boolean)
          .join(', ');
      }
    } catch {
      // ignore geocode failures
    }

    return coords;
  } catch (error) {
    console.warn('Failed to capture current location:', error);
    return null;
  }
};

/** Whether a coordinate pair looks valid (not null / not 0,0). */
export const hasValidCoords = (lat?: number | null, lng?: number | null): boolean =>
  typeof lat === 'number' &&
  typeof lng === 'number' &&
  !Number.isNaN(lat) &&
  !Number.isNaN(lng) &&
  !(lat === 0 && lng === 0);
