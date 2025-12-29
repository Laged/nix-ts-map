# Migration Guide: Flight Tracking → Apartment Price Tracker

## Data Model Mapping

This document shows the direct mapping between the flight tracking data model and the new apartment listing data model.

### Type-to-Type Mapping

| Flight Model | Apartment Model | Notes |
|--------------|-----------------|-------|
| `FlightEvent` | `ApartmentListing` | Core entity interface |
| `FlightEventWithH3` | `ApartmentListingWithH3` | Entity + H3 indexes |
| N/A | `HexPriceStats` | Replaces flight count with price stats |
| N/A | `LatestListing` | Similar to `latest_flight_positions` |
| N/A | `PriceChangeEvent` | New: tracks price changes over time |
| `DataSource` | `DataSource` | Updated values: 'oikotie' instead of 'opensky' |

### Field-by-Field Comparison

#### Identity & Temporal

| Flight Field | Apartment Field | Transformation |
|--------------|-----------------|----------------|
| `icao24: string` | `id: string` | Aircraft ID → Property ID |
| `timestamp: number` | `scrapedAt: number` | Event time → Scrape time |
| `source: DataSource` | `source: DataSource` | Same concept, different sources |
| N/A | `status: ListingStatus` | New: 'active' \| 'sold' \| 'removed' |

#### Geospatial (Same Structure)

| Flight Field | Apartment Field | Notes |
|--------------|-----------------|-------|
| `latitude: number` | `latitude: number` | ✅ Same |
| `longitude: number` | `longitude: number` | ✅ Same |
| `h3_res0` through `h3_res10` | `h3_res0` through `h3_res10` | ✅ Same H3 indexing |

#### Primary Metrics

| Flight Metric | Apartment Metric | Notes |
|---------------|------------------|-------|
| `altitude: number` | `price: number` | Vertical position → Price in euros |
| `groundSpeed: number` | `pricePerSqm: number` | Speed → Price/m² |
| `heading: number` | `rooms: number` | Direction → Room count |
| `verticalRate: number` | N/A | Not applicable |

#### New Fields (No Flight Equivalent)

```typescript
// Location details
street: string
city: string
postalCode: string
district: string | null

// Pricing
unencumberedPrice: number | null
monthlyFee: number | null

// Property details
size: number
sizeLot: number | null
roomConfiguration: string
propertyType: PropertyType
floor: number | null
totalFloors: number | null

// Building characteristics
yearBuilt: number | null
energyClass: string | null
condition: string | null
hasElevator: boolean | null
hasBalcony: boolean | null
hasSauna: boolean | null

// Metadata
url: string
description: string | null
publishedAt: number | null
modifiedAt: number | null
```

## Database Schema Comparison

### ClickHouse Tables

#### Before: Flight Events
```sql
CREATE TABLE flight_events (
    icao24 String,
    timestamp DateTime,
    latitude Float64,
    longitude Float64,
    altitude Float64,
    heading Float64,
    groundSpeed Float64,
    verticalRate Float64,
    source LowCardinality(String),
    h3_res0 String,
    -- ... h3_res1 through h3_res10
) ENGINE = MergeTree()
PARTITION BY toYYYYMM(timestamp)
ORDER BY (icao24, timestamp);
```

#### After: Apartment Listings
```sql
CREATE TABLE apartment_listings (
    id String,
    scraped_at DateTime,
    source LowCardinality(String),
    status LowCardinality(String),

    -- Geospatial (same structure)
    latitude Float64,
    longitude Float64,

    -- Location
    street String,
    city LowCardinality(String),
    postal_code LowCardinality(String),
    district LowCardinality(String),

    -- Pricing (replaces flight metrics)
    price UInt32,
    unencumbered_price Nullable(UInt32),
    price_per_sqm UInt32,
    monthly_fee Nullable(UInt16),

    -- Property details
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

    -- H3 indexes (same structure)
    h3_res0 String,
    -- ... h3_res1 through h3_res10

) ENGINE = MergeTree()
PARTITION BY toYYYYMM(scraped_at)
ORDER BY (id, scraped_at);
```

### Materialized Views

#### Before: Latest Flight Positions
```sql
CREATE TABLE latest_flight_positions (
    icao24 String,
    last_seen DateTime,
    latest_lat Float64,
    latest_lon Float64,
    latest_alt Float64
) ENGINE = AggregatingMergeTree()
ORDER BY icao24;
```

#### After: Latest Listings
```sql
CREATE TABLE latest_listings (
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
```

#### Before: Flights Per Hex Per Minute
```sql
CREATE TABLE flights_per_hex_per_minute_r8 (
    h3_res8 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res8, minute);
```

#### After: Price Per Hex Per Day
```sql
CREATE TABLE price_per_hex_per_day_r8 (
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

## GraphQL Schema Migration

### Before: Flight Queries
```graphql
type Query {
  latestAircraftPositions(bbox: [Float!]!, since: DateTime): [AircraftPosition!]!
  hexGrid(resolution: Int!, bbox: [Float!]!, from: DateTime, to: DateTime): [HexFlightCount!]!
}

type AircraftPosition {
  icao24: String!
  latitude: Float!
  longitude: Float!
  altitude: Float!
  lastSeen: DateTime!
}

type HexFlightCount {
  h3Index: String!
  timestamp: DateTime!
  aircraftCount: Int!
}
```

### After: Apartment Queries
```graphql
type Query {
  latestApartments(bbox: [Float!]!, status: ListingStatus): [ApartmentListing!]!
  hexPriceGrid(resolution: Int!, bbox: [Float!]!, from: DateTime, to: DateTime): [HexPriceStats!]!
  apartmentById(id: ID!): ApartmentListing
  priceHistory(id: ID!): [PriceChangeEvent!]!
}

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
  street: String!
  city: String!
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
```

## Scraper Migration

### Before: OpenSky Network Scraper
```typescript
// Fetch from /api/states/all
const response = await fetch('https://opensky-network.org/api/states/all');
const data = await response.json();

// Transform to FlightEvent
const events: FlightEvent[] = data.states.map(state => ({
  icao24: state[0],
  timestamp: state[3] || Math.floor(Date.now() / 1000),
  latitude: state[6],
  longitude: state[5],
  altitude: state[7] || 0,
  heading: state[10] || 0,
  groundSpeed: state[9] || 0,
  verticalRate: state[11] || 0,
  source: 'opensky'
}));
```

### After: Oikotie Scraper
```typescript
// Fetch from /api/cards
const params = new URLSearchParams({
  cardType: '100', // For sale
  locations: JSON.stringify([[64, 6, "Helsinki"]]),
  limit: '24',
  offset: offset.toString()
});

const response = await fetch(
  `https://asunnot.oikotie.fi/api/cards?${params}`,
  {
    headers: {
      'User-Agent': 'Mozilla/5.0...',
      'Referer': 'https://asunnot.oikotie.fi/myytavat-asunnot/helsinki'
    }
  }
);

const data: OikotieResponse = await response.json();

// Transform to ApartmentListing
const listings: ApartmentListing[] = data.cards.map(card => {
  const price = cleanPrice(card.unencumberedPrice) || cleanPrice(card.price);
  return {
    id: card.id.toString(),
    scrapedAt: Math.floor(Date.now() / 1000),
    source: 'oikotie',
    status: 'active',
    latitude: card.coordinates.latitude,
    longitude: card.coordinates.longitude,
    price: price,
    unencumberedPrice: cleanPrice(card.unencumberedPrice),
    pricePerSqm: Math.round(price / card.livingArea),
    size: card.livingArea,
    rooms: card.roomCount,
    // ... more fields
  };
});
```

## Frontend Heatmap Migration

### Before: Flight Density
```typescript
// Color based on aircraft count
const colorScale = scaleQuantize()
  .domain([0, maxAircraftCount])
  .range(colorbrewer.YlOrRd[9]);

<HexagonLayer
  data={hexData}
  getElevation={d => d.aircraftCount}
  getFillColor={d => colorScale(d.aircraftCount)}
/>
```

### After: Price Heatmap
```typescript
// Color based on price per sqm
const colorScale = scaleQuantize()
  .domain([3000, 10000]) // €/m² range for Helsinki
  .range(colorbrewer.RdYlGn[9].reverse()); // Red = expensive, Green = cheap

<HexagonLayer
  data={hexData}
  getElevation={d => d.avgPricePerSqm / 100} // Scale for 3D view
  getFillColor={d => colorScale(d.avgPricePerSqm)}
  pickable={true}
  onHover={info => showTooltip(info.object)} // Show price stats
/>
```

## Key Differences Summary

### Temporal Patterns
- **Flight**: Real-time updates every 30-60 seconds, continuous movement
- **Apartment**: Daily snapshots, static locations, weekly price changes

### Update Frequency
- **Flight**: High frequency (every minute), massive data volume
- **Apartment**: Low frequency (daily scrape), manageable data volume

### Primary Metrics
- **Flight**: Count of aircraft in area
- **Apartment**: Average/median price per m²

### Visualization Focus
- **Flight**: Density heatmap, flight paths, real-time animation
- **Apartment**: Price heatmap, price trends, market boundaries

### H3 Resolution
- **Flight**: r8 (~0.5km) primary, updates every minute
- **Apartment**: r8-r9 (~0.2-0.5km) primary, updates daily

### Data Volume Estimate
- **Flight**: ~50,000 events/minute globally, ~500/minute for Helsinki
- **Apartment**: ~2,000-5,000 active listings in Helsinki, scraped once daily

## Migration Checklist

- [ ] Create `apartment-types.ts` with new interfaces
- [ ] Update `map-shared/src/index.ts` to export apartment types
- [ ] Create new ClickHouse schema in `db/init-apartment-db.sql`
- [ ] Update scraper to fetch from Oikotie instead of OpenSky
- [ ] Implement price parsing and H3 indexing in scraper
- [ ] Create new GraphQL schema for apartments
- [ ] Update resolvers to query apartment tables
- [ ] Modify frontend to display price heatmap
- [ ] Update color scales and legends for price ranges
- [ ] Add tooltip with apartment details
- [ ] Implement price change tracking
- [ ] Add temporal filters (active vs sold listings)
- [ ] Remove flight-specific code
- [ ] Update documentation and README
