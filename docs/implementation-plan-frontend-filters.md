# Frontend Filtering Implementation Plan

## Executive Summary

This document outlines the implementation plan for adding user-controlled filtering capabilities to the apartment visualization frontend. The goal is to allow users to filter the displayed apartment data by various criteria (city, rooms, ownership type, plot ownership, etc.) while continuing to scrape **all** listings from Oikotie.

**Key Principle**: Scrape everything, filter on display.

---

## 1. Gap Analysis: Oikotie Filters vs Current Schema

### 1.1 Available Oikotie Filter Categories

From Playwright exploration of "Kaikki hakuehdot" (All search filters):

| Category (Finnish) | Category (English) | Values |
|---|---|---|
| Talotyyppi | Building type | Kerrostalo, Rivitalo, Paritalo, Omakotitalo, Puutalo-osake |
| Huoneita | Rooms | 1h, 2h, 3h, 4h, 5h, 6h, 7h+ |
| Hinta | Price | min-max € |
| Asuinpinta-ala | Living area | min-max m² |
| **Asumistyyppi** | **Ownership type** | **Omistus, Asumisoikeus, Osaomistus** |
| Ominaisuudet | Features | Parveke, Hissi, Sauna, Taloyhtiön sauna |
| Kunto | Condition | Uusi, Hyvä, Tyydyttävä, Välttävä |
| Kerros | Floor | Ylin, Alin, Ei alin, Yksitasoinen |
| Lämmitys | Heating | 11 types (Kaukolämpö, Maalämpö, Sähkö, etc.) |
| Rakennusvuosi | Build year | min-max |
| **Tontin omistus** | **Plot ownership** | **Oma, Vuokralla, Valinnainen** |
| Tontin pinta-ala | Plot area | min-max m² |
| Uudiskohteet | New construction | Yes/No |
| Ranta | Waterfront | Yes/No |

### 1.2 Current Database Schema Fields

```sql
-- Currently available in apartment_listings table:
listing_id, price, price_per_m2, size_m2, rooms,
address, postal_code, city, latitude, longitude,
building_type, year_built, condition, floor, total_floors,
has_balcony, has_elevator, has_sauna, has_parking,
h3_res0-h3_res10, source, listing_url
```

### 1.3 Gap: Missing Fields (CRITICAL)

| Field | Finnish | Priority | Notes |
|---|---|---|---|
| `ownership_type` | Asumistyyppi | **HIGH** | User specifically requested |
| `plot_ownership` | Tontin omistus | **HIGH** | User specifically requested |
| `heating_type` | Lämmitys | Medium | Useful for filtering |
| `plot_size_m2` | Tontin pinta-ala | Medium | Relevant for houses |
| `energy_class` | Energialuokka | Medium | A-G rating |
| `monthly_fee` | Yhtiövastike | Medium | Recurring cost |
| `unencumbered_price` | Velaton hinta | Medium | True market value |
| `is_new_construction` | Uudiskohde | Low | Boolean flag |
| `has_waterfront` | Ranta | Low | Boolean flag |

### 1.4 Fields That Can Be Derived

| Derived Field | From |
|---|---|
| `is_top_floor` | `floor == total_floors` |
| `is_ground_floor` | `floor == 0 OR floor == 1` |
| `is_single_level` | `total_floors == 1` |

---

## 2. Implementation Phases

### Phase 1: Frontend Filtering with Existing Data (Quick Win)

**Goal**: Enable filtering on fields we already have in the database.

#### 2.1.1 Filterable Fields (Already Available)

- **City**: `city` column (LowCardinality)
- **Rooms**: `rooms` column (Float64, supports 2.5 for "2h+k")
- **Price Range**: `price` column (min/max)
- **Size Range**: `size_m2` column (min/max)
- **Building Type**: `building_type` column
- **Year Built**: `year_built` column (min/max)
- **Condition**: `condition` column
- **Features**: `has_balcony`, `has_elevator`, `has_sauna`, `has_parking`

#### 2.1.2 GraphQL Schema Changes

```graphql
# Add filter input type
input ApartmentFilters {
  cities: [String!]           # Filter by city names
  minRooms: Float             # Minimum rooms (e.g., 2)
  maxRooms: Float             # Maximum rooms (e.g., 4)
  minPrice: Int               # Minimum price in euros
  maxPrice: Int               # Maximum price in euros
  minSize: Float              # Minimum size in m²
  maxSize: Float              # Maximum size in m²
  buildingTypes: [String!]    # e.g., ["kerrostalo", "rivitalo"]
  minYearBuilt: Int           # Minimum construction year
  maxYearBuilt: Int           # Maximum construction year
  conditions: [String!]       # e.g., ["hyvä", "uusi"]
  hasBalcony: Boolean         # Filter for balcony
  hasElevator: Boolean        # Filter for elevator
  hasSauna: Boolean           # Filter for sauna
  hasParking: Boolean         # Filter for parking
}

type Query {
  # Updated query with filters
  hexGrid(
    resolution: Int!,
    bbox: [Float!]!,
    filters: ApartmentFilters  # NEW: Optional filters
  ): [HexGridCell!]!

  hexSummary(
    h3Index: String!,
    resolution: Int!,
    filters: ApartmentFilters  # NEW: Optional filters
  ): HexSummary

  # Get available filter options (for dropdowns)
  filterOptions: FilterOptions!
}

type FilterOptions {
  cities: [String!]!
  buildingTypes: [String!]!
  conditions: [String!]!
  minPrice: Int!
  maxPrice: Int!
  minSize: Float!
  maxSize: Float!
  minYearBuilt: Int!
  maxYearBuilt: Int!
}
```

#### 2.1.3 Frontend Filter Panel Component

```tsx
// packages/map-frontend/src/components/FilterPanel.tsx

interface FilterState {
  cities: string[];
  minRooms: number | null;
  maxRooms: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  minSize: number | null;
  maxSize: number | null;
  buildingTypes: string[];
  minYearBuilt: number | null;
  maxYearBuilt: number | null;
  conditions: string[];
  hasBalcony: boolean | null;
  hasElevator: boolean | null;
  hasSauna: boolean | null;
  hasParking: boolean | null;
}

// UI Components needed:
// - Multi-select dropdown for cities
// - Range slider for rooms (1-7+)
// - Range slider for price
// - Range slider for size
// - Checkbox group for building types
// - Range slider for year built
// - Checkbox group for conditions
// - Toggle switches for features (balcony, elevator, sauna, parking)
```

### Phase 2: Schema Migration for Missing Fields

**Goal**: Add critical missing fields to capture ownership type and plot ownership.

#### 2.2.1 Database Migration

```sql
-- db/migrations/002-add-filter-fields.sql

-- Add new columns to apartment_listings table
ALTER TABLE apartment_listings
  ADD COLUMN IF NOT EXISTS ownership_type LowCardinality(String) DEFAULT '',
  ADD COLUMN IF NOT EXISTS plot_ownership LowCardinality(String) DEFAULT '',
  ADD COLUMN IF NOT EXISTS heating_type LowCardinality(String) DEFAULT '',
  ADD COLUMN IF NOT EXISTS plot_size_m2 Float64 DEFAULT 0,
  ADD COLUMN IF NOT EXISTS energy_class LowCardinality(String) DEFAULT '',
  ADD COLUMN IF NOT EXISTS monthly_fee UInt32 DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unencumbered_price UInt64 DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_new_construction Boolean DEFAULT false;

-- Note: In ClickHouse, ALTER TABLE ADD COLUMN is a lightweight operation
-- that doesn't rewrite data. Existing rows get default values.
```

#### 2.2.2 Value Mappings (Finnish to Enum)

```typescript
// packages/map-shared/src/apartment-enums.ts

export const OWNERSHIP_TYPES = {
  'omistus': 'owned',           // Ownership
  'asumisoikeus': 'right_of_occupancy', // Right-of-occupancy
  'osaomistus': 'part_ownership', // Part ownership
} as const;

export const PLOT_OWNERSHIP_TYPES = {
  'oma': 'owned',               // Owned plot
  'vuokra': 'leased',           // Leased plot
  'valinnainen': 'optional',    // Optional lease
} as const;

export const HEATING_TYPES = {
  'kaukolämpö': 'district',
  'maalämpö': 'geothermal',
  'sähkö': 'electric',
  'öljy': 'oil',
  'kaasu': 'gas',
  'puu': 'wood',
  'pelletti': 'pellet',
  'ilmalämpöpumppu': 'air_heat_pump',
  'vesikiertoinen': 'water_circulation',
  'suora sähkö': 'direct_electric',
  'muu': 'other',
} as const;

export const BUILDING_TYPES = {
  'kerrostalo': 'apartment',
  'rivitalo': 'row_house',
  'paritalo': 'semi_detached',
  'omakotitalo': 'detached_house',
  'puutalo-osake': 'wooden_apartment',
  'luhtitalo': 'gallery_access',
} as const;

export const CONDITIONS = {
  'uusi': 'new',
  'hyvä': 'good',
  'tyydyttävä': 'satisfactory',
  'välttävä': 'fair',
  'huono': 'poor',
} as const;
```

### Phase 3: Scraper Enhancement

**Goal**: Extract additional data from Oikotie detail pages.

#### 2.3.1 Enhanced Detail Page Extraction

The scraper already visits detail pages for coordinates. Extend `extractDetailedListingData()` to capture additional fields:

```typescript
interface DetailedListingData {
  // Existing
  latitude: number | null;
  longitude: number | null;
  address: string;
  district: string;
  postalCode: string;

  // NEW fields to extract
  ownershipType: string | null;    // From "Asumistyyppi" field
  plotOwnership: string | null;    // From "Tontin omistus" field
  heatingType: string | null;      // From "Lämmitys" field
  plotSizeM2: number | null;       // From "Tontin pinta-ala" field
  energyClass: string | null;      // From "Energialuokka" field
  monthlyFee: number | null;       // From "Yhtiövastike" field
  unencumberedPrice: number | null; // From "Velaton hinta" field
  isNewConstruction: boolean;      // From listing tags/badges
}
```

#### 2.3.2 Scraper Selectors to Add

```typescript
// Selectors for detail page data extraction (to be verified with actual HTML)
const DETAIL_SELECTORS = {
  // Table rows with label-value pairs
  ownershipType: 'dt:has-text("Asumistyyppi") + dd',
  plotOwnership: 'dt:has-text("Tontin omistus") + dd',
  heatingType: 'dt:has-text("Lämmitys") + dd',
  plotSize: 'dt:has-text("Tontin pinta-ala") + dd',
  energyClass: 'dt:has-text("Energialuokka") + dd',
  monthlyFee: 'dt:has-text("Yhtiövastike") + dd',
  unencumberedPrice: '[data-testid="unencumbered-price"], .velaton-hinta',
};
```

### Phase 4: Materialized View Updates

**Goal**: Update aggregation views to support filtered queries.

#### 2.4.1 Strategy Decision: Query-Time vs Pre-Aggregated

**Option A: Query-Time Filtering (Recommended for Phase 1)**
- Use raw `apartment_listings` table with WHERE clauses
- More flexible, works with any filter combination
- Slightly slower but acceptable for ~10k listings

**Option B: Pre-Aggregated Views (For Scale)**
- Create separate views per common filter combination
- Much faster but less flexible
- Only needed if query performance becomes an issue

#### 2.4.2 Filtered Query Pattern

```sql
-- Example: Filtered hexGrid query
SELECT
    h3_res6 as h3Index,
    count() as apartmentCount,
    avg(price_per_m2) as avgPricePerSqm,
    avg(price) as avgPrice,
    avg(size_m2) as avgSize,
    avg(rooms) as avgRooms
FROM apartment_listings FINAL
WHERE h3_res6 != ''
  AND city IN ('Helsinki', 'Espoo')          -- Filter by cities
  AND rooms BETWEEN 2 AND 4                   -- Filter by rooms
  AND price BETWEEN 100000 AND 500000         -- Filter by price
  AND building_type IN ('kerrostalo', 'rivitalo')
  AND ownership_type = 'omistus'              -- Only owned (not right-of-occupancy)
  AND plot_ownership = 'oma'                  -- Only owned plot
GROUP BY h3_res6;
```

---

## 3. Frontend Component Design

### 3.1 Filter Panel Layout

```
┌─────────────────────────────────────────────────────────┐
│ 🔍 FILTERS                              [Reset] [Apply] │
├─────────────────────────────────────────────────────────┤
│                                                         │
│ 📍 LOCATION                                             │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ Cities: [Helsinki ▼] [Espoo ✓] [Vantaa ✓] ...      │ │
│ └─────────────────────────────────────────────────────┘ │
│                                                         │
│ 🏠 PROPERTY                                             │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ Building Type: [☑ Kerrostalo] [☑ Rivitalo] [☐ ...] │ │
│ │ Rooms: [1h] ═══════●═══════ [7h+]  (2-4)          │ │
│ │ Size:  [20m²] ════●════════ [200m²] (40-100)      │ │
│ └─────────────────────────────────────────────────────┘ │
│                                                         │
│ 💰 PRICE                                                │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ Price: [0€] ═══●═══════════ [1M€] (100k-400k)     │ │
│ └─────────────────────────────────────────────────────┘ │
│                                                         │
│ 🏢 OWNERSHIP (Phase 2)                                  │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ Type: [● Omistus] [○ Asumisoikeus] [○ Osaomistus] │ │
│ │ Plot: [● Oma tontti] [○ Vuokratontti] [○ Kaikki]  │ │
│ └─────────────────────────────────────────────────────┘ │
│                                                         │
│ ✨ FEATURES                                             │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ [☑ Balcony] [☐ Elevator] [☑ Sauna] [☐ Parking]    │ │
│ └─────────────────────────────────────────────────────┘ │
│                                                         │
│ 📅 BUILDING                                             │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ Year Built: [1900] ═══════●═════ [2025] (1960-2020)│ │
│ │ Condition: [☑ Uusi] [☑ Hyvä] [☐ Tyydyttävä] ...   │ │
│ └─────────────────────────────────────────────────────┘ │
│                                                         │
│ ─────────────────────────────────────────────────────── │
│ Showing: 1,234 apartments in 156 zones                  │
└─────────────────────────────────────────────────────────┘
```

### 3.2 State Management

```typescript
// Use React Context or Zustand for filter state
interface FilterContextValue {
  filters: FilterState;
  setFilters: (filters: FilterState) => void;
  resetFilters: () => void;

  // Computed
  activeFilterCount: number;
  isFiltered: boolean;
}
```

### 3.3 Query Integration

```typescript
// Updated GraphQL query with filters
const GET_HEX_GRID = gql`
  query GetHexGrid($resolution: Int!, $bbox: [Float!]!, $filters: ApartmentFilters) {
    hexGrid(resolution: $resolution, bbox: $bbox, filters: $filters) {
      h3Index
      apartmentCount
      avgPricePerSqm
      avgPrice
      avgSize
      avgRooms
    }
  }
`;

// Usage in Map component
const { data, loading, error } = useQuery(GET_HEX_GRID, {
  variables: {
    resolution: h3Resolution,
    bbox: mapBounds,
    filters: activeFilters,  // NEW: Pass filters
  },
});
```

---

## 4. Implementation Tasks

### 4.1 Phase 1: Quick Win (Existing Fields)

| Task | Estimate | Dependencies |
|---|---|---|
| Add `ApartmentFilters` input type to GraphQL schema | 1h | - |
| Update `hexGrid` resolver to accept filters | 2h | Schema |
| Update `hexSummary` resolver to accept filters | 1h | Schema |
| Add `filterOptions` query for dropdown values | 1h | - |
| Create `FilterPanel` component | 3h | - |
| Add filter state management (Context/Zustand) | 1h | - |
| Integrate filters with map queries | 1h | FilterPanel |
| Add "Reset Filters" functionality | 0.5h | State |
| Add filter count badge to panel header | 0.5h | State |
| Test filtering with various combinations | 2h | All above |

**Phase 1 Total: ~13 hours**

### 4.2 Phase 2: Schema Migration

| Task | Estimate | Dependencies |
|---|---|---|
| Create migration SQL for new columns | 0.5h | - |
| Update TypeScript interfaces | 1h | - |
| Update GraphQL schema with new filter fields | 1h | Migration |
| Update resolvers for new fields | 1h | Schema |
| Add new filter UI components | 2h | Resolvers |
| Test migration on existing data | 1h | Migration |

**Phase 2 Total: ~6.5 hours**

### 4.3 Phase 3: Scraper Enhancement

| Task | Estimate | Dependencies |
|---|---|---|
| Research Oikotie detail page HTML structure | 2h | - |
| Add selectors for new data fields | 2h | Research |
| Update `extractDetailedListingData()` function | 2h | Selectors |
| Update database writer for new fields | 1h | Extraction |
| Test with sample listings | 2h | All above |
| Run full scrape to populate new fields | 1h | Testing |

**Phase 3 Total: ~10 hours**

### 4.4 Phase 4: Performance Optimization (If Needed)

| Task | Estimate | Dependencies |
|---|---|---|
| Add indexes for frequently filtered columns | 1h | - |
| Create materialized views for common filter combos | 3h | - |
| Implement query caching in GraphQL | 2h | - |
| Add loading states for filter changes | 1h | - |

**Phase 4 Total: ~7 hours (optional)**

---

## 5. Technical Decisions

### 5.1 Client-Side vs Server-Side Filtering

**Decision: Server-Side Filtering via GraphQL**

Reasons:
1. Aggregations (avgPrice, counts) must be recalculated per filter
2. Can't aggregate on client without all raw data
3. ClickHouse is optimized for this type of filtered aggregation
4. Reduces data transfer to frontend

### 5.2 Filter Application Strategy

**Decision: Apply on Change with Debounce**

```typescript
// Debounce filter changes to avoid excessive queries
const debouncedFilters = useDebouncedValue(filters, 300);

useEffect(() => {
  refetch({ filters: debouncedFilters });
}, [debouncedFilters]);
```

### 5.3 Empty State Handling

When filters result in no matches:
- Show "No apartments match your filters" message
- Display suggestion to relax filters
- Keep hex grid visible but empty (grayed out hexes)

### 5.4 URL State Persistence

Store filter state in URL for shareability:
```
https://app.example.com/?cities=Helsinki,Espoo&minRooms=2&maxRooms=4&minPrice=100000
```

---

## 6. Testing Strategy

### 6.1 Unit Tests

- Filter state management
- Query builder functions
- Value normalization (Finnish to enum)

### 6.2 Integration Tests

- GraphQL resolver with various filter combinations
- Empty result handling
- Invalid filter values

### 6.3 E2E Tests

- Full filter workflow in browser
- URL state persistence
- Filter reset functionality

---

## 7. Rollout Plan

### Week 1: Phase 1 Implementation
- GraphQL schema changes
- Basic filter panel (cities, rooms, price, size)
- Integration with map

### Week 2: Phase 1 Completion + Phase 2 Start
- Complete Phase 1 UI polish
- Begin schema migration
- Add building type and condition filters

### Week 3: Phase 2 + Phase 3
- Complete ownership type fields
- Enhance scraper to capture new data
- Add ownership type UI

### Week 4: Testing + Polish
- Full integration testing
- Performance optimization if needed
- Documentation updates

---

## 8. Success Metrics

1. **Functionality**: All specified filters work correctly
2. **Performance**: Filter queries return in <500ms
3. **UX**: Filter panel is intuitive and responsive
4. **Data Quality**: >90% of listings have ownership_type populated

---

## Appendix A: Oikotie Detail Page Data Locations

Based on typical Oikotie listing pages, data can be found in:

1. **JSON-LD Script Tags**: Structured data with coordinates, price, address
2. **Table Elements**: Property details in `<dt>/<dd>` pairs
3. **Data Attributes**: Some values in `data-*` attributes
4. **CSS Classes**: Values often have semantic class names

Example detail page structure:
```html
<dl class="property-details">
  <dt>Asumistyyppi</dt>
  <dd>Omistus</dd>

  <dt>Tontin omistus</dt>
  <dd>Oma</dd>

  <dt>Lämmitys</dt>
  <dd>Kaukolämpö</dd>

  <dt>Energialuokka</dt>
  <dd>C</dd>

  <dt>Yhtiövastike</dt>
  <dd>350 €/kk</dd>
</dl>
```

---

## Appendix B: GraphQL Filter Example

```graphql
query GetFilteredHexGrid {
  hexGrid(
    resolution: 6,
    bbox: [60.15, 24.8, 60.3, 25.2],
    filters: {
      cities: ["Helsinki"],
      minRooms: 2,
      maxRooms: 4,
      minPrice: 100000,
      maxPrice: 400000,
      buildingTypes: ["kerrostalo", "rivitalo"],
      hasBalcony: true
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
```
