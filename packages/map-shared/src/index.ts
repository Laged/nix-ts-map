/**
 * @map/shared - Shared TypeScript types for the geospatial data platform
 *
 * This package provides the single source of truth for data structures
 * used across the entire application stack (scraper, database, API, frontend).
 */

// Common types (used by both flight and apartment modules)
export type { H3Index } from './types';

// Flight tracking types (legacy)
export type {
  DataSource as FlightDataSource,
  FlightEvent,
  FlightEventWithH3,
  BaseFlightDetails,
  Fr24FlightDetails,
  OpenSkyFlightDetails,
  FlightDetails,
} from './types';

// Apartment listing types (new)
export type {
  DataSource as ApartmentDataSource,
  ListingStatus,
  PropertyType,
  ApartmentListing,
  ApartmentListingWithH3,
  HexPriceStats,
  LatestListing,
  PriceChangeEvent,
  OikotieResponse,
  OikotieCard,
} from './apartment-types';

