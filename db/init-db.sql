-- Initialize ClickHouse database schema
-- This script creates all tables and materialized views

-- Initial schema for flight_events table
-- This table stores point-in-time snapshots of flight positions and states
CREATE TABLE IF NOT EXISTS flight_events (
    -- Core flight data
    icao24 String,
    timestamp DateTime,
    latitude Float64,
    longitude Float64,
    altitude Float64,
    heading Float64,
    groundSpeed Float64,
    verticalRate Float64,

    -- Metadata
    source LowCardinality(String), -- Good for repeated strings

    -- H3 geospatial indexes at all resolutions (r0-r10)
    -- All resolutions are calculated at write-time by the scraper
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
PARTITION BY toYYYYMM(timestamp) -- Partition by month for efficient time-based queries
ORDER BY (icao24, timestamp); -- The primary index, crucial for performance

-- Latest Flight Position View
-- Provides the most recent position for every aircraft
CREATE TABLE IF NOT EXISTS latest_flight_positions (
    icao24 String,
    last_seen DateTime,
    latest_lat Float64,
    latest_lon Float64,
    latest_alt Float64
) ENGINE = AggregatingMergeTree()
ORDER BY icao24;

CREATE MATERIALIZED VIEW IF NOT EXISTS latest_flight_position_mv 
TO latest_flight_positions 
AS
SELECT
    icao24,
    max(timestamp) as last_seen,
    argMax(latitude, timestamp) as latest_lat,
    argMax(longitude, timestamp) as latest_lon,
    argMax(altitude, timestamp) as latest_alt
FROM flight_events
WHERE h3_res6 != '' -- Only process events with H3 indexes
GROUP BY icao24;

-- Flights Per Hex Per Minute View (legacy, using r8)
-- Aggregates flight counts per H3 hexagon per minute
CREATE TABLE IF NOT EXISTS flights_per_hex_per_minute (
    h3_res8 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res8, minute);

CREATE MATERIALIZED VIEW IF NOT EXISTS flights_per_hex_per_minute_mv 
TO flights_per_hex_per_minute 
AS
SELECT
    h3_res8,
    toStartOfMinute(timestamp) AS minute,
    uniqState(icao24) as aircraft_count
FROM flight_events
WHERE h3_res8 != '' -- Only process events with H3 indexes
GROUP BY h3_res8, minute;

-- Materialized views for multiple H3 resolutions (r0-r10)
-- These views aggregate flight counts per hexagon per minute at different resolutions
-- Data is aggregated at write-time, so queries are fast

-- Resolution 0 (coarsest)
CREATE TABLE IF NOT EXISTS flights_per_hex_per_minute_r0 (
    h3_res0 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res0, minute);

CREATE MATERIALIZED VIEW IF NOT EXISTS flights_per_hex_per_minute_r0_mv 
TO flights_per_hex_per_minute_r0 
AS
SELECT
    h3_res0,
    toStartOfMinute(timestamp) AS minute,
    uniqState(icao24) as aircraft_count
FROM flight_events
WHERE h3_res0 != '' AND h3_res0 != 'test'
GROUP BY h3_res0, minute;

-- Resolution 1
CREATE TABLE IF NOT EXISTS flights_per_hex_per_minute_r1 (
    h3_res1 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res1, minute);

CREATE MATERIALIZED VIEW IF NOT EXISTS flights_per_hex_per_minute_r1_mv 
TO flights_per_hex_per_minute_r1 
AS
SELECT
    h3_res1,
    toStartOfMinute(timestamp) AS minute,
    uniqState(icao24) as aircraft_count
FROM flight_events
WHERE h3_res1 != '' AND h3_res1 != 'test'
GROUP BY h3_res1, minute;

-- Resolution 2
CREATE TABLE IF NOT EXISTS flights_per_hex_per_minute_r2 (
    h3_res2 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res2, minute);

CREATE MATERIALIZED VIEW IF NOT EXISTS flights_per_hex_per_minute_r2_mv 
TO flights_per_hex_per_minute_r2 
AS
SELECT
    h3_res2,
    toStartOfMinute(timestamp) AS minute,
    uniqState(icao24) as aircraft_count
FROM flight_events
WHERE h3_res2 != '' AND h3_res2 != 'test'
GROUP BY h3_res2, minute;

-- Resolution 3
CREATE TABLE IF NOT EXISTS flights_per_hex_per_minute_r3 (
    h3_res3 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res3, minute);

CREATE MATERIALIZED VIEW IF NOT EXISTS flights_per_hex_per_minute_r3_mv 
TO flights_per_hex_per_minute_r3 
AS
SELECT
    h3_res3,
    toStartOfMinute(timestamp) AS minute,
    uniqState(icao24) as aircraft_count
FROM flight_events
WHERE h3_res3 != '' AND h3_res3 != 'test'
GROUP BY h3_res3, minute;

-- Resolution 4
CREATE TABLE IF NOT EXISTS flights_per_hex_per_minute_r4 (
    h3_res4 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res4, minute);

CREATE MATERIALIZED VIEW IF NOT EXISTS flights_per_hex_per_minute_r4_mv 
TO flights_per_hex_per_minute_r4 
AS
SELECT
    h3_res4,
    toStartOfMinute(timestamp) AS minute,
    uniqState(icao24) as aircraft_count
FROM flight_events
WHERE h3_res4 != '' AND h3_res4 != 'test'
GROUP BY h3_res4, minute;

-- Resolution 5
CREATE TABLE IF NOT EXISTS flights_per_hex_per_minute_r5 (
    h3_res5 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res5, minute);

CREATE MATERIALIZED VIEW IF NOT EXISTS flights_per_hex_per_minute_r5_mv 
TO flights_per_hex_per_minute_r5 
AS
SELECT
    h3_res5,
    toStartOfMinute(timestamp) AS minute,
    uniqState(icao24) as aircraft_count
FROM flight_events
WHERE h3_res5 != '' AND h3_res5 != 'test'
GROUP BY h3_res5, minute;

-- Resolution 6
CREATE TABLE IF NOT EXISTS flights_per_hex_per_minute_r6 (
    h3_res6 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res6, minute);

CREATE MATERIALIZED VIEW IF NOT EXISTS flights_per_hex_per_minute_r6_mv 
TO flights_per_hex_per_minute_r6 
AS
SELECT
    h3_res6,
    toStartOfMinute(timestamp) AS minute,
    uniqState(icao24) as aircraft_count
FROM flight_events
WHERE h3_res6 != '' AND h3_res6 != 'test'
GROUP BY h3_res6, minute;

-- Resolution 7
CREATE TABLE IF NOT EXISTS flights_per_hex_per_minute_r7 (
    h3_res7 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res7, minute);

CREATE MATERIALIZED VIEW IF NOT EXISTS flights_per_hex_per_minute_r7_mv 
TO flights_per_hex_per_minute_r7 
AS
SELECT
    h3_res7,
    toStartOfMinute(timestamp) AS minute,
    uniqState(icao24) as aircraft_count
FROM flight_events
WHERE h3_res7 != '' AND h3_res7 != 'test'
GROUP BY h3_res7, minute;

-- Resolution 8
CREATE TABLE IF NOT EXISTS flights_per_hex_per_minute_r8 (
    h3_res8 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res8, minute);

CREATE MATERIALIZED VIEW IF NOT EXISTS flights_per_hex_per_minute_r8_mv 
TO flights_per_hex_per_minute_r8 
AS
SELECT
    h3_res8,
    toStartOfMinute(timestamp) AS minute,
    uniqState(icao24) as aircraft_count
FROM flight_events
WHERE h3_res8 != '' AND h3_res8 != 'test'
GROUP BY h3_res8, minute;

-- Resolution 9
CREATE TABLE IF NOT EXISTS flights_per_hex_per_minute_r9 (
    h3_res9 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res9, minute);

CREATE MATERIALIZED VIEW IF NOT EXISTS flights_per_hex_per_minute_r9_mv 
TO flights_per_hex_per_minute_r9 
AS
SELECT
    h3_res9,
    toStartOfMinute(timestamp) AS minute,
    uniqState(icao24) as aircraft_count
FROM flight_events
WHERE h3_res9 != '' AND h3_res9 != 'test'
GROUP BY h3_res9, minute;

-- Resolution 10
CREATE TABLE IF NOT EXISTS flights_per_hex_per_minute_r10 (
    h3_res10 String,
    minute DateTime,
    aircraft_count AggregateFunction(uniq, String)
) ENGINE = AggregatingMergeTree()
ORDER BY (h3_res10, minute);

CREATE MATERIALIZED VIEW IF NOT EXISTS flights_per_hex_per_minute_r10_mv 
TO flights_per_hex_per_minute_r10 
AS
SELECT
    h3_res10,
    toStartOfMinute(timestamp) AS minute,
    uniqState(icao24) as aircraft_count
FROM flight_events
WHERE h3_res10 != '' AND h3_res10 != 'test'
GROUP BY h3_res10, minute;

-- ============================================================================
-- APARTMENT LISTINGS SCHEMA FOR CLICKHOUSE
-- ============================================================================
-- This schema stores apartment listing data from Oikotie with H3 geospatial indexing
-- Following the same patterns as flight_events for consistency and performance
--
-- Author: Database Architect Agent
-- Date: 2025-12-28
-- ============================================================================

-- ============================================================================
-- TABLE 1: apartment_listings (Main Data Table)
-- ============================================================================
-- This table stores all apartment listing data with full H3 indexing
-- Similar to flight_events, but for real estate data instead of flight tracking
CREATE TABLE IF NOT EXISTS apartment_listings (
    -- Core listing identifiers
    listing_id String,                  -- Unique listing ID from Oikotie
    first_seen DateTime DEFAULT now(),  -- When listing was first scraped
    last_updated DateTime DEFAULT now(), -- Last time listing was updated

    -- Property details
    price UInt64,                       -- Price in EUR (no decimals needed)
    price_per_m2 Float64,               -- Calculated: price / size_m2
    size_m2 Float64,                    -- Size in square meters
    rooms Float64,                      -- Number of rooms (e.g., 2.5 for 2h+k)

    -- Location data
    address String,
    postal_code String,
    city LowCardinality(String),        -- Good for repeated city names
    latitude Float64,
    longitude Float64,

    -- Building characteristics
    building_type LowCardinality(String), -- e.g., "apartment", "row_house", "detached"
    year_built UInt16,                    -- Construction year
    condition LowCardinality(String),     -- e.g., "excellent", "good", "renovated"
    floor UInt8,                          -- Floor number (0-255)
    total_floors UInt8,                   -- Total floors in building

    -- Additional features
    has_balcony Boolean,
    has_elevator Boolean,
    has_sauna Boolean,
    has_parking Boolean,

    -- Metadata
    source LowCardinality(String) DEFAULT 'oikotie',  -- Data source
    scrape_timestamp DateTime DEFAULT now(),          -- When data was scraped
    listing_url String,                               -- Original listing URL

    -- H3 geospatial indexes at all resolutions (r0-r10)
    -- All resolutions are calculated at write-time by the scraper
    -- This enables efficient queries at any zoom level
    h3_res0 String,   -- ~4,250 km edge  (global overview)
    h3_res1 String,   -- ~600 km edge    (country level)
    h3_res2 String,   -- ~90 km edge     (large regions)
    h3_res3 String,   -- ~12 km edge     (metropolitan areas)
    h3_res4 String,   -- ~2 km edge      (city districts)
    h3_res5 String,   -- ~280 m edge     (neighborhoods)
    h3_res6 String,   -- ~40 m edge      (street blocks)
    h3_res7 String,   -- ~6 m edge       (individual buildings)
    h3_res8 String,   -- ~0.9 m edge     (very precise)
    h3_res9 String,   -- ~13 cm edge     (sub-building)
    h3_res10 String   -- ~2 cm edge      (highest precision)

) ENGINE = ReplacingMergeTree(last_updated)  -- ReplacingMergeTree for automatic deduplication
PARTITION BY toYYYYMM(first_seen)            -- Partition by month for time-based queries
ORDER BY (listing_id, last_updated);         -- Primary index for efficient lookups

-- ============================================================================
-- TABLE 2: latest_apartment_prices (Current Listing Prices)
-- ============================================================================
-- Provides the most recent price and details for every active listing
-- Similar to latest_flight_positions but for apartments
CREATE TABLE IF NOT EXISTS latest_apartment_prices (
    listing_id String,
    last_updated DateTime,
    current_price UInt64,
    current_price_per_m2 Float64,
    size_m2 Float64,
    rooms Float64,
    latitude Float64,
    longitude Float64,
    h3_res6 String  -- Store medium-resolution hex for quick lookups
) ENGINE = AggregatingMergeTree()
ORDER BY listing_id;

CREATE MATERIALIZED VIEW IF NOT EXISTS latest_apartment_prices_mv
TO latest_apartment_prices
AS
SELECT
    apartment_listings.listing_id as listing_id,
    max(apartment_listings.last_updated) as last_updated,
    argMax(apartment_listings.price, apartment_listings.last_updated) as current_price,
    argMax(apartment_listings.price_per_m2, apartment_listings.last_updated) as current_price_per_m2,
    argMax(apartment_listings.size_m2, apartment_listings.last_updated) as size_m2,
    argMax(apartment_listings.rooms, apartment_listings.last_updated) as rooms,
    argMax(apartment_listings.latitude, apartment_listings.last_updated) as latitude,
    argMax(apartment_listings.longitude, apartment_listings.last_updated) as longitude,
    argMax(apartment_listings.h3_res6, apartment_listings.last_updated) as h3_res6
FROM apartment_listings
WHERE apartment_listings.h3_res6 != '' AND apartment_listings.h3_res6 != 'test'
GROUP BY apartment_listings.listing_id;

-- ============================================================================
-- TABLE 3: price_history (Price Change Tracking)
-- ============================================================================
-- Tracks price changes over time for each listing
-- Useful for analyzing market trends and price volatility
CREATE TABLE IF NOT EXISTS price_history (
    listing_id String,
    changed_at DateTime,
    old_price UInt64,
    new_price UInt64,
    price_change_pct Float64,  -- Percentage change
    days_since_last_change UInt32
) ENGINE = MergeTree()
PARTITION BY toYYYYMM(changed_at)
ORDER BY (listing_id, changed_at);

-- ============================================================================
-- MATERIALIZED VIEWS: apartments_per_hex_rN
-- ============================================================================
-- These views aggregate apartment counts per H3 hexagon at different resolutions
-- Unlike flight data (which uses per-minute aggregation), apartments are cumulative
-- We track total count, avg price, avg price per m2, avg size at each resolution

-- Resolution 0 (coarsest - global overview)
CREATE TABLE IF NOT EXISTS apartments_per_hex_r0 (
    h3_res0 String,
    apartment_count AggregateFunction(count, String),
    avg_price AggregateFunction(avg, UInt64),
    avg_price_per_m2 AggregateFunction(avg, Float64),
    avg_size_m2 AggregateFunction(avg, Float64),
    avg_rooms AggregateFunction(avg, Float64)
) ENGINE = AggregatingMergeTree()
ORDER BY h3_res0;

CREATE MATERIALIZED VIEW IF NOT EXISTS apartments_per_hex_r0_mv
TO apartments_per_hex_r0
AS
SELECT
    h3_res0,
    countState(listing_id) as apartment_count,
    avgState(price) as avg_price,
    avgState(price_per_m2) as avg_price_per_m2,
    avgState(size_m2) as avg_size_m2,
    avgState(rooms) as avg_rooms
FROM apartment_listings
WHERE h3_res0 != '' AND h3_res0 != 'test'
GROUP BY h3_res0;

-- Resolution 1 (country level)
CREATE TABLE IF NOT EXISTS apartments_per_hex_r1 (
    h3_res1 String,
    apartment_count AggregateFunction(count, String),
    avg_price AggregateFunction(avg, UInt64),
    avg_price_per_m2 AggregateFunction(avg, Float64),
    avg_size_m2 AggregateFunction(avg, Float64),
    avg_rooms AggregateFunction(avg, Float64)
) ENGINE = AggregatingMergeTree()
ORDER BY h3_res1;

CREATE MATERIALIZED VIEW IF NOT EXISTS apartments_per_hex_r1_mv
TO apartments_per_hex_r1
AS
SELECT
    h3_res1,
    countState(listing_id) as apartment_count,
    avgState(price) as avg_price,
    avgState(price_per_m2) as avg_price_per_m2,
    avgState(size_m2) as avg_size_m2,
    avgState(rooms) as avg_rooms
FROM apartment_listings
WHERE h3_res1 != '' AND h3_res1 != 'test'
GROUP BY h3_res1;

-- Resolution 2 (large regions)
CREATE TABLE IF NOT EXISTS apartments_per_hex_r2 (
    h3_res2 String,
    apartment_count AggregateFunction(count, String),
    avg_price AggregateFunction(avg, UInt64),
    avg_price_per_m2 AggregateFunction(avg, Float64),
    avg_size_m2 AggregateFunction(avg, Float64),
    avg_rooms AggregateFunction(avg, Float64)
) ENGINE = AggregatingMergeTree()
ORDER BY h3_res2;

CREATE MATERIALIZED VIEW IF NOT EXISTS apartments_per_hex_r2_mv
TO apartments_per_hex_r2
AS
SELECT
    h3_res2,
    countState(listing_id) as apartment_count,
    avgState(price) as avg_price,
    avgState(price_per_m2) as avg_price_per_m2,
    avgState(size_m2) as avg_size_m2,
    avgState(rooms) as avg_rooms
FROM apartment_listings
WHERE h3_res2 != '' AND h3_res2 != 'test'
GROUP BY h3_res2;

-- Resolution 3 (metropolitan areas)
CREATE TABLE IF NOT EXISTS apartments_per_hex_r3 (
    h3_res3 String,
    apartment_count AggregateFunction(count, String),
    avg_price AggregateFunction(avg, UInt64),
    avg_price_per_m2 AggregateFunction(avg, Float64),
    avg_size_m2 AggregateFunction(avg, Float64),
    avg_rooms AggregateFunction(avg, Float64)
) ENGINE = AggregatingMergeTree()
ORDER BY h3_res3;

CREATE MATERIALIZED VIEW IF NOT EXISTS apartments_per_hex_r3_mv
TO apartments_per_hex_r3
AS
SELECT
    h3_res3,
    countState(listing_id) as apartment_count,
    avgState(price) as avg_price,
    avgState(price_per_m2) as avg_price_per_m2,
    avgState(size_m2) as avg_size_m2,
    avgState(rooms) as avg_rooms
FROM apartment_listings
WHERE h3_res3 != '' AND h3_res3 != 'test'
GROUP BY h3_res3;

-- Resolution 4 (city districts)
CREATE TABLE IF NOT EXISTS apartments_per_hex_r4 (
    h3_res4 String,
    apartment_count AggregateFunction(count, String),
    avg_price AggregateFunction(avg, UInt64),
    avg_price_per_m2 AggregateFunction(avg, Float64),
    avg_size_m2 AggregateFunction(avg, Float64),
    avg_rooms AggregateFunction(avg, Float64)
) ENGINE = AggregatingMergeTree()
ORDER BY h3_res4;

CREATE MATERIALIZED VIEW IF NOT EXISTS apartments_per_hex_r4_mv
TO apartments_per_hex_r4
AS
SELECT
    h3_res4,
    countState(listing_id) as apartment_count,
    avgState(price) as avg_price,
    avgState(price_per_m2) as avg_price_per_m2,
    avgState(size_m2) as avg_size_m2,
    avgState(rooms) as avg_rooms
FROM apartment_listings
WHERE h3_res4 != '' AND h3_res4 != 'test'
GROUP BY h3_res4;

-- Resolution 5 (neighborhoods)
CREATE TABLE IF NOT EXISTS apartments_per_hex_r5 (
    h3_res5 String,
    apartment_count AggregateFunction(count, String),
    avg_price AggregateFunction(avg, UInt64),
    avg_price_per_m2 AggregateFunction(avg, Float64),
    avg_size_m2 AggregateFunction(avg, Float64),
    avg_rooms AggregateFunction(avg, Float64)
) ENGINE = AggregatingMergeTree()
ORDER BY h3_res5;

CREATE MATERIALIZED VIEW IF NOT EXISTS apartments_per_hex_r5_mv
TO apartments_per_hex_r5
AS
SELECT
    h3_res5,
    countState(listing_id) as apartment_count,
    avgState(price) as avg_price,
    avgState(price_per_m2) as avg_price_per_m2,
    avgState(size_m2) as avg_size_m2,
    avgState(rooms) as avg_rooms
FROM apartment_listings
WHERE h3_res5 != '' AND h3_res5 != 'test'
GROUP BY h3_res5;

-- Resolution 6 (street blocks) - Most commonly used for map visualization
CREATE TABLE IF NOT EXISTS apartments_per_hex_r6 (
    h3_res6 String,
    apartment_count AggregateFunction(count, String),
    avg_price AggregateFunction(avg, UInt64),
    avg_price_per_m2 AggregateFunction(avg, Float64),
    avg_size_m2 AggregateFunction(avg, Float64),
    avg_rooms AggregateFunction(avg, Float64)
) ENGINE = AggregatingMergeTree()
ORDER BY h3_res6;

CREATE MATERIALIZED VIEW IF NOT EXISTS apartments_per_hex_r6_mv
TO apartments_per_hex_r6
AS
SELECT
    h3_res6,
    countState(listing_id) as apartment_count,
    avgState(price) as avg_price,
    avgState(price_per_m2) as avg_price_per_m2,
    avgState(size_m2) as avg_size_m2,
    avgState(rooms) as avg_rooms
FROM apartment_listings
WHERE h3_res6 != '' AND h3_res6 != 'test'
GROUP BY h3_res6;

-- Resolution 7 (individual buildings)
CREATE TABLE IF NOT EXISTS apartments_per_hex_r7 (
    h3_res7 String,
    apartment_count AggregateFunction(count, String),
    avg_price AggregateFunction(avg, UInt64),
    avg_price_per_m2 AggregateFunction(avg, Float64),
    avg_size_m2 AggregateFunction(avg, Float64),
    avg_rooms AggregateFunction(avg, Float64)
) ENGINE = AggregatingMergeTree()
ORDER BY h3_res7;

CREATE MATERIALIZED VIEW IF NOT EXISTS apartments_per_hex_r7_mv
TO apartments_per_hex_r7
AS
SELECT
    h3_res7,
    countState(listing_id) as apartment_count,
    avgState(price) as avg_price,
    avgState(price_per_m2) as avg_price_per_m2,
    avgState(size_m2) as avg_size_m2,
    avgState(rooms) as avg_rooms
FROM apartment_listings
WHERE h3_res7 != '' AND h3_res7 != 'test'
GROUP BY h3_res7;

-- Resolution 8 (very precise)
CREATE TABLE IF NOT EXISTS apartments_per_hex_r8 (
    h3_res8 String,
    apartment_count AggregateFunction(count, String),
    avg_price AggregateFunction(avg, UInt64),
    avg_price_per_m2 AggregateFunction(avg, Float64),
    avg_size_m2 AggregateFunction(avg, Float64),
    avg_rooms AggregateFunction(avg, Float64)
) ENGINE = AggregatingMergeTree()
ORDER BY h3_res8;

CREATE MATERIALIZED VIEW IF NOT EXISTS apartments_per_hex_r8_mv
TO apartments_per_hex_r8
AS
SELECT
    h3_res8,
    countState(listing_id) as apartment_count,
    avgState(price) as avg_price,
    avgState(price_per_m2) as avg_price_per_m2,
    avgState(size_m2) as avg_size_m2,
    avgState(rooms) as avg_rooms
FROM apartment_listings
WHERE h3_res8 != '' AND h3_res8 != 'test'
GROUP BY h3_res8;

-- Resolution 9 (sub-building)
CREATE TABLE IF NOT EXISTS apartments_per_hex_r9 (
    h3_res9 String,
    apartment_count AggregateFunction(count, String),
    avg_price AggregateFunction(avg, UInt64),
    avg_price_per_m2 AggregateFunction(avg, Float64),
    avg_size_m2 AggregateFunction(avg, Float64),
    avg_rooms AggregateFunction(avg, Float64)
) ENGINE = AggregatingMergeTree()
ORDER BY h3_res9;

CREATE MATERIALIZED VIEW IF NOT EXISTS apartments_per_hex_r9_mv
TO apartments_per_hex_r9
AS
SELECT
    h3_res9,
    countState(listing_id) as apartment_count,
    avgState(price) as avg_price,
    avgState(price_per_m2) as avg_price_per_m2,
    avgState(size_m2) as avg_size_m2,
    avgState(rooms) as avg_rooms
FROM apartment_listings
WHERE h3_res9 != '' AND h3_res9 != 'test'
GROUP BY h3_res9;

-- Resolution 10 (highest precision)
CREATE TABLE IF NOT EXISTS apartments_per_hex_r10 (
    h3_res10 String,
    apartment_count AggregateFunction(count, String),
    avg_price AggregateFunction(avg, UInt64),
    avg_price_per_m2 AggregateFunction(avg, Float64),
    avg_size_m2 AggregateFunction(avg, Float64),
    avg_rooms AggregateFunction(avg, Float64)
) ENGINE = AggregatingMergeTree()
ORDER BY h3_res10;

CREATE MATERIALIZED VIEW IF NOT EXISTS apartments_per_hex_r10_mv
TO apartments_per_hex_r10
AS
SELECT
    h3_res10,
    countState(listing_id) as apartment_count,
    avgState(price) as avg_price,
    avgState(price_per_m2) as avg_price_per_m2,
    avgState(size_m2) as avg_size_m2,
    avgState(rooms) as avg_rooms
FROM apartment_listings
WHERE h3_res10 != '' AND h3_res10 != 'test'
GROUP BY h3_res10;

-- ============================================================================
-- EXAMPLE QUERIES
-- ============================================================================

-- Example 1: Get latest prices for all apartments in a specific hex
-- SELECT
--     listing_id,
--     current_price,
--     current_price_per_m2,
--     size_m2,
--     rooms
-- FROM latest_apartment_prices
-- WHERE h3_res6 = '86754e64fffffff';

-- Example 2: Get average price per m2 for a neighborhood (using aggregate function)
-- SELECT
--     h3_res6,
--     countMerge(apartment_count) as total_apartments,
--     avgMerge(avg_price_per_m2) as avg_price_per_sqm,
--     avgMerge(avg_size_m2) as avg_size,
--     avgMerge(avg_rooms) as avg_rooms
-- FROM apartments_per_hex_r6
-- WHERE h3_res6 IN ('86754e64fffffff', '86754e65fffffff')
-- GROUP BY h3_res6;

-- Example 3: Track price changes for a specific listing
-- SELECT
--     changed_at,
--     old_price,
--     new_price,
--     price_change_pct,
--     days_since_last_change
-- FROM price_history
-- WHERE listing_id = '12345'
-- ORDER BY changed_at DESC
-- LIMIT 10;

-- Example 4: Find all apartments in a price range within a hex
-- SELECT
--     listing_id,
--     price,
--     price_per_m2,
--     size_m2,
--     rooms,
--     address,
--     h3_res6
-- FROM apartment_listings
-- WHERE h3_res6 = '86754e64fffffff'
--   AND price BETWEEN 200000 AND 400000
--   AND rooms >= 2
-- ORDER BY price_per_m2 ASC;

-- ============================================================================
-- NOTES AND DESIGN DECISIONS
-- ============================================================================
--
-- 1. ENGINE CHOICES:
--    - apartment_listings: ReplacingMergeTree for automatic deduplication
--      when same listing is scraped multiple times
--    - Aggregated tables: AggregatingMergeTree for efficient pre-aggregation
--    - price_history: MergeTree for append-only price change tracking
--
-- 2. PARTITIONING:
--    - By month (toYYYYMM) for efficient time-based queries and data management
--    - Allows easy dropping of old partitions if needed
--
-- 3. ORDER BY KEYS:
--    - Primary index on (listing_id, last_updated) for fast lookups
--    - Hex-based tables ordered by hex ID for geospatial queries
--
-- 4. H3 RESOLUTIONS:
--    - All 11 resolutions (0-10) calculated at write-time
--    - Enables efficient queries at any zoom level without computation
--    - Resolution 6 (~40m edge) is sweet spot for most map visualizations
--
-- 5. AGGREGATE FUNCTIONS:
--    - countState/countMerge for counting unique listings
--    - avgState/avgMerge for calculating averages across partitions
--    - These enable incremental aggregation and efficient queries
--
-- 6. DATA TYPES:
--    - UInt64 for prices (no decimals needed, saves space)
--    - Float64 for calculated values (price_per_m2, size_m2)
--    - LowCardinality for repeated strings (city, building_type, etc.)
--    - Boolean for binary flags (has_balcony, has_elevator, etc.)
--
-- 7. FUTURE ENHANCEMENTS:
--    - Add materialized view for price trends over time
--    - Add table for market statistics (median, percentiles)
--    - Add geofencing queries using H3 neighbor functions
--    - Add time-series analysis for price predictions
--
-- ============================================================================
