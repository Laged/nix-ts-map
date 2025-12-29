import type { BoundingBox } from '../config';
import * as h3 from 'h3-js';
import { chromium, type Browser, type Page } from 'playwright';

/**
 * Oikotie apartment listing data source type
 * Extends the existing DataSource to support apartment listings
 */
export type ApartmentDataSource = 'oikotie';

/**
 * H3 geospatial index type alias
 */
export type H3Index = string;

/**
 * Apartment listing interface matching the FlightEvent pattern
 */
export interface ApartmentListing {
  /** Unique listing identifier */
  id: string;

  /** Unix timestamp in seconds */
  timestamp: number;

  /** Latitude in decimal degrees (-90 to 90) */
  latitude: number;

  /** Longitude in decimal degrees (-180 to 180) */
  longitude: number;

  /** Price in euros */
  price: number;

  /** Size in square meters */
  size: number;

  /** Number of rooms */
  rooms: number;

  /** Room configuration (e.g., "2h+k") */
  roomConfiguration: string | null;

  /** Full address */
  address: string | null;

  /** City name */
  city: string | null;

  /** Description text */
  description: string | null;

  /** URL to the listing */
  url: string | null;

  /** Data source */
  source: ApartmentDataSource;

  // Phase 2 fields - extracted from detail pages
  /** Building type (e.g., "kerrostalo", "rivitalo") */
  buildingType: string | null;

  /** Construction year */
  yearBuilt: number | null;

  /** Condition (e.g., "hyvä", "tyydyttävä") */
  condition: string | null;

  /** Ownership type (e.g., "omistus", "asumisoikeus") */
  ownershipType: string | null;

  /** Plot ownership (e.g., "oma", "vuokra") */
  plotOwnership: string | null;

  /** Heating type (e.g., "kaukolämpö", "sähkö") */
  heatingType: string | null;

  /** Energy class (e.g., "A", "B", "C", "F2013") */
  energyClass: string | null;

  /** Whether this is new construction */
  isNewConstruction: boolean | null;

  /** Has elevator */
  hasElevator: boolean | null;

  /** Has sauna in apartment */
  hasSauna: boolean | null;
}

/**
 * ApartmentListing enriched with H3 geospatial indexes at all resolutions (r0-r10).
 * Used for efficient spatial queries and aggregations.
 * All resolutions are calculated at write-time by the scraper.
 */
export interface ApartmentListingWithH3 extends ApartmentListing {
  /** H3 index at resolution 0 (coarsest, ~1107km hexagons) */
  h3_res0: H3Index;
  /** H3 index at resolution 1 (~418km hexagons) */
  h3_res1: H3Index;
  /** H3 index at resolution 2 (~158km hexagons) */
  h3_res2: H3Index;
  /** H3 index at resolution 3 (~59km hexagons) */
  h3_res3: H3Index;
  /** H3 index at resolution 4 (~22km hexagons) */
  h3_res4: H3Index;
  /** H3 index at resolution 5 (~8km hexagons) */
  h3_res5: H3Index;
  /** H3 index at resolution 6 (~3km hexagons) */
  h3_res6: H3Index;
  /** H3 index at resolution 7 (~1km hexagons) */
  h3_res7: H3Index;
  /** H3 index at resolution 8 (~0.5km hexagons) */
  h3_res8: H3Index;
  /** H3 index at resolution 9 (~0.2km hexagons) */
  h3_res9: H3Index;
  /** H3 index at resolution 10 (finest, ~0.07km hexagons) */
  h3_res10: H3Index;
}

/**
 * Location URL mapping for Oikotie
 * URLs include sort by newest first (sortBy=published_sort_desc) to prioritize recent listings
 *
 * Uusimaa region municipalities (26 total):
 * - Capital region: Helsinki, Espoo, Vantaa, Kauniainen
 * - Western Uusimaa: Kirkkonummi, Siuntio, Inkoo, Raasepori, Hanko, Lohja, Vihti, Karkkila
 * - Central Uusimaa: Nurmijärvi, Tuusula, Kerava, Järvenpää, Hyvinkää, Mäntsälä
 * - Eastern Uusimaa: Sipoo, Porvoo, Askola, Pornainen, Pukkila, Myrskylä, Loviisa, Lapinjärvi
 */
const LOCATION_URLS: Record<string, string> = {
  // Capital Region (Pääkaupunkiseutu)
  'Helsinki': 'https://asunnot.oikotie.fi/myytavat-asunnot/helsinki?sortBy=published_sort_desc',
  'Espoo': 'https://asunnot.oikotie.fi/myytavat-asunnot/espoo?sortBy=published_sort_desc',
  'Vantaa': 'https://asunnot.oikotie.fi/myytavat-asunnot/vantaa?sortBy=published_sort_desc',
  'Kauniainen': 'https://asunnot.oikotie.fi/myytavat-asunnot/kauniainen?sortBy=published_sort_desc',

  // Western Uusimaa (Länsi-Uusimaa)
  'Kirkkonummi': 'https://asunnot.oikotie.fi/myytavat-asunnot/kirkkonummi?sortBy=published_sort_desc',
  'Siuntio': 'https://asunnot.oikotie.fi/myytavat-asunnot/siuntio?sortBy=published_sort_desc',
  'Inkoo': 'https://asunnot.oikotie.fi/myytavat-asunnot/inkoo?sortBy=published_sort_desc',
  'Raasepori': 'https://asunnot.oikotie.fi/myytavat-asunnot/raasepori?sortBy=published_sort_desc',
  'Hanko': 'https://asunnot.oikotie.fi/myytavat-asunnot/hanko?sortBy=published_sort_desc',
  'Lohja': 'https://asunnot.oikotie.fi/myytavat-asunnot/lohja?sortBy=published_sort_desc',
  'Vihti': 'https://asunnot.oikotie.fi/myytavat-asunnot/vihti?sortBy=published_sort_desc',
  'Karkkila': 'https://asunnot.oikotie.fi/myytavat-asunnot/karkkila?sortBy=published_sort_desc',

  // Central Uusimaa (Keski-Uusimaa)
  'Nurmijärvi': 'https://asunnot.oikotie.fi/myytavat-asunnot/nurmij%C3%A4rvi?sortBy=published_sort_desc',
  'Tuusula': 'https://asunnot.oikotie.fi/myytavat-asunnot/tuusula?sortBy=published_sort_desc',
  'Kerava': 'https://asunnot.oikotie.fi/myytavat-asunnot/kerava?sortBy=published_sort_desc',
  'Järvenpää': 'https://asunnot.oikotie.fi/myytavat-asunnot/j%C3%A4rvenp%C3%A4%C3%A4?sortBy=published_sort_desc',
  'Hyvinkää': 'https://asunnot.oikotie.fi/myytavat-asunnot/hyvink%C3%A4%C3%A4?sortBy=published_sort_desc',
  'Mäntsälä': 'https://asunnot.oikotie.fi/myytavat-asunnot/m%C3%A4nts%C3%A4l%C3%A4?sortBy=published_sort_desc',

  // Eastern Uusimaa (Itä-Uusimaa)
  'Sipoo': 'https://asunnot.oikotie.fi/myytavat-asunnot/sipoo?sortBy=published_sort_desc',
  'Porvoo': 'https://asunnot.oikotie.fi/myytavat-asunnot/porvoo?sortBy=published_sort_desc',
  'Askola': 'https://asunnot.oikotie.fi/myytavat-asunnot/askola?sortBy=published_sort_desc',
  'Pornainen': 'https://asunnot.oikotie.fi/myytavat-asunnot/pornainen?sortBy=published_sort_desc',
  'Pukkila': 'https://asunnot.oikotie.fi/myytavat-asunnot/pukkila?sortBy=published_sort_desc',
  'Myrskylä': 'https://asunnot.oikotie.fi/myytavat-asunnot/myrskyl%C3%A4?sortBy=published_sort_desc',
  'Loviisa': 'https://asunnot.oikotie.fi/myytavat-asunnot/loviisa?sortBy=published_sort_desc',
  'Lapinjärvi': 'https://asunnot.oikotie.fi/myytavat-asunnot/lapinj%C3%A4rvi?sortBy=published_sort_desc',

  // Other major cities (outside Uusimaa - kept for optional use)
  'Tampere': 'https://asunnot.oikotie.fi/myytavat-asunnot/tampere?sortBy=published_sort_desc',
  'Turku': 'https://asunnot.oikotie.fi/myytavat-asunnot/turku?sortBy=published_sort_desc',
  'Oulu': 'https://asunnot.oikotie.fi/myytavat-asunnot/oulu?sortBy=published_sort_desc',
};

/**
 * District and municipality approximate coordinates for geocoding fallback
 * These are rough center points for common districts in the Uusimaa region
 */
const DISTRICT_COORDS: Record<string, [number, number]> = {
  // Helsinki districts
  'oulunkylä': [60.2267, 24.9567],
  'käpylä': [60.2089, 24.9500],
  'veräjälaakso': [60.2614, 24.8647],
  'talinranta': [60.2053, 24.8686],
  'kannelmäki': [60.2397, 24.8756],
  'hietalahti': [60.1617, 24.9317],
  'lauttasaari': [60.1578, 24.8753],
  'arabianranta': [60.1953, 24.9833],
  'siltamäki': [60.2806, 24.9833],
  'etelä-haaga': [60.2058, 24.8922],
  'latokartano': [60.2350, 24.9617],
  'tapaninkylä': [60.2639, 24.9728],
  'meilahti': [60.1917, 24.9050],
  'sompasaari': [60.1753, 24.9750],
  'hermanni': [60.1956, 24.9664],
  'kaarela': [60.2469, 24.8817],
  'pakila': [60.2422, 24.9400],
  'tapaninvainio': [60.2528, 24.9694],
  'jätkäsaari': [60.1547, 24.9186],
  'marjaniemi': [60.1908, 25.0742],
  'ullanlinna': [60.1589, 24.9508],
  'kallio': [60.1833, 24.9500],
  'töölö': [60.1750, 24.9250],
  'punavuori': [60.1617, 24.9383],
  'kamppi': [60.1683, 24.9317],
  'kruununhaka': [60.1717, 24.9567],
  'vallila': [60.1917, 24.9583],
  'sörnäinen': [60.1867, 24.9633],
  'pasila': [60.2000, 24.9333],
  'malmi': [60.2500, 25.0000],
  'vuosaari': [60.2083, 25.1417],
  'herttoniemi': [60.1950, 25.0333],
  'munkkiniemi': [60.2000, 24.8667],
  'haaga': [60.2167, 24.8917],
  'maunula': [60.2333, 24.9333],
  'kontula': [60.2361, 25.0833],
  'mellunmäki': [60.2361, 25.1167],
  'itäkeskus': [60.2083, 25.0833],
  'roihuvuori': [60.2000, 25.0500],

  // Espoo districts
  'tapiola': [60.1756, 24.8047],
  'leppävaara': [60.2197, 24.8117],
  'espoon keskus': [60.2050, 24.6561],
  'matinkylä': [60.1578, 24.7389],
  'olari': [60.1706, 24.7511],
  'kivenlahti': [60.1533, 24.6814],
  'suurpelto': [60.1764, 24.7631],
  'westend': [60.1681, 24.8156],
  'haukilahti': [60.1658, 24.7833],
  'soukka': [60.1439, 24.6908],
  'niittykumpu': [60.1789, 24.7661],
  'keilaniemi': [60.1753, 24.8281],
  'otaniemi': [60.1867, 24.8328],
  'friisilä': [60.1453, 24.6989],
  'mankki': [60.1964, 24.6711],
  'bemböle': [60.2133, 24.6481],
  'viherlaakso': [60.2103, 24.7903],
  'laaksolahti': [60.2386, 24.7764],
  'karakallio': [60.2283, 24.7558],
  'kalajärvi': [60.2650, 24.6700],

  // Vantaa districts
  'tikkurila': [60.2925, 25.0378],
  'myyrmäki': [60.2614, 24.8547],
  'korso': [60.3422, 25.0769],
  'hakunila': [60.2833, 25.1275],
  'koivukylä': [60.3108, 25.0544],
  'martinlaakso': [60.2750, 24.8400],
  'pakkala': [60.2942, 24.9528],
  'aviapolis': [60.2983, 24.9681],
  'hiekkaharju': [60.2778, 24.9994],
  'kivistö': [60.3178, 24.8436],
  'hämeenkylä': [60.2681, 24.8281],
  'ylästö': [60.3014, 24.8694],
  'rekola': [60.3281, 25.0494],
  'havukoski': [60.2906, 24.9889],
  'vaarala': [60.2989, 25.0967],
  'jokiniemi': [60.2833, 25.0167],

  // Kirkkonummi districts
  'masala': [60.1550, 24.5317],
  'veikkola': [60.2386, 24.4061],
  'jorvas': [60.1333, 24.5000],

  // Nurmijärvi districts
  'klaukkala': [60.3744, 24.7567],
  'rajamäki': [60.4700, 24.7833],

  // Tuusula districts
  'hyrylä': [60.4031, 25.0333],
  'jokela': [60.5500, 24.9500],
  'kellokoski': [60.4917, 25.1000],

  // Kerava districts
  'savio': [60.3714, 25.1100],
  'ahjo': [60.4028, 25.1000],

  // Järvenpää districts
  'keskusta': [60.4728, 25.0894],
  'saunakallion': [60.4650, 25.1000],

  // Sipoo districts
  'nikkilä': [60.3786, 25.2667],
  'söderkulla': [60.3000, 25.2333],
  'talma': [60.3500, 25.2200],

  // Porvoo districts
  'vanha porvoo': [60.3956, 25.6581],
  'hammari': [60.3928, 25.6833],
  'kevätkumpu': [60.3900, 25.6300],

  // City/Municipality centers as fallback
  'helsinki': [60.1699, 24.9384],
  'espoo': [60.2055, 24.6559],
  'vantaa': [60.2934, 25.0378],
  'kauniainen': [60.2111, 24.7281],
  'kirkkonummi': [60.1233, 24.4378],
  'siuntio': [60.1367, 24.2228],
  'inkoo': [60.0458, 24.0053],
  'raasepori': [59.9708, 23.4372],  // Tammisaari/Ekenäs center
  'hanko': [59.8233, 22.9694],
  'lohja': [60.2500, 24.0667],
  'vihti': [60.4167, 24.3333],
  'karkkila': [60.5342, 24.2097],
  'nurmijärvi': [60.4667, 24.8083],
  'tuusula': [60.4031, 25.0333],
  'kerava': [60.4036, 25.1050],
  'järvenpää': [60.4728, 25.0894],
  'hyvinkää': [60.6308, 24.8639],
  'mäntsälä': [60.6333, 25.3167],
  'sipoo': [60.3786, 25.2667],
  'porvoo': [60.3956, 25.6581],
  'askola': [60.5333, 25.6000],
  'pornainen': [60.4833, 25.3833],
  'pukkila': [60.6500, 25.5833],
  'myrskylä': [60.6667, 25.8500],
  'loviisa': [60.4572, 26.2250],
  'lapinjärvi': [60.6167, 26.2000],
};

/**
 * Uusimaa region land bounds (approximate) to avoid placing points in the sea
 * Extended to cover all 26 municipalities from Hanko in the west to Loviisa in the east
 */
const UUSIMAA_LAND_BOUNDS = {
  minLat: 59.80,  // South: Hanko peninsula
  maxLat: 60.70,  // North: Hyvinkää/Mäntsälä area
  minLon: 22.90,  // West: Hanko
  maxLon: 26.30,  // East: Loviisa/Lapinjärvi
};

/**
 * Approximate Helsinki coastal boundary
 * Points south of this line (at given longitude) are likely in the sea
 */
const HELSINKI_COASTLINE: Array<[number, number]> = [
  // [longitude, minimum_latitude] - below this lat is water
  [24.70, 60.145],  // West Helsinki / Espoonlahti
  [24.80, 60.150],  // Lauttasaari west
  [24.87, 60.153],  // Lauttasaari center
  [24.90, 60.155],  // Ruoholahti
  [24.93, 60.158],  // Jätkäsaari
  [24.95, 60.155],  // Eira
  [24.97, 60.150],  // Kaivopuisto
  [25.00, 60.148],  // Katajanokka
  [25.05, 60.155],  // Kruunuvuorenranta
  [25.10, 60.160],  // Herttoniemenranta
  [25.15, 60.165],  // Vuosaari
  [25.20, 60.170],  // East coast
];

/**
 * Get minimum allowed latitude for a given longitude in Helsinki area
 */
function getMinLatForLon(lon: number): number {
  // Find the two coastline points that bracket this longitude
  for (let i = 0; i < HELSINKI_COASTLINE.length - 1; i++) {
    const [lon1, lat1] = HELSINKI_COASTLINE[i];
    const [lon2, lat2] = HELSINKI_COASTLINE[i + 1];

    if (lon >= lon1 && lon <= lon2) {
      // Linear interpolation
      const t = (lon - lon1) / (lon2 - lon1);
      return lat1 + t * (lat2 - lat1);
    }
  }

  // Default minimum if outside our coastline data
  return 60.14;
}

/**
 * Ensure coordinates are within Uusimaa region land bounds
 * Also prevents coordinates from being placed in the sea around Helsinki
 */
function clampToLand(lat: number, lon: number): [number, number] {
  // Clamp to Uusimaa bounds
  let clampedLat = Math.max(UUSIMAA_LAND_BOUNDS.minLat, Math.min(UUSIMAA_LAND_BOUNDS.maxLat, lat));
  const clampedLon = Math.max(UUSIMAA_LAND_BOUNDS.minLon, Math.min(UUSIMAA_LAND_BOUNDS.maxLon, lon));

  // Additional check for Helsinki coastal area (prevent sea placement)
  if (clampedLon >= 24.70 && clampedLon <= 25.20) {
    const minLat = getMinLatForLon(clampedLon);
    if (clampedLat < minLat) {
      clampedLat = minLat + 0.005; // Add small buffer to stay on land
    }
  }

  return [clampedLat, clampedLon];
}

/**
 * All Uusimaa municipality names for geocoding fallback
 */
const UUSIMAA_MUNICIPALITIES = [
  'helsinki', 'espoo', 'vantaa', 'kauniainen',
  'kirkkonummi', 'siuntio', 'inkoo', 'raasepori', 'hanko', 'lohja', 'vihti', 'karkkila',
  'nurmijärvi', 'tuusula', 'kerava', 'järvenpää', 'hyvinkää', 'mäntsälä',
  'sipoo', 'porvoo', 'askola', 'pornainen', 'pukkila', 'myrskylä', 'loviisa', 'lapinjärvi',
];

/**
 * Get approximate coordinates for an address in Uusimaa region
 * Uses district/city name lookup with fallback to municipality center
 *
 * @param address Street address string
 * @param city City name
 * @param urlDistrict District extracted from URL (highest priority)
 */
function getApproximateCoordinates(address: string, city?: string, urlDistrict?: string): [number, number] {
  const addressLower = (address || '').toLowerCase();
  const cityLower = (city || '').toLowerCase();
  const districtLower = (urlDistrict || '').toLowerCase();

  // Priority 1: Use district from URL (most reliable)
  if (districtLower && DISTRICT_COORDS[districtLower]) {
    const coords = DISTRICT_COORDS[districtLower];
    // Small offset for district-level precision (±500m)
    const latOffset = (Math.random() - 0.5) * 0.01;
    const lonOffset = (Math.random() - 0.5) * 0.01;
    return clampToLand(coords[0] + latOffset, coords[1] + lonOffset);
  }

  // Priority 2: Try to find a matching district in address
  for (const [district, coords] of Object.entries(DISTRICT_COORDS)) {
    if (addressLower.includes(district)) {
      // Small offset to avoid exact overlaps (±500m)
      const latOffset = (Math.random() - 0.5) * 0.01;
      const lonOffset = (Math.random() - 0.5) * 0.01;
      return clampToLand(coords[0] + latOffset, coords[1] + lonOffset);
    }
  }

  // Priority 3: Try to match district from URL against partial names
  // (handles URL encoding differences like "etelä-haaga" vs "etela-haaga")
  if (districtLower) {
    const normalizedDistrict = districtLower
      .replace(/ä/g, 'a')
      .replace(/ö/g, 'o')
      .replace(/-/g, '');

    for (const [district, coords] of Object.entries(DISTRICT_COORDS)) {
      const normalizedKnown = district
        .replace(/ä/g, 'a')
        .replace(/ö/g, 'o')
        .replace(/-/g, '');

      if (normalizedDistrict === normalizedKnown || normalizedDistrict.includes(normalizedKnown) || normalizedKnown.includes(normalizedDistrict)) {
        const latOffset = (Math.random() - 0.5) * 0.01;
        const lonOffset = (Math.random() - 0.5) * 0.01;
        return clampToLand(coords[0] + latOffset, coords[1] + lonOffset);
      }
    }
  }

  // Priority 4: Fallback to municipality center if known
  for (const municipality of UUSIMAA_MUNICIPALITIES) {
    if (cityLower.includes(municipality) && DISTRICT_COORDS[municipality]) {
      const coords = DISTRICT_COORDS[municipality];
      // Larger offset for municipality-level fallback (±1km)
      const latOffset = (Math.random() - 0.5) * 0.02;
      const lonOffset = (Math.random() - 0.5) * 0.02;
      return clampToLand(coords[0] + latOffset, coords[1] + lonOffset);
    }
  }

  // Priority 5: Check address for municipality names (sometimes city field is empty)
  for (const municipality of UUSIMAA_MUNICIPALITIES) {
    if (addressLower.includes(municipality) && DISTRICT_COORDS[municipality]) {
      const coords = DISTRICT_COORDS[municipality];
      const latOffset = (Math.random() - 0.5) * 0.02;
      const lonOffset = (Math.random() - 0.5) * 0.02;
      return clampToLand(coords[0] + latOffset, coords[1] + lonOffset);
    }
  }

  // Final fallback to Helsinki center with offset (±1km)
  // This should be rare with the improved district extraction
  console.warn(`Could not geocode: address="${address}", city="${city}", district="${urlDistrict}"`);
  const latOffset = (Math.random() - 0.5) * 0.02;
  const lonOffset = (Math.random() - 0.5) * 0.02;
  return clampToLand(60.1699 + latOffset, 24.9384 + lonOffset);
}

/**
 * Parse price from text like "415 000 €" or "Kysy hintaa"
 */
function parsePrice(priceText: string): number {
  if (!priceText || priceText.includes('Kysy')) {
    return 0;
  }
  // Remove spaces and € symbol, parse as number
  const cleaned = priceText.replace(/[€\s]/g, '').replace(/,/g, '.');
  const price = parseInt(cleaned, 10);
  return isNaN(price) ? 0 : price;
}

/**
 * Parse size from text like "109,5 m²" or "70/112 m²"
 */
function parseSize(sizeText: string): number {
  if (!sizeText) return 0;
  // Take first number if there's a slash (like "70/112 m²" -> 70)
  const match = sizeText.match(/([\d,]+)/);
  if (!match) return 0;
  const size = parseFloat(match[1].replace(',', '.'));
  return isNaN(size) ? 0 : size;
}

/**
 * Parse rooms from text like "Huoneita 5" or "5"
 */
function parseRooms(roomsText: string): number {
  if (!roomsText) return 0;
  const match = roomsText.match(/(\d+)/);
  if (!match) return 0;
  return parseInt(match[1], 10);
}

/**
 * Extract listing ID from URL like "/myytavat-asunnot/helsinki/24191300"
 */
function extractListingId(url: string): string {
  const match = url.match(/\/(\d+)$/);
  return match ? match[1] : `oikotie-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Create H3 indexes at all resolutions for a coordinate
 */
type H3Indexes = {
  h3_res0: H3Index;
  h3_res1: H3Index;
  h3_res2: H3Index;
  h3_res3: H3Index;
  h3_res4: H3Index;
  h3_res5: H3Index;
  h3_res6: H3Index;
  h3_res7: H3Index;
  h3_res8: H3Index;
  h3_res9: H3Index;
  h3_res10: H3Index;
};

function createH3Indexes(lat: number, lon: number): H3Indexes {
  return {
    h3_res0: h3.latLngToCell(lat, lon, 0),
    h3_res1: h3.latLngToCell(lat, lon, 1),
    h3_res2: h3.latLngToCell(lat, lon, 2),
    h3_res3: h3.latLngToCell(lat, lon, 3),
    h3_res4: h3.latLngToCell(lat, lon, 4),
    h3_res5: h3.latLngToCell(lat, lon, 5),
    h3_res6: h3.latLngToCell(lat, lon, 6),
    h3_res7: h3.latLngToCell(lat, lon, 7),
    h3_res8: h3.latLngToCell(lat, lon, 8),
    h3_res9: h3.latLngToCell(lat, lon, 9),
    h3_res10: h3.latLngToCell(lat, lon, 10),
  };
}

/**
 * Interface for raw listing data extracted from DOM (search page)
 */
interface RawListingData {
  url: string;
  address: string;
  district: string;
  price: string;
  size: string;
  rooms: string;
  type: string;
}

/**
 * Interface for detailed listing data extracted from detail page JSON-LD and HTML
 */
interface DetailedListingData {
  latitude: number | null;
  longitude: number | null;
  address: string;
  district: string;
  postalCode: string;
  // Phase 2 fields from HTML term/definition pairs
  buildingType: string | null;
  yearBuilt: number | null;
  condition: string | null;
  ownershipType: string | null;
  plotOwnership: string | null;
  heatingType: string | null;
  energyClass: string | null;
  isNewConstruction: boolean | null;
  hasElevator: boolean | null;
  hasSauna: boolean | null;
}

/**
 * Extract detailed listing data from detail page using JSON-LD and HTML term/definition pairs
 */
async function extractDetailedListingData(page: Page, url: string): Promise<DetailedListingData | null> {
  try {
    // Navigate to detail page
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(1000);

    // Extract JSON-LD structured data and HTML term/definition pairs in one evaluation
    const pageData = await page.evaluate(() => {
      // Extract JSON-LD data
      let jsonLdData: Record<string, unknown> | null = null;
      const scripts = document.querySelectorAll('script[type="application/ld+json"]');
      for (const script of scripts) {
        try {
          const data = JSON.parse(script.textContent || '');
          if (data['@type'] === 'Product' || data['@type'] === 'RealEstateListing' || data.geo) {
            jsonLdData = data;
            break;
          }
          if (data['@graph']) {
            for (const item of data['@graph']) {
              if (item.geo || item.address) {
                jsonLdData = item;
                break;
              }
            }
          }
        } catch {
          // Skip invalid JSON
        }
      }

      // Extract term/definition pairs from HTML
      // These are structured as <dt> (term) and <dd> (definition) pairs
      const termDefinitions: Record<string, string> = {};
      const dtElements = document.querySelectorAll('dt, [role="term"]');

      dtElements.forEach((dt) => {
        const termText = dt.textContent?.trim() || '';
        // Get the next sibling which should be the definition (dd)
        let dd = dt.nextElementSibling;
        if (!dd) {
          // Try parent's next sibling (different DOM structure)
          dd = dt.parentElement?.querySelector('dd, [role="definition"]') || null;
        }
        const defText = dd?.textContent?.trim() || '';

        if (termText && defText) {
          termDefinitions[termText.toLowerCase()] = defText;
        }
      });

      return { jsonLdData, termDefinitions };
    });

    if (!pageData) {
      return null;
    }

    const { jsonLdData, termDefinitions } = pageData;

    // Extract coordinates from JSON-LD
    const geo = (jsonLdData?.geo as Record<string, unknown>) || {};
    const latitude = geo.latitude ? parseFloat(String(geo.latitude)) : null;
    const longitude = geo.longitude ? parseFloat(String(geo.longitude)) : null;

    // Extract address info from JSON-LD
    const addr = (jsonLdData?.address as Record<string, unknown>) || {};
    const streetAddress = String(addr.streetAddress || '');
    const postalCode = String(addr.postalCode || '');
    const addressLocality = String(addr.addressLocality || '');

    // Parse district from addressLocality
    const localityParts = addressLocality.split(',').map((s: string) => s.trim());
    const district = localityParts[0] || '';

    // Extract Phase 2 fields from term/definition pairs
    // Finnish labels to look for (lowercase)
    const buildingType = termDefinitions['rakennuksen tyyppi'] || null;
    const yearBuiltStr = termDefinitions['rakennusvuosi'] || null;
    const yearBuilt = yearBuiltStr ? parseInt(yearBuiltStr, 10) : null;
    const condition = termDefinitions['kunto'] || null;
    const ownershipType = termDefinitions['asumistyyppi'] || null;
    const plotOwnership = termDefinitions['tontin omistus'] || null;
    const heatingType = termDefinitions['lämmitys'] || null;
    const energyClass = termDefinitions['energialuokka'] || null;

    // Boolean fields - parse "Kyllä"/"Ei" to boolean
    const newConstructionStr = termDefinitions['uudiskohde'];
    const isNewConstruction = newConstructionStr
      ? newConstructionStr.toLowerCase() === 'kyllä'
      : null;

    const elevatorStr = termDefinitions['hissi'];
    const hasElevator = elevatorStr
      ? elevatorStr.toLowerCase() === 'kyllä'
      : null;

    const saunaStr = termDefinitions['asunnossa sauna'];
    const hasSauna = saunaStr
      ? saunaStr.toLowerCase() === 'kyllä'
      : null;

    return {
      latitude,
      longitude,
      address: streetAddress,
      district,
      postalCode,
      buildingType: buildingType?.toLowerCase() || null,
      yearBuilt: yearBuilt && !isNaN(yearBuilt) ? yearBuilt : null,
      condition: condition?.toLowerCase() || null,
      ownershipType: ownershipType?.toLowerCase() || null,
      plotOwnership: plotOwnership?.toLowerCase() || null,
      heatingType: heatingType?.toLowerCase() || null,
      energyClass: energyClass?.toUpperCase() || null,
      isNewConstruction,
      hasElevator,
      hasSauna,
    };
  } catch (error) {
    console.error(`Error extracting details from ${url}:`, error);
    return null;
  }
}

/**
 * Extract listings from the current page using Playwright
 */
async function extractListingsFromPage(page: Page): Promise<RawListingData[]> {
  return await page.evaluate(() => {
    const listings: RawListingData[] = [];

    // Find all listing cards - they're in a list structure
    const listingCards = document.querySelectorAll('[class*="card"], [class*="listing"], [data-testid*="listing"]');

    // Also try finding by link structure
    const links = document.querySelectorAll('a[href*="/myytavat-asunnot/"]');

    for (const link of links) {
      const href = link.getAttribute('href') || '';
      // Only process actual listing links (end with number)
      if (!/\/\d+$/.test(href)) continue;

      // Skip if we've already processed this URL
      if (listings.some(l => l.url === href)) continue;

      // Try to extract district from URL path
      // URLs can be: /myytavat-asunnot/helsinki/lauttasaari/24191300 or /myytavat-asunnot/helsinki/24191300
      let district = '';
      const urlParts = href.split('/').filter(Boolean);
      if (urlParts.length >= 4) {
        // URL has district: myytavat-asunnot/city/district/id
        const possibleDistrict = urlParts[urlParts.length - 2];
        if (possibleDistrict && !/^\d+$/.test(possibleDistrict)) {
          district = decodeURIComponent(possibleDistrict).toLowerCase();
        }
      }

      // Extract text content from the link
      const text = link.textContent || '';

      // Try to find price (number followed by € or contains "000")
      const priceMatch = text.match(/([\d\s]+)\s*€/);
      const price = priceMatch ? priceMatch[1].trim() + ' €' : '';

      // Try to find size (number followed by m²)
      const sizeMatch = text.match(/([\d,/]+)\s*m²/);
      const size = sizeMatch ? sizeMatch[1] + ' m²' : '';

      // Try to find rooms (Huoneita N)
      const roomsMatch = text.match(/Huoneita\s+(\d+)/);
      const rooms = roomsMatch ? roomsMatch[1] : '';

      // Try multiple methods to extract address
      let address = '';

      // Method 1: Look for street pattern (word + number, optional letter)
      const streetMatch = text.match(/([A-ZÄÖÅ][a-zäöåA-ZÄÖÅ\-]+(?:katu|tie|väylä|polku|kuja|ranta|rinne|kaari|silta|puisto|tori|aukio|lahdenkatu)\s+\d+[a-zA-Z]?)/);
      if (streetMatch) {
        address = streetMatch[1].trim();
      }

      // Method 2: Try after "suosikiksi"
      if (!address) {
        const addressMatch = text.match(/suosikiksi\s+([^€]+?)(?:\d[\d\s]*€|Kysy)/);
        if (addressMatch) {
          address = addressMatch[1].trim();
          address = address.replace(/\s+[\d,]+\s*m.*$/, '').trim();
        }
      }

      // Method 3: Look for comma-separated address pattern (Street N, District, City)
      if (!address) {
        const commaMatch = text.match(/([A-ZÄÖÅ][a-zäöåA-ZÄÖÅ\-\s]+\s+\d+[a-zA-Z]?,\s*[A-ZÄÖÅ][a-zäöå]+)/);
        if (commaMatch) {
          address = commaMatch[1].trim();
        }
      }

      // Try to find type (Kerrostalo, Rivitalo, etc.)
      const typeMatch = text.match(/(Kerrostalo|Rivitalo|Omakotitalo|Paritalo|Puutalo|Luhtitalo)[,\s]+\d{4}/);
      const type = typeMatch ? typeMatch[0] : '';

      // If we have district from URL, append it to address for geocoding
      if (district && !address.toLowerCase().includes(district)) {
        address = address ? `${address}, ${district}` : district;
      }

      if (address || price || district) {
        listings.push({
          url: href,
          address,
          district,
          price,
          size,
          rooms,
          type,
        });
      }
    }

    return listings;
  });
}

/**
 * Transform raw listing data to ApartmentListingWithH3
 */
function transformListing(raw: RawListingData, scrapedCity: string): ApartmentListingWithH3 {
  const id = extractListingId(raw.url);
  const price = parsePrice(raw.price);
  const size = parseSize(raw.size);
  const rooms = parseRooms(raw.rooms);

  // Extract city from address (last part after comma) or use scraped city
  const addressParts = raw.address.split(',').map(s => s.trim());
  const city = addressParts.length > 1 ? addressParts[addressParts.length - 1] : scrapedCity;

  // Get approximate coordinates based on address, district (from URL), and city
  // Priority: district from URL > address parsing > city fallback
  const [latitude, longitude] = getApproximateCoordinates(raw.address, city, raw.district);

  // Create H3 indexes
  const h3Indexes = createH3Indexes(latitude, longitude);

  // Build full address including district for storage
  const fullAddress = raw.district && !raw.address.toLowerCase().includes(raw.district)
    ? `${raw.address}, ${raw.district}`.replace(/^,\s*/, '')
    : raw.address;

  return {
    id,
    timestamp: Math.floor(Date.now() / 1000),
    latitude,
    longitude,
    price,
    size,
    rooms,
    roomConfiguration: null,
    address: fullAddress || null,
    city,
    description: raw.type || null,
    url: raw.url.startsWith('http') ? raw.url : `https://asunnot.oikotie.fi${raw.url}`,
    source: 'oikotie',
    // Phase 2 fields - defaults, will be populated from detail page
    buildingType: null,
    yearBuilt: null,
    condition: null,
    ownershipType: null,
    plotOwnership: null,
    heatingType: null,
    energyClass: null,
    isNewConstruction: null,
    hasElevator: null,
    hasSauna: null,
    ...h3Indexes,
  };
}

/**
 * Accept cookie consent if present
 */
async function acceptCookieConsent(page: Page): Promise<void> {
  try {
    // Wait for cookie consent dialog
    const consentFrame = page.frameLocator('iframe[title="SP Consent Message"]');
    const acceptButton = consentFrame.getByRole('button', { name: 'Hyväksy kaikki' });

    // Wait up to 5 seconds for the button to appear
    await acceptButton.waitFor({ timeout: 5000 });
    await acceptButton.click();

    // Wait for dialog to close
    await page.waitForTimeout(1000);
    console.log('Cookie consent accepted');
  } catch {
    // Cookie consent might not appear if already accepted
    console.log('No cookie consent dialog found or already accepted');
  }
}

/**
 * Fetch apartment listings from Oikotie using Playwright browser automation
 *
 * This scraper uses browser automation because the Oikotie API requires
 * special authentication headers that are injected by their Angular app.
 *
 * @param options Configuration options
 * @param options.bbox Bounding box for filtering (currently not used by Oikotie API)
 * @param options.locations Array of location names to filter (e.g., ['Helsinki', 'Espoo'])
 * @param options.maxPages Maximum number of pages to fetch (default: 10)
 * @param options.headless Run browser in headless mode (default: true)
 * @param options.knownIds Set of already-known listing IDs for early stop detection
 * @param options.duplicateThreshold Stop early if this % of a page is duplicates (default: 0.8)
 * @returns Array of ApartmentListingWithH3 objects
 */
export async function fetchOikotieData(
  options: {
    bbox?: BoundingBox;
    locations?: string[];
    maxPages?: number;
    headless?: boolean;
    knownIds?: Set<string>;
    duplicateThreshold?: number;
  } = {}
): Promise<ApartmentListingWithH3[]> {
  const {
    locations = ['Helsinki'],
    maxPages = 10,
    headless = true,
    knownIds = new Set(),
    duplicateThreshold = 0.8, // Stop if 80% of page listings are already known
  } = options;

  const allListings: ApartmentListingWithH3[] = [];
  let browser: Browser | null = null;

  try {
    console.log('Launching browser for Oikotie scraping...');

    // Find system chromium executable (needed for NixOS)
    const possiblePaths = [
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      '/etc/profiles/per-user/laged/bin/chromium',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/google-chrome',
    ].filter(Boolean) as string[];

    let executablePath: string | undefined;
    for (const path of possiblePaths) {
      if (await Bun.file(path).exists()) {
        executablePath = path;
        break;
      }
    }

    if (executablePath) {
      console.log(`Using system browser: ${executablePath}`);
    }

    browser = await chromium.launch({
      headless,
      executablePath,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 720 },
    });

    const page = await context.newPage();

    for (const location of locations) {
      const baseUrl = LOCATION_URLS[location];
      if (!baseUrl) {
        console.warn(`Unknown location: ${location}, skipping`);
        continue;
      }

      console.log(`Scraping ${location}...`);

      // Navigate to the search page with extended timeout
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });

      // Accept cookie consent on first page
      if (location === locations[0]) {
        await acceptCookieConsent(page);
      }

      // Wait for listings to load (longer wait for page to stabilize)
      await page.waitForTimeout(3000);

      let pagesScraped = 0;
      const seenIds = new Set<string>();
      let consecutiveDuplicatePages = 0;

      while (pagesScraped < maxPages) {
        console.log(`Scraping page ${pagesScraped + 1}/${maxPages} for ${location}...`);

        // Extract listings from current page
        const rawListings = await extractListingsFromPage(page);
        console.log(`Found ${rawListings.length} listings on page`);

        // Transform and check for duplicates
        let pageNewCount = 0;
        let pageDuplicateCount = 0;

        // Collect new listings that need coordinate enrichment
        const newListingsToEnrich: { raw: RawListingData; listing: ApartmentListingWithH3 }[] = [];

        for (const raw of rawListings) {
          const listing = transformListing(raw, location);
          if (!seenIds.has(listing.id)) {
            seenIds.add(listing.id);

            // Check if this is a new listing vs already in DB
            if (knownIds.has(listing.id)) {
              // Already in DB - use existing (possibly wrong) coords
              allListings.push(listing);
              pageDuplicateCount++;
            } else {
              // New listing - queue for coordinate enrichment
              newListingsToEnrich.push({ raw, listing });
              pageNewCount++;
            }
          }
        }

        // Fetch exact coordinates for new listings from detail pages
        if (newListingsToEnrich.length > 0) {
          console.log(`Fetching coordinates for ${newListingsToEnrich.length} new listings...`);
          for (const { raw, listing } of newListingsToEnrich) {
            const fullUrl = raw.url.startsWith('http') ? raw.url : `https://asunnot.oikotie.fi${raw.url}`;

            // Save current URL to return to
            const currentUrl = page.url();

            // Fetch detail page for exact coordinates
            const detailedData = await extractDetailedListingData(page, fullUrl);

            if (detailedData) {
              // Update coordinates if available
              if (detailedData.latitude && detailedData.longitude) {
                const h3Indexes = createH3Indexes(detailedData.latitude, detailedData.longitude);
                listing.latitude = detailedData.latitude;
                listing.longitude = detailedData.longitude;
                listing.h3_res0 = h3Indexes.h3_res0;
                listing.h3_res1 = h3Indexes.h3_res1;
                listing.h3_res2 = h3Indexes.h3_res2;
                listing.h3_res3 = h3Indexes.h3_res3;
                listing.h3_res4 = h3Indexes.h3_res4;
                listing.h3_res5 = h3Indexes.h3_res5;
                listing.h3_res6 = h3Indexes.h3_res6;
                listing.h3_res7 = h3Indexes.h3_res7;
                listing.h3_res8 = h3Indexes.h3_res8;
                listing.h3_res9 = h3Indexes.h3_res9;
                listing.h3_res10 = h3Indexes.h3_res10;
              }

              // Update address with detailed info
              if (detailedData.address) {
                listing.address = detailedData.address;
              }

              // Update Phase 2 fields from detail page
              if (detailedData.buildingType) listing.buildingType = detailedData.buildingType;
              if (detailedData.yearBuilt) listing.yearBuilt = detailedData.yearBuilt;
              if (detailedData.condition) listing.condition = detailedData.condition;
              if (detailedData.ownershipType) listing.ownershipType = detailedData.ownershipType;
              if (detailedData.plotOwnership) listing.plotOwnership = detailedData.plotOwnership;
              if (detailedData.heatingType) listing.heatingType = detailedData.heatingType;
              if (detailedData.energyClass) listing.energyClass = detailedData.energyClass;
              if (detailedData.isNewConstruction !== null) listing.isNewConstruction = detailedData.isNewConstruction;
              if (detailedData.hasElevator !== null) listing.hasElevator = detailedData.hasElevator;
              if (detailedData.hasSauna !== null) listing.hasSauna = detailedData.hasSauna;

              const coordInfo = detailedData.latitude && detailedData.longitude
                ? `(${detailedData.latitude.toFixed(4)}, ${detailedData.longitude.toFixed(4)})`
                : '(fallback coords)';
              const extraInfo = [
                detailedData.ownershipType,
                detailedData.plotOwnership,
                detailedData.energyClass,
              ].filter(Boolean).join(', ');
              console.log(`  ✓ ${listing.id}: ${detailedData.district} ${coordInfo}${extraInfo ? ` [${extraInfo}]` : ''}`);
            } else {
              console.log(`  ⚠ ${listing.id}: using fallback coords (no detail page data)`);
            }

            allListings.push(listing);

            // Go back to search results
            await page.goto(currentUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
            await page.waitForTimeout(500);
          }
        }

        console.log(`Page ${pagesScraped + 1}: ${pageNewCount} new, ${pageDuplicateCount} already in DB`);

        pagesScraped++;

        // Early stop detection: if most listings are duplicates, we've caught up
        const totalOnPage = pageNewCount + pageDuplicateCount;
        if (totalOnPage > 0) {
          const duplicateRatio = pageDuplicateCount / totalOnPage;
          if (duplicateRatio >= duplicateThreshold) {
            consecutiveDuplicatePages++;
            console.log(`Page has ${Math.round(duplicateRatio * 100)}% duplicates (threshold: ${duplicateThreshold * 100}%)`);

            // Stop after 2 consecutive pages with high duplicates
            if (consecutiveDuplicatePages >= 2) {
              console.log('Stopping early: caught up with existing data');
              break;
            }
          } else {
            consecutiveDuplicatePages = 0; // Reset counter if we find new listings
          }
        }

        // Try to go to next page
        if (pagesScraped < maxPages) {
          try {
            // Find and click the "Seuraava" (Next) button
            const nextButton = page.getByRole('button', { name: 'Seuraava' });
            const isDisabled = await nextButton.isDisabled();

            if (isDisabled) {
              console.log('Reached last page');
              break;
            }

            await nextButton.click();
            await page.waitForTimeout(2000); // Wait for new listings to load
          } catch {
            console.log('No more pages available');
            break;
          }
        }
      }

      console.log(`Scraped ${seenIds.size} unique listings from ${location} (${allListings.filter(l => !knownIds.has(l.id)).length} new)`);
    }

    console.log(`Total listings scraped: ${allListings.length}`);
    return allListings;

  } catch (error) {
    console.error('Error scraping Oikotie:', error);
    throw error;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

/**
 * Fetch apartments within a specific bounding box (client-side filtering)
 *
 * Note: The Oikotie scraper doesn't support bounding box parameters directly,
 * so we fetch all listings and filter them client-side.
 *
 * @param bbox Bounding box [minLat, minLon, maxLat, maxLon]
 * @param options Additional fetch options
 * @returns Filtered array of ApartmentListingWithH3 objects
 */
export async function fetchOikotieDataByBbox(
  bbox: BoundingBox,
  options: {
    locations?: string[];
    maxPages?: number;
    headless?: boolean;
    knownIds?: Set<string>;
    duplicateThreshold?: number;
  } = {}
): Promise<ApartmentListingWithH3[]> {
  const [minLat, minLon, maxLat, maxLon] = bbox;

  // Fetch all listings
  const allListings = await fetchOikotieData(options);

  // Filter by bounding box
  const filteredListings = allListings.filter(listing => {
    return (
      listing.latitude >= minLat &&
      listing.latitude <= maxLat &&
      listing.longitude >= minLon &&
      listing.longitude <= maxLon
    );
  });

  console.log(`Filtered ${filteredListings.length}/${allListings.length} listings within bounding box`);

  return filteredListings;
}
