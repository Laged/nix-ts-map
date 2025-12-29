/**
 * Apartment listing data types for Oikotie real estate tracker.
 *
 * This module defines TypeScript interfaces for apartment listings,
 * replacing the flight tracking data model with real estate data
 * while maintaining the same H3 geospatial indexing architecture.
 */

// ============================================================================
// ENUMS AND VALUE MAPPINGS
// ============================================================================

/**
 * Ownership type (Asumistyyppi) - How the apartment is owned
 */
export const OWNERSHIP_TYPES = {
  omistus: 'omistus',           // Ownership (full ownership)
  asumisoikeus: 'asumisoikeus', // Right-of-occupancy
  osaomistus: 'osaomistus',     // Part ownership
} as const;

export type OwnershipType = keyof typeof OWNERSHIP_TYPES | '';

/**
 * Plot ownership (Tontin omistus) - Land ownership status
 */
export const PLOT_OWNERSHIP_TYPES = {
  oma: 'oma',               // Owned plot
  vuokra: 'vuokra',         // Leased plot
  valinnainen: 'valinnainen', // Optional lease (can be purchased)
} as const;

export type PlotOwnership = keyof typeof PLOT_OWNERSHIP_TYPES | '';

/**
 * Heating types (Lämmitys)
 */
export const HEATING_TYPES = {
  'kaukolämpö': 'kaukolämpö',           // District heating
  'maalämpö': 'maalämpö',               // Geothermal
  'sähkö': 'sähkö',                     // Electric
  'öljy': 'öljy',                       // Oil
  'kaasu': 'kaasu',                     // Gas
  'puu': 'puu',                         // Wood
  'pelletti': 'pelletti',               // Pellet
  'ilmalämpöpumppu': 'ilmalämpöpumppu', // Air heat pump
  'vesikiertoinen': 'vesikiertoinen',   // Water circulation
  'suora sähkö': 'suora sähkö',         // Direct electric
  'muu': 'muu',                         // Other
} as const;

export type HeatingType = keyof typeof HEATING_TYPES | '';

/**
 * Building types (Talotyyppi)
 */
export const BUILDING_TYPES = {
  kerrostalo: 'kerrostalo',       // Apartment building
  rivitalo: 'rivitalo',           // Row house
  paritalo: 'paritalo',           // Semi-detached house
  omakotitalo: 'omakotitalo',     // Detached house
  'puutalo-osake': 'puutalo-osake', // Wooden apartment
  luhtitalo: 'luhtitalo',         // Gallery access building
} as const;

export type BuildingType = keyof typeof BUILDING_TYPES | '';

/**
 * Condition types (Kunto)
 */
export const CONDITIONS = {
  uusi: 'uusi',               // New
  hyvä: 'hyvä',               // Good
  tyydyttävä: 'tyydyttävä',   // Satisfactory
  välttävä: 'välttävä',       // Fair
  huono: 'huono',             // Poor
} as const;

export type Condition = keyof typeof CONDITIONS | '';

/**
 * Energy class ratings (A-G)
 */
export const ENERGY_CLASSES = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;
export type EnergyClass = typeof ENERGY_CLASSES[number] | '';

// ============================================================================
// DATA TYPES
// ============================================================================

/**
 * Data source identifier for apartment listing data.
 * Used to track the origin of data for debugging and source-specific logic.
 */
export type DataSource = 'oikotie' | 'etuovi' | 'tori' | 'unknown';

/**
 * H3 geospatial index type alias.
 * H3 indexes are strings representing hexagonal cells at various resolutions.
 */
export type H3Index = string;

/**
 * Listing status tracking for temporal analysis and filtering.
 */
export type ListingStatus = 'active' | 'sold' | 'removed' | 'price_changed';

/**
 * Property type classification for Finnish real estate market.
 */
export type PropertyType =
  | 'apartment'        // Kerrostalo
  | 'row_house'        // Rivitalo
  | 'detached_house'   // Omakotitalo
  | 'semi_detached'    // Paritalo
  | 'other';

/**
 * ApartmentListing represents a single point-in-time snapshot of an apartment listing.
 *
 * This interface is designed to harmonize data from Oikotie's /api/cards endpoint.
 * All fields are normalized to common units and formats.
 *
 * Key Design Decisions:
 * - Prices stored in euros (not cents) as integers for simplicity
 * - Areas in square meters (m²) - standard Finnish metric
 * - Coordinates in decimal degrees WGS84
 * - Timestamps in Unix seconds (consistent with flight data model)
 */
export interface ApartmentListing {
  // ============================================================================
  // IDENTITY
  // ============================================================================

  /**
   * Unique listing identifier from source.
   * Oikotie uses numeric IDs, stored as string for flexibility with other sources.
   */
  id: string;

  /**
   * Unix timestamp in seconds when this listing snapshot was scraped.
   * Allows temporal analysis of price changes and market dynamics.
   */
  scrapedAt: number;

  /** Data source provider */
  source: DataSource;

  /** Current status of the listing */
  status: ListingStatus;

  // ============================================================================
  // LOCATION & GEOSPATIAL
  // ============================================================================

  /** Latitude in decimal degrees (-90 to 90), WGS84 coordinate system */
  latitude: number;

  /** Longitude in decimal degrees (-180 to 180), WGS84 coordinate system */
  longitude: number;

  /** Street address (e.g., "Mannerheimintie 5 A 12") */
  street: string;

  /** City name (e.g., "Helsinki") */
  city: string;

  /**
   * Finnish postal code (5 digits, e.g., "00100").
   * Critical for aggregation when coordinates are missing (~5% of listings).
   */
  postalCode: string;

  /**
   * District/neighborhood name (e.g., "Kamppi", "Kallio").
   * Useful for area-based filtering and user-friendly location description.
   */
  district: string | null;

  // ============================================================================
  // PRICING
  // ============================================================================

  /**
   * Sales price in euros (Myyntihinta).
   * The cash amount required to purchase the property.
   */
  price: number;

  /**
   * Unencumbered price in euros (Velaton hinta).
   * Sales price + share of housing company loans (yhtiölaina).
   *
   * CRITICAL: Always use this for price analysis in Helsinki market.
   * Many properties have significant company loans, making the sales price
   * misleading for true market value comparison.
   */
  unencumberedPrice: number | null;

  /**
   * Calculated price per square meter in euros (€/m²).
   * Based on unencumbered price if available, otherwise sales price.
   * Pre-calculated for efficient queries and aggregations.
   */
  pricePerSqm: number;

  /**
   * Monthly housing company fee (Yhtiövastike) in euros.
   * Recurring cost for apartment ownership, includes maintenance and utilities.
   */
  monthlyFee: number | null;

  // ============================================================================
  // PROPERTY DETAILS
  // ============================================================================

  /**
   * Living area in square meters (m²).
   * Primary size metric for apartments (Asuinpinta-ala).
   */
  size: number;

  /**
   * Lot size in square meters (Tontin pinta-ala).
   * Typically null for apartments, relevant for houses.
   */
  sizeLot: number | null;

  /**
   * Number of rooms (Huoneluku).
   * Includes all habitable rooms (bedrooms + living room), excludes kitchen.
   */
  rooms: number;

  /**
   * Room configuration string in Finnish notation (e.g., "2h+k+s", "3h+k+kph").
   * Legend:
   * - h = huone (room)
   * - k = keittiö (kitchen)
   * - s = sauna
   * - kph = kylpyhuone (bathroom)
   * - wc = separate toilet
   */
  roomConfiguration: string;

  /** Property type classification */
  propertyType: PropertyType;

  /** Floor number where the apartment is located (null for houses) */
  floor: number | null;

  /** Total number of floors in the building */
  totalFloors: number | null;

  // ============================================================================
  // BUILDING CHARACTERISTICS
  // ============================================================================

  /**
   * Year the building was constructed.
   * Important for depreciation analysis and energy efficiency correlation.
   */
  yearBuilt: number | null;

  /**
   * EU energy efficiency rating (A-G scale).
   * A = most efficient, G = least efficient.
   * Some newer ratings use A-E scale.
   */
  energyClass: string | null;

  /**
   * Building condition assessment (Kunto).
   * Common values: "excellent", "good", "satisfactory", "needs_renovation"
   */
  condition: string | null;

  /**
   * Elevator availability (Hissi).
   * Important for accessibility and valuation, especially for upper floors.
   */
  hasElevator: boolean | null;

  /**
   * Balcony/terrace availability (Parveke).
   * Common amenity affecting price in urban areas.
   */
  hasBalcony: boolean | null;

  /**
   * Sauna included in the apartment.
   * Highly valued amenity in Finnish market.
   */
  hasSauna: boolean | null;

  // ============================================================================
  // METADATA
  // ============================================================================

  /**
   * Full listing URL for reference.
   * Converted from relative path (e.g., "/myytavat-asunnot/helsinki/123")
   * to absolute URL (e.g., "https://asunnot.oikotie.fi/myytavat-asunnot/helsinki/123")
   */
  url: string;

  /**
   * Freeform description text from the listing.
   * Not indexed but useful for detailed analysis and search.
   */
  description: string | null;

  /**
   * Date the listing was first published (Unix timestamp in seconds).
   * Useful for "days on market" analysis.
   */
  publishedAt: number | null;

  /**
   * Last modified timestamp (Unix timestamp in seconds).
   * Tracks price changes and listing updates.
   */
  modifiedAt: number | null;
}

/**
 * ApartmentListing enriched with H3 geospatial indexes at all resolutions (r0-r10).
 * Used for efficient spatial queries, aggregations, and hexagonal heatmap visualization.
 * All resolutions are calculated at write-time by the scraper.
 *
 * H3 Resolution Guide for Real Estate Analysis:
 * - r0-r3: Country/regional level (~1107km - 59km) - Not useful for apartment analysis
 * - r4-r5: City level (~22km - 8km) - City-wide price trends and comparisons
 * - r6-r7: District level (~3km - 1km) - Neighborhood aggregation and analysis
 * - r8-r9: Block level (~0.5km - 0.2km) - Street-level granularity ⭐ PRIMARY USE
 * - r10: Building level (~0.07km) - Individual building clusters
 *
 * Recommended primary resolution: r8 (~0.5km hexagons) for city-wide view,
 * r9 (~0.2km hexagons) for detailed neighborhood exploration.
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
  /** H3 index at resolution 8 (~0.5km hexagons) - PRIMARY for apartment visualization */
  h3_res8: H3Index;
  /** H3 index at resolution 9 (~0.2km hexagons) - DETAILED street-level view */
  h3_res9: H3Index;
  /** H3 index at resolution 10 (finest, ~0.07km hexagons) */
  h3_res10: H3Index;
}

/**
 * Aggregated price statistics for a hexagonal region.
 * Replaces flight count aggregation with price-based metrics.
 * Used for heatmap visualization and market analysis.
 */
export interface HexPriceStats {
  /** H3 index of the hexagon */
  h3Index: H3Index;

  /** Time bucket (Unix timestamp, rounded to day/week/month) */
  timeBucket: number;

  /** Number of active listings in this hex during the time bucket */
  listingCount: number;

  /** Average price per square meter in euros */
  avgPricePerSqm: number;

  /** Median price per square meter in euros (more robust to outliers) */
  medianPricePerSqm: number;

  /** Minimum price per square meter in euros */
  minPricePerSqm: number;

  /** Maximum price per square meter in euros */
  maxPricePerSqm: number;

  /** Standard deviation of price per square meter */
  stdDevPricePerSqm: number;

  /** Average total price in euros */
  avgPrice: number;

  /** Average apartment size in square meters */
  avgSize: number;

  /** Average number of rooms */
  avgRooms: number;
}

/**
 * Latest listing information for a specific property ID.
 * Similar to latest_flight_positions, tracks the most recent state of each listing.
 * Enables efficient "current market snapshot" queries.
 */
export interface LatestListing {
  /** Unique property identifier */
  id: string;

  /** Last time this listing was observed active (Unix timestamp) */
  lastSeen: number;

  /** Latest sales price */
  latestPrice: number;

  /** Latest unencumbered price */
  latestUnencumberedPrice: number | null;

  /** Latest price per square meter */
  latestPricePerSqm: number;

  /** Current status (active, sold, removed) */
  latestStatus: ListingStatus;

  /** Latitude */
  latitude: number;

  /** Longitude */
  longitude: number;

  /** Number of times this listing was scraped (snapshot count) */
  scrapedCount: number;

  /** First time this listing appeared (Unix timestamp) */
  firstSeen: number;

  /**
   * Days on market (calculated from firstSeen to lastSeen).
   * Key metric for market liquidity analysis.
   */
  daysOnMarket: number;
}

/**
 * Price change event tracking.
 * Captures when listings change price over time.
 * Enables price reduction analysis and market trend detection.
 */
export interface PriceChangeEvent {
  /** Listing ID */
  id: string;

  /** Timestamp when price change was detected (Unix timestamp) */
  timestamp: number;

  /** Previous price in euros */
  oldPrice: number;

  /** New price in euros */
  newPrice: number;

  /** Absolute price change in euros (negative = price drop) */
  priceChange: number;

  /** Percentage change (e.g., -5.2 for 5.2% reduction) */
  percentChange: number;

  /** Old price per square meter */
  oldPricePerSqm: number;

  /** New price per square meter */
  newPricePerSqm: number;

  /** H3 index at resolution 8 for spatial queries */
  h3_res8: H3Index;

  /** City for quick filtering */
  city: string;

  /** Postal code for area-based analysis */
  postalCode: string;
}

/**
 * Raw API response from Oikotie /api/cards endpoint.
 * This interface matches the actual API structure for scraper implementation.
 */
export interface OikotieResponse {
  cards: OikotieCard[];
  meta: {
    count: number;
    totalCount: number;
    offset: number;
    limit: number;
  };
}

/**
 * Individual card from Oikotie API response.
 * This is the raw structure before normalization to ApartmentListing.
 */
export interface OikotieCard {
  id: number;
  url: string;

  // Pricing - can be numbers or formatted strings like "1 200 000 €"
  price: string | number | null;
  unencumberedPrice?: string | number | null;

  // Property details
  livingArea: number;
  roomCount: number;

  // Geospatial
  coordinates: {
    latitude: number;
    longitude: number;
  } | null;

  // Address
  building: {
    address: {
      street: string;
      city: string;
      zipCode: string;
    };
    yearOfConstruction?: number;
    energyClass?: string;
  };

  // Additional fields we might use
  description?: string;
  publishedAt?: string;
  modifiedAt?: string;
}
