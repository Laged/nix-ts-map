# Architecture: Apartment Price Tracker

## System Overview

This document provides architectural guidance for refactoring the flight tracking platform into an Oikotie apartment price tracker while maintaining the proven H3 geospatial indexing architecture.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         DATA SOURCES                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Oikotie    │  │   Etuovi     │  │    Tori      │          │
│  │   /api/cards │  │  (Future)    │  │  (Future)    │          │
│  └──────┬───────┘  └──────────────┘  └──────────────┘          │
└─────────┼────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│                      SCRAPER LAYER                              │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  Oikotie Scraper (Bun + TypeScript)                      │   │
│  │  • Fetch listings from /api/cards API                    │   │
│  │  • Parse and clean price data (handle "1 200 000 €")     │   │
│  │  • Calculate H3 indexes (r0-r10) at write time           │   │
│  │  • Deduplicate and normalize                             │   │
│  │  • Rate limiting (500-1500ms delay between requests)     │   │
│  └──────┬───────────────────────────────────────────────────┘   │
└─────────┼────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│                    DATA STORAGE LAYER                           │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  ClickHouse Database                                     │   │
│  │  ┌────────────────────────────────────────────────────┐  │   │
│  │  │  apartment_listings (main table)                   │  │   │
│  │  │  • Partitioned by month (toYYYYMM(scraped_at))     │  │   │
│  │  │  • Ordered by (id, scraped_at)                     │  │   │
│  │  │  • All H3 indexes pre-computed                     │  │   │
│  │  └────────────────────────────────────────────────────┘  │   │
│  │  ┌────────────────────────────────────────────────────┐  │   │
│  │  │  latest_listings (materialized view)               │  │   │
│  │  │  • Latest state per property ID                    │  │   │
│  │  │  • Days on market calculation                      │  │   │
│  │  └────────────────────────────────────────────────────┘  │   │
│  │  ┌────────────────────────────────────────────────────┐  │   │
│  │  │  price_per_hex_per_day_r8 (materialized view)      │  │   │
│  │  │  • Aggregated price stats per hexagon per day      │  │   │
│  │  │  • avg, median, min, max price per m²              │  │   │
│  │  └────────────────────────────────────────────────────┘  │   │
│  │  ┌────────────────────────────────────────────────────┐  │   │
│  │  │  price_change_events (tracking table)              │  │   │
│  │  │  • Detect and log price reductions                 │  │   │
│  │  │  • Price history timeline                          │  │   │
│  │  └────────────────────────────────────────────────────┘  │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────┼────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│                       API LAYER                                 │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  GraphQL Server (Apollo + Fastify)                      │   │
│  │  ┌────────────────────────────────────────────────────┐  │   │
│  │  │  Query: latestApartments(bbox, status)            │  │   │
│  │  │  Query: hexPriceGrid(resolution, bbox, from, to)  │  │   │
│  │  │  Query: apartmentById(id)                         │  │   │
│  │  │  Query: priceHistory(id)                          │  │   │
│  │  └────────────────────────────────────────────────────┘  │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────┼────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│                   VISUALIZATION LAYER                           │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  React Frontend (Vite + TypeScript)                     │   │
│  │  ┌────────────────────────────────────────────────────┐  │   │
│  │  │  Deck.gl Map Visualization                         │  │   │
│  │  │  • HexagonLayer with price heatmap                 │  │   │
│  │  │  • Color scale: €3,000-€10,000/m²                  │  │   │
│  │  │  • Interactive tooltips with listing details       │  │   │
│  │  │  • Zoom-based resolution switching (r8/r9)         │  │   │
│  │  └────────────────────────────────────────────────────┘  │   │
│  │  ┌────────────────────────────────────────────────────┐  │   │
│  │  │  Control Panel                                     │  │   │
│  │  │  • City selector (Helsinki, Espoo, Vantaa...)      │  │   │
│  │  │  • Price range filter                              │  │   │
│  │  │  • Room count filter                               │  │   │
│  │  │  • Date range selector                             │  │   │
│  │  │  • Property type toggle                            │  │   │
│  │  └────────────────────────────────────────────────────┘  │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

## Data Flow

### 1. Scraping Pipeline

```typescript
// Every 24 hours (configurable via cron)
┌─────────────────────────────────────────────────────┐
│ 1. Fetch listings from Oikotie API                  │
│    • Paginate through all results (offset 0, 24...) │
│    • Rate limit: 500-1500ms between requests        │
│    • Handle 403 errors (WAF protection)             │
└─────────────┬───────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────┐
│ 2. Parse and normalize data                         │
│    • Clean price strings: "1 200 €" → 1200         │
│    • Prioritize unencumbered price                  │
│    • Calculate price_per_sqm                        │
│    • Extract coordinates (95% have coords)          │
└─────────────┬───────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────┐
│ 3. Calculate H3 indexes                             │
│    • Generate r0-r10 for each listing               │
│    • Skip if coordinates are null                   │
│    • Store postal_code as fallback                  │
└─────────────┬───────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────┐
│ 4. Insert into ClickHouse                           │
│    • Batch insert for efficiency                    │
│    • Materialized views auto-update                 │
│    • Detect price changes vs previous scrape        │
└─────────────────────────────────────────────────────┘
```

### 2. Query Pipeline

```typescript
// User zooms/pans map
┌─────────────────────────────────────────────────────┐
│ 1. Frontend calculates viewport bbox                │
│    • [minLat, minLon, maxLat, maxLon]              │
│    • Determines optimal H3 resolution (r8 or r9)    │
└─────────────┬───────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────┐
│ 2. GraphQL query to hexPriceGrid                    │
│    • resolution: 8                                  │
│    • bbox: [60.15, 24.90, 60.20, 25.00]           │
│    • status: ACTIVE (filter sold listings)         │
└─────────────┬───────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────┐
│ 3. ClickHouse aggregation query                     │
│    • Query price_per_hex_per_day_r8 view           │
│    • Filter by bbox and date range                  │
│    • Return avg/median prices per hex               │
└─────────────┬───────────────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────────────┐
│ 4. Render heatmap                                   │
│    • Color hexagons by price per m²                 │
│    • Red = expensive, Green = cheap                 │
│    • Tooltip shows detailed stats on hover          │
└─────────────────────────────────────────────────────┘
```

## Key Architectural Decisions

### 1. H3 Index Pre-Computation

**Decision**: Calculate all H3 resolutions (r0-r10) at write time in the scraper.

**Rationale**:
- Apartment data is static (location doesn't change)
- Daily update frequency allows expensive calculations
- Eliminates runtime H3 calculations in queries
- Enables efficient materialized view aggregations

**Trade-off**: Storage overhead (~11 strings per listing) vs. query performance (10-100x faster).

### 2. Price Metric Selection

**Decision**: Use `unencumberedPrice` (velaton hinta) as the primary price metric.

**Rationale**:
- Helsinki market has significant housing company loans (yhtiölaina)
- Sales price alone is misleading for true market value
- `unencumberedPrice = salesPrice + loanShare`
- Essential for accurate price comparisons and heatmaps

**Fallback**: If `unencumberedPrice` is null, use `price` (sales price).

### 3. Temporal Granularity

**Decision**: Daily aggregations instead of per-minute.

**Rationale**:
- Apartment listings change slowly (days/weeks, not seconds)
- Daily scrape frequency matches market update cadence
- Reduces data volume by 1440x compared to per-minute flight data
- Still captures price changes and market trends effectively

**Schema**: `price_per_hex_per_day_r8` instead of `price_per_hex_per_minute_r8`

### 4. Primary H3 Resolutions

**Decision**: r8 (~0.5km) and r9 (~0.2km) as primary resolutions.

**Rationale**:
- r8 provides good city-wide overview
- r9 shows detailed street-level patterns
- Most Helsinki neighborhoods are 0.5-2km across
- Balances detail vs. statistical significance (enough listings per hex)

**Resolution Guide**:
- Zoom 10-12: Use r8 (city-wide view)
- Zoom 13-15: Use r9 (neighborhood detail)
- Zoom 16+: Show individual listings (no aggregation)

### 5. Missing Coordinates Strategy

**Decision**: Store postal_code as fallback, skip listings without either.

**Rationale**:
- 95% of listings have precise coordinates
- 5% missing (usually new developments, "Tulossa")
- Postal code allows polygon-based aggregation as backup
- Geocoding API adds complexity and latency

**Future Enhancement**: Batch geocode missing coordinates using Nominatim during scraping.

### 6. Price Change Detection

**Decision**: Compare consecutive scrapes to detect price changes.

**Rationale**:
- Price reductions are strong market signals
- Track "days on market" for liquidity analysis
- Identify stale listings (removed but not marked sold)
- Enable "price reduced" filters in frontend

**Implementation**:
```sql
-- Detect price changes
SELECT
  id,
  price,
  lag(price) OVER (PARTITION BY id ORDER BY scraped_at) as prev_price,
  price - prev_price as price_change
FROM apartment_listings
WHERE price_change != 0;
```

## Scalability Considerations

### Data Volume Estimates

#### Current Flight System
- **Events/day**: ~720,000 (500 aircraft × 60 minutes × 24 hours)
- **Storage/day**: ~200 MB (compressed)
- **Query load**: High (real-time dashboards)

#### New Apartment System
- **Listings scraped/day**: ~2,000-5,000 active listings in Helsinki
- **Events/day**: One snapshot per listing = 2,000-5,000 rows
- **Storage/day**: ~5-10 MB (compressed)
- **Query load**: Low (user-driven map interactions)

**Conclusion**: Apartment tracker is ~100x less data volume → simpler infrastructure requirements.

### Database Sizing

#### ClickHouse Storage
- **apartment_listings table**: ~500 bytes/row × 2,000 listings × 365 days = ~365 MB/year
- **Materialized views**: ~50% of raw table size = ~180 MB/year
- **Total with compression**: ~200-300 MB/year

**Conclusion**: Can run on modest hardware (4GB RAM, 50GB SSD) for years.

### Query Performance

#### Expected Query Times (ClickHouse on SSD)
- Latest listings in bbox: <50ms (AggregatingMergeTree optimization)
- Hex price aggregation: <100ms (pre-computed in materialized views)
- Price history for listing: <20ms (indexed by id)

**Optimization**: Partition pruning by month reduces scan size by 12x for recent data queries.

## Technology Stack

### Backend
- **Runtime**: Bun (fast, TypeScript-native)
- **Database**: ClickHouse (columnar, excellent for time-series and aggregations)
- **API**: Apollo GraphQL + Fastify (type-safe, flexible)
- **Scraper**: Bun + h3-js (efficient, built-in fetch)

### Frontend
- **Framework**: React + Vite (fast dev server, optimized builds)
- **Map**: Deck.gl + Mapbox GL (WebGL-accelerated, HexagonLayer built-in)
- **State**: React Query (excellent for GraphQL caching)
- **UI**: Shadcn/ui + Tailwind (modern, accessible)

### Infrastructure
- **Development**: NixOS (reproducible environment)
- **Production**: Docker Compose or single VPS
- **Monitoring**: ClickHouse metrics + Grafana (optional)

## Security & Compliance

### Scraping Ethics
- **Respect robots.txt**: Check before scraping
- **Rate limiting**: 500-1500ms delays (mimic human behavior)
- **User-Agent**: Identify as research/analytics tool
- **Terms of Service**: Review Oikotie's ToS for API usage

### Data Privacy
- **Public data only**: All listings are already publicly visible
- **No PII collection**: Scrape only listing data, not user data
- **Attribution**: Link back to original listings

### Legal Considerations
- **Copyright**: Facts (prices, addresses) are not copyrightable in EU
- **Database rights**: Scraping for analytics generally allowed under EU law
- **Commercial use**: Consult lawyer if monetizing beyond personal research

## Future Enhancements

### Phase 2: Multi-City Support
- Scrape multiple Finnish cities: Espoo, Vantaa, Tampere, Turku
- Add city selector in UI
- Partition database by city for efficient queries

### Phase 3: Price Prediction
- Train ML model on historical price changes
- Predict future prices based on location, size, features
- Show "undervalued" vs "overvalued" listings

### Phase 4: Multi-Source Aggregation
- Add Etuovi.com scraper
- Add Tori.fi scraper
- Deduplicate across sources (same property, different listing)

### Phase 5: Real-Time Alerts
- WebSocket notifications for new listings in watched areas
- Price drop alerts for saved searches
- Email/Telegram integration

### Phase 6: Historical Trends
- Year-over-year price change visualization
- Seasonal patterns (summer vs winter)
- Neighborhood appreciation rates

## Monitoring & Observability

### Key Metrics to Track
1. **Scraping**
   - Listings scraped per day
   - Scrape duration
   - API errors (403s, timeouts)
   - Missing coordinates percentage

2. **Database**
   - Total listings in database
   - Active vs sold listings ratio
   - Average price per m² (city-wide)
   - Median days on market

3. **API**
   - Query latency (p50, p95, p99)
   - Requests per minute
   - Error rate
   - Cache hit rate

4. **Frontend**
   - Page load time
   - Map render time
   - User interactions (zooms, filters)

### Health Checks
```typescript
// Scraper health
- Last successful scrape < 48 hours ago
- At least 1,500 active listings in database
- <5% of listings missing coordinates

// Database health
- ClickHouse query time < 200ms for 95% of queries
- Disk usage < 80%
- Materialized views up to date

// API health
- GraphQL endpoint responds in < 500ms
- Error rate < 1%
```

## Deployment

### Development
```bash
# Start ClickHouse
docker-compose up -d clickhouse

# Run scraper once
bun run scrape

# Start GraphQL API
bun run dev:api

# Start frontend
bun run dev:frontend
```

### Production (Single VPS)
```bash
# Docker Compose with:
# - ClickHouse (persistent volume)
# - GraphQL API (Bun)
# - Frontend (Nginx serving static build)
# - Cron job for daily scraping

docker-compose -f docker-compose.prod.yml up -d
```

### CI/CD
```yaml
# GitHub Actions workflow
on:
  push:
    branches: [main]

jobs:
  deploy:
    - Run tests
    - Build frontend
    - Build Docker images
    - Deploy to VPS via SSH
    - Run database migrations
    - Restart services
```

## Conclusion

The apartment price tracker leverages the proven H3 geospatial architecture from the flight tracker while adapting to the unique characteristics of real estate data:

- **Static locations** instead of moving objects
- **Daily updates** instead of real-time streaming
- **Price statistics** instead of count aggregations
- **Temporal price analysis** instead of flight density patterns

The architecture is designed for:
- **Simplicity**: Fewer moving parts than flight tracker
- **Scalability**: Can handle 10-100x more listings easily
- **Maintainability**: Clear separation of concerns
- **Extensibility**: Easy to add new cities, sources, features

Most importantly, it **reuses 80% of the existing codebase** (H3 indexing, ClickHouse schemas, GraphQL patterns, Deck.gl visualization) while replacing only the domain-specific components (scraper, data types, aggregation metrics).
