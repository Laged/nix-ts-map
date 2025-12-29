import { GraphQLScalarType, Kind } from 'graphql';
import type { Resolvers, ApartmentFilters } from './generated/graphql';
import type { Context } from './context';

/**
 * Build WHERE clause conditions from filters
 */
function buildFilterConditions(filters: ApartmentFilters | null | undefined): string[] {
  const conditions: string[] = [];

  if (!filters) return conditions;

  // City filter
  if (filters.cities && filters.cities.length > 0) {
    const cityList = filters.cities.map(c => `'${c.replace(/'/g, "''")}'`).join(',');
    conditions.push(`city IN (${cityList})`);
  }

  // Rooms range
  if (filters.minRooms != null) {
    conditions.push(`rooms >= ${filters.minRooms}`);
  }
  if (filters.maxRooms != null) {
    conditions.push(`rooms <= ${filters.maxRooms}`);
  }

  // Price range
  if (filters.minPrice != null) {
    conditions.push(`price >= ${filters.minPrice}`);
  }
  if (filters.maxPrice != null) {
    conditions.push(`price <= ${filters.maxPrice}`);
  }

  // Size range
  if (filters.minSize != null) {
    conditions.push(`size_m2 >= ${filters.minSize}`);
  }
  if (filters.maxSize != null) {
    conditions.push(`size_m2 <= ${filters.maxSize}`);
  }

  // Building type filter
  if (filters.buildingTypes && filters.buildingTypes.length > 0) {
    const typeList = filters.buildingTypes.map(t => `'${t.replace(/'/g, "''")}'`).join(',');
    conditions.push(`building_type IN (${typeList})`);
  }

  // Year built range
  if (filters.minYearBuilt != null) {
    conditions.push(`year_built >= ${filters.minYearBuilt}`);
  }
  if (filters.maxYearBuilt != null) {
    conditions.push(`year_built <= ${filters.maxYearBuilt}`);
  }

  // Condition filter
  if (filters.conditions && filters.conditions.length > 0) {
    const condList = filters.conditions.map(c => `'${c.replace(/'/g, "''")}'`).join(',');
    conditions.push(`condition IN (${condList})`);
  }

  // Feature filters (boolean)
  if (filters.hasBalcony === true) {
    conditions.push(`has_balcony = 1`);
  }
  if (filters.hasElevator === true) {
    conditions.push(`has_elevator = 1`);
  }
  if (filters.hasSauna === true) {
    conditions.push(`has_sauna = 1`);
  }
  if (filters.hasParking === true) {
    conditions.push(`has_parking = 1`);
  }

  // Ownership type filter (Phase 2)
  if (filters.ownershipTypes && filters.ownershipTypes.length > 0) {
    const typeList = filters.ownershipTypes.map(t => `'${t.replace(/'/g, "''")}'`).join(',');
    conditions.push(`ownership_type IN (${typeList})`);
  }

  // Plot ownership filter (Phase 2)
  if (filters.plotOwnership && filters.plotOwnership.length > 0) {
    const plotList = filters.plotOwnership.map(p => `'${p.replace(/'/g, "''")}'`).join(',');
    conditions.push(`plot_ownership IN (${plotList})`);
  }

  // Heating type filter (Phase 2)
  if (filters.heatingTypes && filters.heatingTypes.length > 0) {
    const heatList = filters.heatingTypes.map(h => `'${h.replace(/'/g, "''")}'`).join(',');
    conditions.push(`heating_type IN (${heatList})`);
  }

  // Energy class filter (Phase 2)
  if (filters.energyClasses && filters.energyClasses.length > 0) {
    const energyList = filters.energyClasses.map(e => `'${e.replace(/'/g, "''")}'`).join(',');
    conditions.push(`energy_class IN (${energyList})`);
  }

  // New construction filter (Phase 2)
  if (filters.isNewConstruction === true) {
    conditions.push(`is_new_construction = 1`);
  }

  return conditions;
}

/**
 * DateTime scalar resolver
 */
const DateTimeScalar = new GraphQLScalarType({
  name: 'DateTime',
  description: 'DateTime scalar type',
  serialize(value: unknown): number {
    if (value instanceof Date) {
      return Math.floor(value.getTime() / 1000);
    }
    if (typeof value === 'number') {
      return value;
    }
    throw new Error('DateTime cannot represent value: ' + value);
  },
  parseValue(value: unknown): Date {
    if (typeof value === 'number') {
      return new Date(value * 1000);
    }
    throw new Error('DateTime cannot parse value: ' + value);
  },
  parseLiteral(ast): Date {
    if (ast.kind === Kind.INT) {
      return new Date(parseInt(ast.value, 10) * 1000);
    }
    throw new Error('DateTime cannot parse literal: ' + ast);
  },
});

/**
 * GraphQL resolvers
 */
export const resolvers: Resolvers<Context> = {
  DateTime: DateTimeScalar,

  Query: {
    /**
     * Fetch latest apartment listings within a bounding box
     */
    latestApartmentListings: async (_, { bbox, limit }, { dbClient }) => {
      const [minLat, minLon, maxLat, maxLon] = bbox;
      const listingLimit = limit ?? 1000;

      const query = `
        SELECT
          listing_id,
          latitude,
          longitude,
          current_price as price,
          current_price_per_m2 as price_per_m2,
          size_m2,
          rooms,
          last_updated
        FROM latest_apartment_prices FINAL
        WHERE latitude >= ${minLat}
          AND latitude <= ${maxLat}
          AND longitude >= ${minLon}
          AND longitude <= ${maxLon}
        ORDER BY last_updated DESC
        LIMIT ${listingLimit}
      `;

      console.log('[GraphQL] Latest apartment listings query:', query);

      const result = await dbClient.query({
        query,
        format: 'JSONEachRow',
      });

      const data = await result.json<Array<{
        listing_id: string;
        latitude: number;
        longitude: number;
        price: number;
        price_per_m2: number;
        size_m2: number;
        rooms: number;
        last_updated: string;
      }>>();

      console.log('[GraphQL] Latest apartment listings result:', data.length, 'listings');
      if (data.length > 0) {
        console.log('[GraphQL] Sample listing data:', data.slice(0, 3));
      }

      // Get full listing details for address, city, url
      const listingIds = data.map(d => `'${d.listing_id}'`).join(',');
      let detailsMap: Map<string, { address: string; city: string; listing_url: string }> = new Map();

      if (data.length > 0) {
        const detailsQuery = `
          SELECT
            listing_id,
            address,
            city,
            listing_url
          FROM apartment_listings FINAL
          WHERE listing_id IN (${listingIds})
        `;

        const detailsResult = await dbClient.query({
          query: detailsQuery,
          format: 'JSONEachRow',
        });

        const detailsData = await detailsResult.json<Array<{
          listing_id: string;
          address: string;
          city: string;
          listing_url: string;
        }>>();

        detailsData.forEach(d => {
          detailsMap.set(d.listing_id, {
            address: d.address,
            city: d.city,
            listing_url: d.listing_url,
          });
        });
      }

      return data.map((row) => {
        const details = detailsMap.get(row.listing_id);
        return {
          listingId: row.listing_id,
          latitude: row.latitude,
          longitude: row.longitude,
          price: row.price,
          pricePerSqm: row.price_per_m2,
          size: row.size_m2,
          rooms: row.rooms,
          address: details?.address || null,
          city: details?.city || null,
          lastUpdated: Math.floor(new Date(row.last_updated).getTime() / 1000),
          url: details?.listing_url || null,
        };
      });
    },

    /**
     * Fetch aggregated apartment data for hexagonal grid visualization
     */
    hexGrid: async (_, { resolution, bbox, filters }, { dbClient }) => {
      const [minLat, minLon, maxLat, maxLon] = bbox;
      const h3ResColumn = `h3_res${resolution}`;

      // Build filter conditions
      const filterConditions = buildFilterConditions(filters);
      const hasFilters = filterConditions.length > 0;

      let query: string;

      if (hasFilters) {
        // When filters are applied, query raw apartment_listings table
        // to allow filtering on columns not in the materialized view
        const filterWhere = filterConditions.length > 0
          ? 'AND ' + filterConditions.join(' AND ')
          : '';

        query = `
          SELECT
            ${h3ResColumn} as h3Index,
            count() as apartmentCount,
            avg(price_per_m2) as avgPricePerSqm,
            avg(price) as avgPrice,
            avg(size_m2) as avgSize,
            avg(rooms) as avgRooms
          FROM apartment_listings FINAL
          WHERE ${h3ResColumn} != ''
            AND ${h3ResColumn} != 'test'
            AND length(${h3ResColumn}) > 0
            AND price > 0
            AND size_m2 > 0
            ${filterWhere}
          GROUP BY h3Index
          HAVING apartmentCount > 0
        `;
      } else {
        // No filters - use materialized view for faster queries
        const tableName = `apartments_per_hex_r${resolution}`;
        query = `
          SELECT
            ${h3ResColumn} as h3Index,
            countMerge(apartment_count) as apartmentCount,
            avgMerge(avg_price_per_m2) as avgPricePerSqm,
            avgMerge(avg_price) as avgPrice,
            avgMerge(avg_size_m2) as avgSize,
            avgMerge(avg_rooms) as avgRooms
          FROM ${tableName} FINAL
          WHERE ${h3ResColumn} != ''
            AND ${h3ResColumn} != 'test'
            AND length(${h3ResColumn}) > 0
          GROUP BY h3Index
          HAVING apartmentCount > 0
        `;
      }

      console.log('[GraphQL] Hex grid query (resolution', resolution, ', filters:', hasFilters ? 'yes' : 'no', '):', query);

      const result = await dbClient.query({
        query,
        format: 'JSONEachRow',
      });

      const data = await result.json<Array<{
        h3Index: string;
        apartmentCount: number;
        avgPricePerSqm: number;
        avgPrice: number;
        avgSize: number;
        avgRooms: number;
      }>>();

      console.log('[GraphQL] Hex grid query result (r' + resolution + '):', data.length, 'hexes');
      if (data.length > 0) {
        console.log('[GraphQL] Sample hex data:', data.slice(0, 3));
      }

      return data.map((row) => ({
        h3Index: row.h3Index,
        apartmentCount: row.apartmentCount,
        avgPricePerSqm: row.avgPricePerSqm || 0,
        avgPrice: row.avgPrice || 0,
        avgSize: row.avgSize || 0,
        avgRooms: row.avgRooms || 0,
      }));
    },

    /**
     * Fetch detailed summary for a specific hexagon
     */
    hexSummary: async (_, { h3Index, resolution, filters }, { dbClient }) => {
      const h3ResColumn = `h3_res${resolution}`;

      // Build filter conditions
      const filterConditions = buildFilterConditions(filters);
      const filterWhere = filterConditions.length > 0
        ? 'AND ' + filterConditions.join(' AND ')
        : '';

      // Get aggregated stats for this hex
      const statsQuery = `
        SELECT
          count() as apartmentCount,
          avg(price_per_m2) as avgPricePerSqm,
          min(price_per_m2) as minPricePerSqm,
          max(price_per_m2) as maxPricePerSqm,
          avg(price) as avgPrice,
          min(price) as minPrice,
          max(price) as maxPrice,
          avg(size_m2) as avgSize,
          min(size_m2) as minSize,
          max(size_m2) as maxSize,
          avg(rooms) as avgRooms
        FROM apartment_listings FINAL
        WHERE ${h3ResColumn} = '${h3Index}'
          AND price > 0
          AND size_m2 > 0
          ${filterWhere}
      `;

      const statsResult = await dbClient.query({
        query: statsQuery,
        format: 'JSONEachRow',
      });

      const statsData = await statsResult.json<Array<{
        apartmentCount: number;
        avgPricePerSqm: number;
        minPricePerSqm: number;
        maxPricePerSqm: number;
        avgPrice: number;
        minPrice: number;
        maxPrice: number;
        avgSize: number;
        minSize: number;
        maxSize: number;
        avgRooms: number;
      }>>();

      if (!statsData[0] || statsData[0].apartmentCount === 0) {
        return null;
      }

      // Get recent listings in this hex
      const listingsQuery = `
        SELECT
          listing_id,
          latitude,
          longitude,
          price,
          price_per_m2,
          size_m2,
          rooms,
          address,
          city,
          listing_url,
          last_updated
        FROM apartment_listings FINAL
        WHERE ${h3ResColumn} = '${h3Index}'
          AND price > 0
          ${filterWhere}
        ORDER BY last_updated DESC
        LIMIT 20
      `;

      const listingsResult = await dbClient.query({
        query: listingsQuery,
        format: 'JSONEachRow',
      });

      const listingsData = await listingsResult.json<Array<{
        listing_id: string;
        latitude: number;
        longitude: number;
        price: number;
        price_per_m2: number;
        size_m2: number;
        rooms: number;
        address: string;
        city: string;
        listing_url: string;
        last_updated: string;
      }>>();

      const stats = statsData[0];

      return {
        h3Index,
        apartmentCount: stats.apartmentCount,
        avgPricePerSqm: Math.round(stats.avgPricePerSqm || 0),
        minPricePerSqm: Math.round(stats.minPricePerSqm || 0),
        maxPricePerSqm: Math.round(stats.maxPricePerSqm || 0),
        avgPrice: Math.round(stats.avgPrice || 0),
        minPrice: Math.round(stats.minPrice || 0),
        maxPrice: Math.round(stats.maxPrice || 0),
        avgSize: Math.round((stats.avgSize || 0) * 10) / 10,
        minSize: Math.round((stats.minSize || 0) * 10) / 10,
        maxSize: Math.round((stats.maxSize || 0) * 10) / 10,
        avgRooms: Math.round((stats.avgRooms || 0) * 10) / 10,
        recentListings: listingsData.map((row) => ({
          listingId: row.listing_id,
          latitude: row.latitude,
          longitude: row.longitude,
          price: row.price,
          pricePerSqm: row.price_per_m2,
          size: row.size_m2,
          rooms: row.rooms,
          address: row.address || null,
          city: row.city || null,
          lastUpdated: Math.floor(new Date(row.last_updated).getTime() / 1000),
          url: row.listing_url || null,
        })),
      };
    },

    /**
     * Fetch apartment statistics
     */
    apartmentStats: async (_, { filters }, { dbClient }) => {
      // Build filter conditions
      const filterConditions = buildFilterConditions(filters);
      const filterWhere = filterConditions.length > 0
        ? 'WHERE ' + filterConditions.join(' AND ')
        : '';

      const query = `
        SELECT
          count() as totalListings,
          uniq(listing_id) as uniqueApartments,
          avg(price_per_m2) as avgPricePerSqm
        FROM apartment_listings FINAL
        ${filterWhere}
      `;

      const result = await dbClient.query({
        query,
        format: 'JSONEachRow',
      });

      const data = await result.json<Array<{
        totalListings: number;
        uniqueApartments: number;
        avgPricePerSqm: number;
      }>>();

      // Count hexagons with data at resolution 6
      const hexCountQuery = filterConditions.length > 0
        ? `
          SELECT uniq(h3_res6) as hexCount
          FROM apartment_listings FINAL
          WHERE h3_res6 != '' AND h3_res6 != 'test'
            AND ${filterConditions.join(' AND ')}
        `
        : `
          SELECT count() as hexCount
          FROM apartments_per_hex_r6
          WHERE h3_res6 != '' AND h3_res6 != 'test'
        `;

      const hexResult = await dbClient.query({
        query: hexCountQuery,
        format: 'JSONEachRow',
      });

      const hexData = await hexResult.json<Array<{ hexCount: number }>>();

      return {
        totalListings: data[0]?.totalListings || 0,
        uniqueApartments: data[0]?.uniqueApartments || 0,
        avgPricePerSqm: Math.round(data[0]?.avgPricePerSqm || 0),
        hexagonsWithData: hexData[0]?.hexCount || 0,
      };
    },

    /**
     * Fetch available filter options for UI dropdowns
     */
    filterOptions: async (_, __, { dbClient }) => {
      // Get distinct cities
      const citiesQuery = `
        SELECT DISTINCT city
        FROM apartment_listings
        WHERE city != ''
        ORDER BY city
      `;

      // Get distinct building types
      const buildingTypesQuery = `
        SELECT DISTINCT building_type
        FROM apartment_listings
        WHERE building_type != ''
        ORDER BY building_type
      `;

      // Get distinct conditions
      const conditionsQuery = `
        SELECT DISTINCT condition
        FROM apartment_listings
        WHERE condition != ''
        ORDER BY condition
      `;

      // Get distinct ownership types (Phase 2)
      const ownershipTypesQuery = `
        SELECT DISTINCT ownership_type
        FROM apartment_listings
        WHERE ownership_type != ''
        ORDER BY ownership_type
      `;

      // Get distinct plot ownership options (Phase 2)
      const plotOwnershipQuery = `
        SELECT DISTINCT plot_ownership
        FROM apartment_listings
        WHERE plot_ownership != ''
        ORDER BY plot_ownership
      `;

      // Get distinct heating types (Phase 2)
      const heatingTypesQuery = `
        SELECT DISTINCT heating_type
        FROM apartment_listings
        WHERE heating_type != ''
        ORDER BY heating_type
      `;

      // Get distinct energy classes (Phase 2)
      const energyClassesQuery = `
        SELECT DISTINCT energy_class
        FROM apartment_listings
        WHERE energy_class != ''
        ORDER BY energy_class
      `;

      // Get price, size, year, and rooms ranges
      const rangesQuery = `
        SELECT
          min(price) as minPrice,
          max(price) as maxPrice,
          min(size_m2) as minSize,
          max(size_m2) as maxSize,
          min(year_built) as minYearBuilt,
          max(year_built) as maxYearBuilt,
          min(rooms) as minRooms,
          max(rooms) as maxRooms
        FROM apartment_listings
        WHERE price > 0 AND size_m2 > 0
      `;

      // Execute all queries in parallel
      const [
        citiesResult,
        buildingTypesResult,
        conditionsResult,
        ownershipTypesResult,
        plotOwnershipResult,
        heatingTypesResult,
        energyClassesResult,
        rangesResult
      ] = await Promise.all([
        dbClient.query({ query: citiesQuery, format: 'JSONEachRow' }),
        dbClient.query({ query: buildingTypesQuery, format: 'JSONEachRow' }),
        dbClient.query({ query: conditionsQuery, format: 'JSONEachRow' }),
        dbClient.query({ query: ownershipTypesQuery, format: 'JSONEachRow' }),
        dbClient.query({ query: plotOwnershipQuery, format: 'JSONEachRow' }),
        dbClient.query({ query: heatingTypesQuery, format: 'JSONEachRow' }),
        dbClient.query({ query: energyClassesQuery, format: 'JSONEachRow' }),
        dbClient.query({ query: rangesQuery, format: 'JSONEachRow' }),
      ]);

      const [
        citiesData,
        buildingTypesData,
        conditionsData,
        ownershipTypesData,
        plotOwnershipData,
        heatingTypesData,
        energyClassesData,
        rangesData
      ] = await Promise.all([
        citiesResult.json<Array<{ city: string }>>(),
        buildingTypesResult.json<Array<{ building_type: string }>>(),
        conditionsResult.json<Array<{ condition: string }>>(),
        ownershipTypesResult.json<Array<{ ownership_type: string }>>(),
        plotOwnershipResult.json<Array<{ plot_ownership: string }>>(),
        heatingTypesResult.json<Array<{ heating_type: string }>>(),
        energyClassesResult.json<Array<{ energy_class: string }>>(),
        rangesResult.json<Array<{
          minPrice: number;
          maxPrice: number;
          minSize: number;
          maxSize: number;
          minYearBuilt: number;
          maxYearBuilt: number;
          minRooms: number;
          maxRooms: number;
        }>>(),
      ]);

      const ranges = rangesData[0] || {
        minPrice: 0,
        maxPrice: 2000000,
        minSize: 10,
        maxSize: 500,
        minYearBuilt: 1900,
        maxYearBuilt: new Date().getFullYear(),
        minRooms: 1,
        maxRooms: 10,
      };

      return {
        cities: citiesData.map(c => c.city),
        buildingTypes: buildingTypesData.map(b => b.building_type),
        conditions: conditionsData.map(c => c.condition),
        ownershipTypes: ownershipTypesData.map(o => o.ownership_type),
        plotOwnership: plotOwnershipData.map(p => p.plot_ownership),
        heatingTypes: heatingTypesData.map(h => h.heating_type),
        energyClasses: energyClassesData.map(e => e.energy_class),
        minPrice: ranges.minPrice || 0,
        maxPrice: ranges.maxPrice || 2000000,
        minSize: ranges.minSize || 10,
        maxSize: ranges.maxSize || 500,
        minYearBuilt: ranges.minYearBuilt || 1900,
        maxYearBuilt: ranges.maxYearBuilt || new Date().getFullYear(),
        minRooms: ranges.minRooms || 1,
        maxRooms: ranges.maxRooms || 10,
      };
    },

    // ========================================================================
    // Legacy flight endpoints - deprecated but maintained for compatibility
    // ========================================================================

    /**
     * @deprecated Use latestApartmentListings instead
     */
    latestAircraftPositions: async (_, { bbox, since }, { dbClient }) => {
      const [minLat, minLon, maxLat, maxLon] = bbox;

      const query = `
        SELECT
          icao24,
          latest_lat as latitude,
          latest_lon as longitude,
          latest_alt as altitude,
          last_seen
        FROM latest_flight_positions FINAL
        WHERE latest_lat >= ${minLat}
          AND latest_lat <= ${maxLat}
          AND latest_lon >= ${minLon}
          AND latest_lon <= ${maxLon}
        ORDER BY last_seen DESC
      `;

      console.log('[GraphQL] Legacy: Latest positions query:', query);

      const result = await dbClient.query({
        query,
        format: 'JSONEachRow',
      });

      const data = await result.json<Array<{
        icao24: string;
        latitude: number;
        longitude: number;
        altitude: number;
        last_seen: string;
      }>>();

      return data.map((row) => ({
        icao24: row.icao24,
        latitude: row.latitude,
        longitude: row.longitude,
        altitude: row.altitude,
        lastSeen: Math.floor(new Date(row.last_seen).getTime() / 1000),
      }));
    },

    /**
     * @deprecated Use apartmentStats instead
     */
    flightStats: async (_, __, { dbClient }) => {
      const query = `
        SELECT
          count() as totalEvents,
          uniq(icao24) as uniqueFlights
        FROM flight_events
      `;

      const result = await dbClient.query({
        query,
        format: 'JSONEachRow',
      });

      const data = await result.json<Array<{
        totalEvents: number;
        uniqueFlights: number;
      }>>();

      return {
        totalEvents: data[0]?.totalEvents || 0,
        uniqueFlights: data[0]?.uniqueFlights || 0,
      };
    },
  },
};
