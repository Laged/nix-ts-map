# Data Architecture: Apartment Listing Types

## Overview

This document defines the TypeScript interfaces for refactoring the flight tracking system to an Oikotie apartment price tracker. The architecture maintains the same geospatial H3 indexing pattern while adapting to real estate data.

## Type Definitions

### Core Apartment Types

```typescript
/**
 * Data source identifier for apartment listing data.
 * Used to track the origin of data and support multiple listing providers.
 */
export type DataSource = 'oikotie' | 'etuovi' | 'tori' | 'unknown';

/**
 * H3 geospatial index type alias.
 * H3 indexes are strings representing hexagonal cells at various resolutions.
 */
export type H3Index = string;

/**
 * Listing status tracking for temporal analysis.
 */
export type ListingStatus = 'active' | 'sold' | 'removed' | 'price_changed';

/**
 * Property type classification.
 */
export type PropertyType =
  | 'apartment'        // Kerrostalo
  | 'row_house'        // Rivitalo
  | 'detached_house'   // Omakotitalo
  | 'semi_detached'    // Paritalo
  | 'other';

/**
 * ApartmentListing represents a single apartment listing snapshot.
 *
 * This interface harmonizes data from Oikotie's /api/cards endpoint.
 * All fields are normalized to common units and formats.
 *
 * Key Design Decisions:
 * - Prices stored in euros (not cents) as integers
 * - Areas in square meters (m²)
 * - Coordinates in decimal degrees WGS84
 * - Timestamps in Unix seconds (consistent with flight data model)
 */
export interface ApartmentListing {
  // ============================================================================
  // IDENTITY
  // ============================================================================

  /**
   * Unique listing identifier from source.
   * Oikotie uses numeric IDs, stored as string for flexibility.
   */
  id: string;

  /**
   * Unix timestamp in seconds when this listing was scraped.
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

  /** Latitude in decimal degrees (-90 to 90), WGS84 */
  latitude: number;

  /** Longitude in decimal degrees (-180 to 180), WGS84 */
  longitude: number;

  /** Street address (e.g., "Mannerheimintie 5") */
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
   * Useful for area-based filtering and aggregation.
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
   * Recurring cost for apartment ownership.
   */
  monthlyFee: number | null;

  // ============================================================================
  // PROPERTY DETAILS
  // ============================================================================

  /**
   * Living area in square meters (m²).
   * Primary size metric for apartments.
   */
  size: number;

  /**
   * Lot size in square meters (Tontin pinta-ala).
   * Typically null for apartments, relevant for houses.
   */
  sizeLot: number | null;

  /**
   * Number of rooms (huoneet).
   * Includes all habitable rooms (bedrooms + living room).
   */
  rooms: number;

  /**
   * Room configuration string (e.g., "2h+k+s", "3h+k+kph").
   * Finnish notation:
   * - h = huone (room)
   * - k = keittiö (kitchen)
   * - s = sauna
   * - kph = kylpyhuone (bathroom)
   */
  roomConfiguration: string;

  /** Property type classification */
  propertyType: PropertyType;

  /** Floor number where the apartment is located */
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
   * EU energy efficiency rating (A-G).
   * A = most efficient, G = least efficient.
   */
  energyClass: string | null;

  /**
   * Building condition assessment.
   * Values: "excellent", "good", "satisfactory", "needs_renovation"
   */
  condition: string | null;

  /**
   * Elevator availability.
   * Important for accessibility and valuation, especially for upper floors.
   */
  hasElevator: boolean | null;

  /**
   * Balcony/terrace availability.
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
   * Relative path from Oikotie API converted to absolute URL.
   */
  url: string;

  /**
   * Freeform description text.
   * Not indexed but useful for detailed analysis.
   */
  description: string | null;

  /**
   * Date the listing was first published (Unix timestamp).
   * Useful for "days on market" analysis.
   */
  publishedAt: number | null;

  /**
   * Last modified timestamp (Unix timestamp).
   * Tracks price changes and listing updates.
   */
  modifiedAt: number | null;
}

/**
 * ApartmentListing enriched with H3 geospatial indexes at all resolutions (r0-r10).
 * Used for efficient spatial queries, aggregations, and hexagonal heatmap visualization.
 * All resolutions are calculated at write-time by the scraper.
 *
 * H3 Resolution Guide for Real Estate:
 * - r0-r3: Country/regional level (~1107km - 59km) - Not useful for apartments
 * - r4-r5: City level (~22km - 8km) - City-wide price trends
 * - r6-r7: District level (~3km - 1km) - Neighborhood aggregation
 * - r8-r9: Block level (~0.5km - 0.2km) - Street-level granularity ⭐ PRIMARY
 * - r10: Building level (~0.07km) - Individual building clusters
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
 * Aggregated statistics for a hexagonal region.
 * Replaces flight count with price statistics.
 */
export interface HexPriceStats {
  /** H3 index of the hexagon */
  h3Index: H3Index;

  /** Time bucket (Unix timestamp, rounded to minute/hour/day) */
  timeBucket: number;

  /** Number of active listings in this hex */
  listingCount: number;

  /** Average price per square meter in euros */
  avgPricePerSqm: number;

  /** Median price per square meter in euros */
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
}

/**
 * Latest listing information for a specific property ID.
 * Similar to latest_flight_positions, tracks the most recent state.
 */
export interface LatestListing {
  /** Unique property identifier */
  id: string;

  /** Last time this listing was seen (Unix timestamp) */
  lastSeen: number;

  /** Latest price */
  latestPrice: number;

  /** Latest unencumbered price */
  latestUnencumberedPrice: number | null;

  /** Current status */
  latestStatus: ListingStatus;

  /** Latitude */
  latitude: number;

  /** Longitude */
  longitude: number;

  /** Number of times this listing was scraped */
  scrapedCount: number;

  /** First time this listing appeared */
  firstSeen: number;

  /** Days on market (calculated from firstSeen to lastSeen) */
  daysOnMarket: number;
}

/**
 * Price change event tracking.
 * Captures when listings change price over time.
 */
export interface PriceChangeEvent {
  /** Listing ID */
  id: string;

  /** Timestamp of price change */
  timestamp: number;

  /** Previous price */
  oldPrice: number;

  /** New price */
  newPrice: number;

  /** Price change in euros (negative = price drop) */
  priceChange: number;

  /** Percentage change */
  percentChange: number;

  /** H3 index at resolution 8 for spatial queries */
  h3_res8: H3Index;
}
```

## ClickHouse Schema Design

### Primary Table

```sql
CREATE TABLE IF NOT EXISTS apartment_listings (
    -- Identity
    id String,
    scraped_at DateTime,
    source LowCardinality(String),
    status LowCardinality(String),

    -- Location
    latitude Float64,
    longitude Float64,
    street String,
    city LowCardinality(String),
    postal_code LowCardinality(String),
    district LowCardinality(String),

    -- Pricing
    price UInt32,
    unencumbered_price Nullable(UInt32),
    price_per_sqm UInt32,
    monthly_fee Nullable(UInt16),

    -- Property Details
    size Float32,
    size_lot Nullable(Float32),
    rooms UInt8,
    room_configuration String,
    property_type LowCardinality(String),
    floor Nullable(Int8),
    total_floors Nullable(UInt8),

    -- Building
    year_built Nullable(UInt16),
    energy_class LowCardinality(String),
    condition LowCardinality(String),
    has_elevator Nullable(UInt8),
    has_balcony Nullable(UInt8),
    has_sauna Nullable(UInt8),

    -- Metadata
    url String,
    description Nullable(String),
    published_at Nullable(DateTime),
    modified_at Nullable(DateTime),

    -- H3 Geospatial Indexes
    h3_res0 String,
    h3_res1 String,
    h3_res2 String,
    h3_res3 String,
    h3_res4 String,
    h3_res5 String,
    h3_res6 String,
    h3_res7 String,
    h3_res8 String,
    h3_res9 String,
    h3_res10 String

) ENGINE = MergeTree()
PARTITION BY toYYYYMM(scraped_at)
ORDER BY (id, scraped_at);
```

### Materialized Views

```sql
-- Latest listing state (replaces latest_flight_positions)
CREATE TABLE IF NOT EXISTS latest_listings (
    id String,
    last_seen DateTime,
    latest_price UInt32,
    latest_unencumbered_price Nullable(UInt32),
    latest_status LowCardinality(String),
    latitude Float64,
    longitude Float64,
    scraped_count UInt32,
    first_seen DateTime,
    days_on_market UInt16
) ENGINE = AggregatingMergeTree()
ORDER BY id;

-- Price statistics per hex per day at resolution 8
CREATE TABLE IF NOT EXISTS price_per_hex_per_day_r8 (
    h3_res8 String,
    day Date,
    listing_count AggregateFunction(uniq, String),
    avg_price_per_sqm AggregateFunction(avg, UInt32),
    median_price_per_sqm AggregateFunction(quantile(0.5), UInt32),
    min_price_per_sqm AggregateFunction(min, UInt32),
    max_price_per_sqm AggregateFunction(max, UInt32)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res8, day);
```

## Key Differences from Flight Data Model

| Aspect | Flight Model | Apartment Model |
|--------|--------------|-----------------|
| **Primary Entity** | Aircraft (icao24) | Property (id) |
| **Movement** | Continuous (every minute) | Static location |
| **Time Dimension** | Real-time updates | Daily/weekly snapshots |
| **Key Metric** | Aircraft count | Price per m² |
| **Temporal Pattern** | Flight density over time | Price changes over time |
| **Primary Resolution** | r8 (~0.5km) | r8-r9 (~0.2-0.5km) |
| **Aggregation** | Count of aircraft | Avg/median price stats |
| **Update Frequency** | Every 30-60 seconds | Daily scrapes |

## Implementation Considerations

### Essential Fields for Map Visualization
- `latitude`, `longitude` - Required for H3 indexing
- `price_per_sqm` - Primary heatmap metric
- `h3_res8`, `h3_res9` - Optimal resolutions for city-level view
- `status` - Filter active vs. sold listings

### Price Calculation Priority
1. Use `unencumberedPrice` if available
2. Fallback to `price` if `unencumberedPrice` is null
3. Calculate `pricePerSqm = price / size`
4. Handle edge cases: skip listings with price = 0 or size = 0

### Coordinate Handling
- ~95% of listings have coordinates
- ~5% missing coordinates (new developments)
- **Fallback strategy**: Use postal code centroid for missing coordinates
- **Alternative**: Geocode `street + city + postalCode` using Nominatim

### Temporal Analysis
- Track `scrapedAt` for every snapshot
- Calculate `daysOnMarket = lastSeen - firstSeen`
- Detect price changes by comparing consecutive snapshots
- Mark listings as "sold" when they disappear from active listings

### Data Quality
- Validate: `latitude` in range [59.5, 61.0] (Helsinki region)
- Validate: `longitude` in range [24.0, 26.0] (Helsinki region)
- Filter: Remove listings with `price_per_sqm < 1000` or `> 20000` (outliers)
- Normalize: Convert formatted strings ("1 200 000 €") to integers

## Migration Path

1. **Phase 1**: Create new types in `packages/map-shared/src/apartment-types.ts`
2. **Phase 2**: Update scraper to fetch Oikotie instead of OpenSky
3. **Phase 3**: Create new ClickHouse schema alongside existing flight tables
4. **Phase 4**: Update GraphQL schema and resolvers
5. **Phase 5**: Modify frontend to display price heatmap instead of flight density
6. **Phase 6**: Remove old flight-related code

## GraphQL Schema Preview

```graphql
type ApartmentListing {
  id: ID!
  scrapedAt: DateTime!
  latitude: Float!
  longitude: Float!
  price: Int!
  unencumberedPrice: Int
  pricePerSqm: Int!
  size: Float!
  rooms: Int!
  roomConfiguration: String!
  street: String!
  city: String!
  postalCode: String!
  status: ListingStatus!
}

enum ListingStatus {
  ACTIVE
  SOLD
  REMOVED
  PRICE_CHANGED
}

type HexPriceStats {
  h3Index: String!
  timeBucket: DateTime!
  listingCount: Int!
  avgPricePerSqm: Float!
  medianPricePerSqm: Float!
  minPricePerSqm: Float!
  maxPricePerSqm: Float!
}

type Query {
  latestApartments(bbox: [Float!]!, status: ListingStatus): [ApartmentListing!]!
  hexPriceGrid(resolution: Int!, bbox: [Float!]!, from: DateTime, to: DateTime): [HexPriceStats!]!
  apartmentById(id: ID!): ApartmentListing
  priceHistory(id: ID!): [PriceChangeEvent!]!
}
```
