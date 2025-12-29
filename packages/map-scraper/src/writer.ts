import { createClient, type ClickHouseClient } from '@clickhouse/client';
import type { FlightEventWithH3 } from '@map/shared';
import type { ApartmentListingWithH3 } from './providers/oikotie';
import { config } from './config';

/**
 * Initialize ClickHouse client
 */
export function createClickHouseClient(): ClickHouseClient {
  return createClient({
    host: `http://${config.clickhouse.host}:${config.clickhouse.port}`,
    username: config.clickhouse.username,
    password: config.clickhouse.password,
    database: config.clickhouse.database,
  });
}

/**
 * Format timestamp as 'YYYY-MM-DD HH:MM:SS' string for ClickHouse DateTime
 * ClickHouse DateTime can parse this format from JSONEachRow
 */
function formatTimestamp(unixSeconds: number): string {
  const date = new Date(unixSeconds * 1000);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  const seconds = String(date.getUTCSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

/**
 * Insert apartment listings into ClickHouse database
 *
 * @param client ClickHouse client instance
 * @param listings Array of ApartmentListingWithH3 objects to insert
 */
export async function insertApartmentListings(
  client: ClickHouseClient,
  listings: ApartmentListingWithH3[]
): Promise<void> {
  if (listings.length === 0) {
    return;
  }

  try {
    const now = formatTimestamp(Math.floor(Date.now() / 1000));

    await client.insert({
      table: 'apartment_listings',
      values: listings.map((listing) => ({
        // Core identifiers
        listing_id: listing.id,
        first_seen: formatTimestamp(listing.timestamp),
        last_updated: now,

        // Property details
        price: listing.price,
        price_per_m2: listing.size > 0 ? Math.round(listing.price / listing.size) : 0,
        size_m2: listing.size,
        rooms: listing.rooms,

        // Location data
        address: listing.address ?? '',
        postal_code: '', // Not available in current scraper, TODO: extract from address
        city: listing.city ?? '',
        latitude: listing.latitude,
        longitude: listing.longitude,

        // Building characteristics - from detail page extraction
        building_type: listing.buildingType ?? '',
        year_built: listing.yearBuilt ?? 0,
        condition: listing.condition ?? '',
        floor: 0,
        total_floors: 0,

        // Additional features - from detail page extraction
        has_balcony: false, // TODO: extract from detail page
        has_elevator: listing.hasElevator ?? false,
        has_sauna: listing.hasSauna ?? false,
        has_parking: false, // TODO: extract from detail page

        // Phase 2 fields - from detail page extraction
        ownership_type: listing.ownershipType ?? '',
        plot_ownership: listing.plotOwnership ?? '',
        heating_type: listing.heatingType ?? '',
        energy_class: listing.energyClass ?? '',
        is_new_construction: listing.isNewConstruction ?? false,

        // Metadata
        source: listing.source,
        scrape_timestamp: now,
        listing_url: listing.url ?? '',

        // H3 geospatial indexes at all resolutions
        h3_res0: listing.h3_res0,
        h3_res1: listing.h3_res1,
        h3_res2: listing.h3_res2,
        h3_res3: listing.h3_res3,
        h3_res4: listing.h3_res4,
        h3_res5: listing.h3_res5,
        h3_res6: listing.h3_res6,
        h3_res7: listing.h3_res7,
        h3_res8: listing.h3_res8,
        h3_res9: listing.h3_res9,
        h3_res10: listing.h3_res10,
      })),
      format: 'JSONEachRow',
    });

    console.log(`Inserted ${listings.length} apartment listings into ClickHouse`);
  } catch (error) {
    console.error('Error inserting apartment listings:', error);
    throw error;
  }
}

/**
 * Insert flight events into ClickHouse database
 * @deprecated Use insertApartmentListings for apartment data
 *
 * @param client ClickHouse client instance
 * @param events Array of FlightEventWithH3 objects to insert
 */
export async function insertFlightEvents(
  client: ClickHouseClient,
  events: FlightEventWithH3[]
): Promise<void> {
  if (events.length === 0) {
    return;
  }

  try {
    await client.insert({
      table: 'flight_events',
      values: events.map((event) => ({
        icao24: event.icao24,
        // ClickHouse DateTime expects format 'YYYY-MM-DD HH:MM:SS' when using JSONEachRow
        timestamp: formatTimestamp(event.timestamp),
        latitude: event.latitude,
        longitude: event.longitude,
        altitude: event.altitude,
        heading: event.heading,
        groundSpeed: event.groundSpeed,
        verticalRate: event.verticalRate,
        source: event.source,
        h3_res0: event.h3_res0,
        h3_res1: event.h3_res1,
        h3_res2: event.h3_res2,
        h3_res3: event.h3_res3,
        h3_res4: event.h3_res4,
        h3_res5: event.h3_res5,
        h3_res6: event.h3_res6,
        h3_res7: event.h3_res7,
        h3_res8: event.h3_res8,
        h3_res9: event.h3_res9,
        h3_res10: event.h3_res10,
      })),
      format: 'JSONEachRow',
    });
  } catch (error) {
    console.error('Error inserting flight events:', error);
    throw error;
  }
}

