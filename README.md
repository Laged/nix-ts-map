# Helsinki Apartment Price Tracker

A real-time apartment price visualization platform for the Helsinki/Uusimaa region built with Nix, TypeScript, ClickHouse, GraphQL, and React. This project scrapes apartment listings from Oikotie and visualizes prices on an interactive H3 hexagon heatmap.

## Screenshot

![Apartment Price Tracker in action](docs/images/screenshot.png)

The application displays:
- **Interactive Map**: GPU-accelerated visualization using Deck.gl and MapLibre, centered on Helsinki region
- **H3 Hexagon Heatmap**: Price heatmap showing apartment prices per m² across hexagon zones (green=cheap, red=expensive)
- **Apartment Listings**: Click any hex zone to view apartments in that area
- **Real-time Statistics**: Total listings, average price per m², and zones with data
- **Advanced Filtering**: Filter by city, rooms, price, size, building type, ownership, energy class, and more
- **Resolution Slider**: Adjustable H3 resolution (r4-r10) for different levels of detail

## Current Data

| Metric | Value |
|--------|-------|
| Total listings | ~6,000+ |
| Unique apartments | ~5,500+ |
| Cities covered | 36 (Uusimaa region) |
| Phase 2 fields | ~10% populated |

## Quick Start

```bash
nix develop && nix run
```

This will:
1. Enter the development environment
2. Install dependencies
3. Apply database migrations
4. Start all services (ClickHouse, GraphQL API, Scraper, Frontend)

**Frontend**: http://localhost:5173
**GraphQL Playground**: http://localhost:4000/graphql

## Features

### Filtering (Phase 1 + Phase 2)

The filter panel supports:

**Phase 1 (Complete)**:
- Cities (Helsinki, Espoo, Vantaa, etc.)
- Room count (1-10+)
- Price range (€0 - €5M)
- Size range (0 - 500m²)
- Building type (Kerrostalo, Rivitalo, Omakotitalo, etc.)
- Condition (Uusi, Hyvä, Tyydyttävä, Välttävä)
- Features (Balcony, Elevator, Sauna, Parking)

**Phase 2 (Implemented)**:
- Ownership type (Omistus, Asumisoikeus, Osaomistus)
- Plot ownership (Oma, Vuokra, Valinnainen)
- Heating type (Kaukolämpö, Maalämpö, Sähkö, etc.)
- Energy class (A-G)
- New construction filter

### Default Filter (Helsinki Family Apartments)

By default, the app shows:
- City: Helsinki
- Rooms: 3-5
- Price: €600,000 - €1,200,000
- Size: 90-120 m²

## Prerequisites

- **Nix** with Flakes enabled
  ```bash
  mkdir -p ~/.config/nix
  echo "experimental-features = nix-command flakes" >> ~/.config/nix/nix.conf
  ```

## Installation

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd nix-ts-map
   ```

2. **Enter the development shell:**
   ```bash
   nix develop
   ```

3. **Install dependencies:**
   ```bash
   bun install
   ```

4. **Run the application:**
   ```bash
   nix run
   ```

   Or manually start services:
   ```bash
   process-compose up
   ```

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Frontend (React)                          │
│  - Deck.gl H3 Hexagon Layer                                     │
│  - MapLibre Base Map                                            │
│  - Filter Panel with Phase 1 + 2 filters                        │
│  - Apollo Client for GraphQL                                    │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                     GraphQL API (Bun)                            │
│  - hexGrid(resolution, bbox, filters)                           │
│  - hexSummary(h3Index, resolution, filters)                     │
│  - apartmentStats(filters)                                       │
│  - filterOptions                                                 │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      ClickHouse Database                         │
│  - apartment_listings table                                      │
│  - H3 indexes at all resolutions (r0-r10)                       │
│  - Phase 2 fields (ownership, heating, energy class)            │
└─────────────────────────────────────────────────────────────────┘
                              ▲
                              │
┌─────────────────────────────────────────────────────────────────┐
│                    Oikotie Scraper (Playwright)                  │
│  - Scrapes all 26 Uusimaa municipalities                        │
│  - Extracts coordinates from JSON-LD                            │
│  - Extracts Phase 2 fields from detail pages                    │
│  - Early stop detection (avoids re-scraping)                    │
└─────────────────────────────────────────────────────────────────┘
```

## Project Structure

```
nix-ts-map/
├── packages/
│   ├── map-frontend/      # React visualization app
│   ├── map-graphql/       # GraphQL API server
│   ├── map-scraper/       # Oikotie apartment scraper
│   └── map-shared/        # Shared TypeScript types
├── db/
│   ├── apartments-schema.sql      # Main schema
│   ├── migrations/                # Database migrations
│   │   └── 002-add-filter-fields.sql  # Phase 2 fields
│   └── clickhouse-config.xml      # ClickHouse configuration
├── docs/
│   ├── INDEX.md                   # Documentation navigation
│   ├── ARCHITECTURE_SUMMARY.md    # Executive overview
│   ├── architecture-apartment-tracker.md
│   ├── data-architecture-apartment-types.md
│   ├── implementation-plan-frontend-filters.md
│   └── research/                  # Oikotie API research
└── process-compose.yml    # Service orchestration
```

## GraphQL API

### Queries

```graphql
# Get price heatmap with filters
query {
  hexGrid(
    resolution: 10
    bbox: [60.15, 24.8, 60.3, 25.2]
    filters: {
      cities: ["Helsinki"]
      minRooms: 3
      maxRooms: 5
      minPrice: 600000
      maxPrice: 1200000
    }
  ) {
    h3Index
    apartmentCount
    avgPricePerSqm
    avgPrice
    avgSize
    avgRooms
  }
}

# Get filter options for dropdowns
query {
  filterOptions {
    cities
    buildingTypes
    conditions
    ownershipTypes
    plotOwnership
    heatingTypes
    energyClasses
    minPrice
    maxPrice
  }
}

# Get statistics
query {
  apartmentStats(filters: { cities: ["Helsinki"] }) {
    totalListings
    uniqueApartments
    avgPricePerSqm
    hexagonsWithData
  }
}
```

## Database Schema

### apartment_listings

```sql
CREATE TABLE apartment_listings (
  listing_id String,
  first_seen DateTime,
  last_updated DateTime,
  price UInt64,
  price_per_m2 Float64,
  size_m2 Float64,
  rooms Float64,
  address String,
  city LowCardinality(String),
  latitude Float64,
  longitude Float64,
  building_type LowCardinality(String),
  year_built UInt16,
  condition LowCardinality(String),
  -- Phase 2 fields
  ownership_type LowCardinality(String),
  plot_ownership LowCardinality(String),
  heating_type LowCardinality(String),
  energy_class LowCardinality(String),
  is_new_construction Bool,
  -- H3 indexes at all resolutions
  h3_res0 String,
  h3_res1 String,
  ...
  h3_res10 String
) ENGINE = ReplacingMergeTree(last_updated)
ORDER BY listing_id;
```

## Running the Scraper

The scraper runs automatically via process-compose, but you can also run it manually:

```bash
cd packages/map-scraper
bun run src/test-helsinki-scrape.ts
```

The scraper:
- Visits Oikotie listing pages for all 26 Uusimaa municipalities
- Extracts basic listing data from search results
- Visits detail pages to get exact coordinates and Phase 2 fields
- Uses early-stop detection to avoid re-scraping known listings
- Stores data in ClickHouse with H3 indexes at all resolutions

## Development

### Running Individual Services

```bash
# ClickHouse
clickhouse-server --config-file=./db/clickhouse-config.xml

# GraphQL
CLICKHOUSE_HOST=localhost PORT=4000 bun run packages/map-graphql/src/index.ts

# Frontend
cd packages/map-frontend && VITE_GRAPHQL_URL=http://localhost:4000/graphql bun dev

# Scraper (one-time)
bun run packages/map-scraper/src/test-helsinki-scrape.ts
```

### Testing

```bash
bun test --workspaces
```

### Type Checking

```bash
npx tsc --noEmit
```

## Documentation

See the [docs/INDEX.md](docs/INDEX.md) for comprehensive documentation:

- [Architecture Summary](docs/ARCHITECTURE_SUMMARY.md) - Executive overview
- [System Architecture](docs/architecture-apartment-tracker.md) - Detailed design
- [TypeScript Types](docs/data-architecture-apartment-types.md) - Interface specifications
- [Filter Implementation Plan](docs/implementation-plan-frontend-filters.md) - Filtering details
- [Oikotie Research](docs/research/oikotie-scraping.md) - Scraping guide

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `CLICKHOUSE_HOST` | localhost | ClickHouse server host |
| `CLICKHOUSE_PORT` | 8123 | ClickHouse HTTP port |
| `PORT` | 4000 | GraphQL server port |
| `VITE_GRAPHQL_URL` | http://localhost:4000/graphql | GraphQL endpoint for frontend |

## License

[Add your license here]
