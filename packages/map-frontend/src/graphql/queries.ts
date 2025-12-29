import { gql } from '@apollo/client';

/**
 * Fetch latest apartment listings within a bounding box
 */
export const GET_LATEST_APARTMENT_LISTINGS = gql`
  query GetLatestApartmentListings($bbox: [Float!]!, $limit: Int, $filters: ApartmentFilters) {
    latestApartmentListings(bbox: $bbox, limit: $limit, filters: $filters) {
      listingId
      latitude
      longitude
      price
      pricePerSqm
      size
      rooms
      address
      city
      lastUpdated
      url
    }
  }
`;

/**
 * Fetch aggregated apartment data for hexagonal grid visualization
 */
export const GET_HEX_GRID = gql`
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

/**
 * Fetch apartment statistics
 */
export const GET_APARTMENT_STATS = gql`
  query GetApartmentStats($filters: ApartmentFilters) {
    apartmentStats(filters: $filters) {
      totalListings
      uniqueApartments
      avgPricePerSqm
      hexagonsWithData
    }
  }
`;

/**
 * Fetch detailed summary for a specific hexagon
 */
export const GET_HEX_SUMMARY = gql`
  query GetHexSummary($h3Index: String!, $resolution: Int!, $filters: ApartmentFilters) {
    hexSummary(h3Index: $h3Index, resolution: $resolution, filters: $filters) {
      h3Index
      apartmentCount
      avgPricePerSqm
      minPricePerSqm
      maxPricePerSqm
      avgPrice
      minPrice
      maxPrice
      avgSize
      minSize
      maxSize
      avgRooms
      recentListings {
        listingId
        price
        pricePerSqm
        size
        rooms
        address
        url
      }
    }
  }
`;

/**
 * Fetch available filter options for UI dropdowns
 */
export const GET_FILTER_OPTIONS = gql`
  query GetFilterOptions {
    filterOptions {
      cities
      buildingTypes
      conditions
      minPrice
      maxPrice
      minSize
      maxSize
      minYearBuilt
      maxYearBuilt
      minRooms
      maxRooms
      ownershipTypes
      plotOwnership
      heatingTypes
      energyClasses
    }
  }
`;

// ============================================================================
// Legacy queries - deprecated but maintained for compatibility
// ============================================================================

/**
 * @deprecated Use GET_LATEST_APARTMENT_LISTINGS instead
 */
export const GET_LATEST_POSITIONS = gql`
  query GetLatestPositions($bbox: [Float!]!, $since: DateTime!) {
    latestAircraftPositions(bbox: $bbox, since: $since) {
      icao24
      latitude
      longitude
      altitude
      lastSeen
    }
  }
`;

/**
 * @deprecated Use GET_APARTMENT_STATS instead
 */
export const GET_FLIGHT_STATS = gql`
  query GetFlightStats {
    flightStats {
      totalEvents
      uniqueFlights
    }
  }
`;
