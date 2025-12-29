import { GraphQLScalarType, Kind } from 'graphql';
import type { Resolvers } from './generated/graphql';
import type { Context } from './context';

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
    hexGrid: async (_, { resolution, bbox }, { dbClient }) => {
      const [minLat, minLon, maxLat, maxLon] = bbox;

      // Query the materialized view for the requested resolution
      const tableName = `apartments_per_hex_r${resolution}`;
      const h3ResColumn = `h3_res${resolution}`;

      // Query aggregated apartment data
      const query = `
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

      console.log('[GraphQL] Hex grid query (resolution', resolution, '):', query);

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
    hexSummary: async (_, { h3Index, resolution }, { dbClient }) => {
      const h3ResColumn = `h3_res${resolution}`;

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
        ORDER BY last_updated DESC
        LIMIT 5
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
    apartmentStats: async (_, __, { dbClient }) => {
      const query = `
        SELECT
          count() as totalListings,
          uniq(listing_id) as uniqueApartments,
          avg(price_per_m2) as avgPricePerSqm
        FROM apartment_listings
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
      const hexCountQuery = `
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
