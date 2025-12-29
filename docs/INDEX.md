# Documentation Index

This directory contains comprehensive documentation for the apartment price tracker architecture.

## Quick Navigation

### Architecture Documents
1. **[ARCHITECTURE_SUMMARY.md](./ARCHITECTURE_SUMMARY.md)** - Executive summary and overview
2. **[architecture-apartment-tracker.md](./architecture-apartment-tracker.md)** - Complete system architecture
3. **[data-architecture-apartment-types.md](./data-architecture-apartment-types.md)** - TypeScript interface specifications

### Migration & Implementation
4. **[migration-flight-to-apartment.md](./migration-flight-to-apartment.md)** - Migration guide from flight tracking
5. **[data-architecture-review.md](./data-architecture-review.md)** - Original architecture analysis

### Research
6. **[research/oikotie-scraping.md](./research/oikotie-scraping.md)** - Oikotie API research and scraping guide

---

## Document Summaries

### ARCHITECTURE_SUMMARY.md
**Purpose**: Executive overview of the data architecture design
**Audience**: Technical leads, architects, developers
**Key Sections**:
- Deliverables overview
- Key architectural decisions
- Database schema design
- GraphQL schema design
- Performance estimates
- Next steps for implementation

**Read this first** to understand the overall architecture.

### architecture-apartment-tracker.md
**Purpose**: Detailed system architecture and design patterns
**Audience**: Developers, system architects
**Key Sections**:
- System overview diagram
- Data flow pipelines
- Scalability considerations
- Technology stack
- Deployment strategies
- Monitoring and observability

**Read this** for implementation guidance and architectural patterns.

### data-architecture-apartment-types.md
**Purpose**: Complete TypeScript type definitions and specifications
**Audience**: Frontend and backend developers
**Key Sections**:
- Type definitions (ApartmentListing, HexPriceStats, etc.)
- ClickHouse schema design
- GraphQL schema preview
- Key differences from flight model
- Implementation considerations

**Read this** when implementing TypeScript code.

### migration-flight-to-apartment.md
**Purpose**: Step-by-step migration guide from flight tracking
**Audience**: Developers refactoring existing code
**Key Sections**:
- Type-to-type mapping
- Field-by-field comparison
- Database schema comparison
- GraphQL schema migration
- Scraper migration examples
- Frontend heatmap migration

**Read this** when adapting existing flight tracking code.

### research/oikotie-scraping.md
**Purpose**: Oikotie API research and scraping implementation
**Audience**: Backend developers, data engineers
**Key Sections**:
- API endpoint specifications
- Required headers and authentication
- Query parameters
- TypeScript interfaces for API responses
- Complete scraper implementation
- Rate limiting and error handling

**Read this** when implementing the Oikotie scraper.

---

## File Structure

```
docs/
├── INDEX.md                                 (this file)
├── ARCHITECTURE_SUMMARY.md                  (executive summary)
├── architecture-apartment-tracker.md        (system architecture)
├── data-architecture-apartment-types.md     (TypeScript types)
├── migration-flight-to-apartment.md         (migration guide)
├── data-architecture-review.md              (original analysis)
└── research/
    └── oikotie-scraping.md                 (API research)

../packages/map-shared/src/
├── apartment-types.ts                       (TypeScript interfaces)
├── types.ts                                 (legacy flight types)
└── index.ts                                 (package exports)
```

---

## Implementation Roadmap

Follow this sequence for implementing the apartment price tracker:

### Phase 1: Foundation (Week 1)
- [ ] Read ARCHITECTURE_SUMMARY.md
- [ ] Review apartment-types.ts interfaces
- [ ] Set up development environment
- [ ] Create database schema (db/init-apartment-db.sql)
- [ ] Test schema with sample data

### Phase 2: Data Acquisition (Week 2)
- [ ] Read research/oikotie-scraping.md
- [ ] Implement Oikotie scraper (packages/map-scraper/src/providers/oikotie.ts)
- [ ] Add H3 index calculation
- [ ] Test scraper with Helsinki listings
- [ ] Set up daily cron job

### Phase 3: API Layer (Week 3)
- [ ] Read data-architecture-apartment-types.md
- [ ] Define GraphQL schema for apartments
- [ ] Implement resolvers (latestApartments, hexPriceGrid)
- [ ] Add price aggregation queries
- [ ] Test API endpoints

### Phase 4: Frontend (Week 4)
- [ ] Read migration-flight-to-apartment.md
- [ ] Update color scale for price heatmap
- [ ] Modify tooltips for listing details
- [ ] Add price range filters
- [ ] Test map interactions

### Phase 5: Testing & Deployment (Week 5)
- [ ] Unit tests for price parsing
- [ ] Integration tests for scraper
- [ ] E2E tests for map visualization
- [ ] Deploy to production
- [ ] Monitor data quality

---

## Quick Reference

### TypeScript Types
```typescript
import type {
  ApartmentListing,
  ApartmentListingWithH3,
  HexPriceStats,
  LatestListing,
  PriceChangeEvent
} from '@map/shared';
```

### Database Tables
- `apartment_listings` - Main listing data
- `latest_listings` - Current state per property
- `price_per_hex_per_day_r8` - Aggregated price stats
- `price_change_events` - Price reduction tracking

### GraphQL Queries
- `latestApartments(bbox, status)` - Get active listings
- `hexPriceGrid(resolution, bbox, from, to)` - Get price heatmap
- `apartmentById(id)` - Get specific listing
- `priceHistory(id)` - Get price changes

### Key Metrics
- **Price per m²**: Primary heatmap metric
- **Days on market**: Liquidity indicator
- **Listing count**: Market activity
- **Price changes**: Market trends

---

## Support & Questions

For questions or clarifications:

1. Check the relevant documentation file
2. Review the TypeScript interface definitions
3. Examine the migration guide for examples
4. Consult the research documents for API details

## Version History

- **v1.0.0** (2025-12-28): Initial architecture design by Architect Agent
  - TypeScript interface definitions
  - Database schema design
  - GraphQL API specification
  - Migration guide from flight tracking
  - Complete system architecture

---

**Last Updated**: 2025-12-28
**Architect**: SPARC Architecture Agent
**Status**: Design Complete, Ready for Implementation
