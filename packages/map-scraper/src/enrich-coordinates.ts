#!/usr/bin/env bun
/**
 * Coordinate Enrichment Script
 *
 * This script visits the detail page of each listing in the database
 * to fetch exact coordinates from the JSON-LD structured data.
 *
 * Run: bun run src/enrich-coordinates.ts
 */

import { chromium, type Browser, type Page } from 'playwright';
import { createClient, type ClickHouseClient } from '@clickhouse/client';
import * as h3 from 'h3-js';
import { config } from './config';

interface ListingToEnrich {
  listing_id: string;
  listing_url: string;
  current_lat: number;
  current_lon: number;
  city: string;
}

interface DetailedListingData {
  latitude: number | null;
  longitude: number | null;
  address: string;
  district: string;
  postalCode: string;
}

/**
 * Initialize ClickHouse client
 */
function createClickHouseClient(): ClickHouseClient {
  return createClient({
    host: `http://${config.clickhouse.host}:${config.clickhouse.port}`,
    username: config.clickhouse.username,
    password: config.clickhouse.password,
    database: config.clickhouse.database,
  });
}

/**
 * Extract detailed location data from a listing detail page using JSON-LD
 */
async function extractDetailedListingData(page: Page, url: string): Promise<DetailedListingData | null> {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(1000);

    const jsonLdData = await page.evaluate(() => {
      const scripts = document.querySelectorAll('script[type="application/ld+json"]');
      for (const script of scripts) {
        try {
          const data = JSON.parse(script.textContent || '');
          if (data['@type'] === 'Product' || data['@type'] === 'RealEstateListing' || data.geo) {
            return data;
          }
          if (data['@graph']) {
            for (const item of data['@graph']) {
              if (item.geo || item.address) {
                return item;
              }
            }
          }
        } catch {
          // Skip invalid JSON
        }
      }
      return null;
    });

    if (!jsonLdData) {
      return null;
    }

    const geo = jsonLdData.geo || {};
    const latitude = geo.latitude ? parseFloat(geo.latitude) : null;
    const longitude = geo.longitude ? parseFloat(geo.longitude) : null;

    const addr = jsonLdData.address || {};
    const streetAddress = addr.streetAddress || '';
    const postalCode = addr.postalCode || '';
    const addressLocality = addr.addressLocality || '';

    const localityParts = addressLocality.split(',').map((s: string) => s.trim());
    const district = localityParts[0] || '';

    return {
      latitude,
      longitude,
      address: streetAddress,
      district,
      postalCode,
    };
  } catch (error) {
    console.error(`Error extracting details from ${url}:`, error);
    return null;
  }
}

/**
 * Get listings that need coordinate enrichment
 * These are listings clustered at city centers (likely fallback coords)
 */
async function getListingsToEnrich(client: ClickHouseClient, limit: number = 100): Promise<ListingToEnrich[]> {
  // Find listings with common "fallback" H3 indexes (city centers)
  // These are the hex IDs where most listings are clustered due to fallback geocoding
  const result = await client.query({
    query: `
      SELECT
        listing_id,
        listing_url,
        latitude as current_lat,
        longitude as current_lon,
        city
      FROM apartment_listings
      WHERE
        listing_url != '' AND
        length(listing_url) > 0 AND
        h3_res6 IN (
          SELECT h3_res6
          FROM apartment_listings
          GROUP BY h3_res6
          HAVING count(*) > 50
        )
      ORDER BY last_updated DESC
      LIMIT ${limit}
    `,
    format: 'JSONEachRow',
  });

  return result.json<ListingToEnrich[]>();
}

/**
 * Update listing coordinates in the database using ALTER TABLE UPDATE
 */
async function updateListingCoordinates(
  client: ClickHouseClient,
  listingId: string,
  latitude: number,
  longitude: number,
  address: string
): Promise<void> {
  // Generate H3 indexes for all resolutions
  const h3_res0 = h3.latLngToCell(latitude, longitude, 0);
  const h3_res1 = h3.latLngToCell(latitude, longitude, 1);
  const h3_res2 = h3.latLngToCell(latitude, longitude, 2);
  const h3_res3 = h3.latLngToCell(latitude, longitude, 3);
  const h3_res4 = h3.latLngToCell(latitude, longitude, 4);
  const h3_res5 = h3.latLngToCell(latitude, longitude, 5);
  const h3_res6 = h3.latLngToCell(latitude, longitude, 6);
  const h3_res7 = h3.latLngToCell(latitude, longitude, 7);
  const h3_res8 = h3.latLngToCell(latitude, longitude, 8);
  const h3_res9 = h3.latLngToCell(latitude, longitude, 9);
  const h3_res10 = h3.latLngToCell(latitude, longitude, 10);

  // Use ALTER TABLE UPDATE to update in-place (preserves all other columns)
  // Note: can't update last_updated as it's part of ORDER BY key
  const escapedAddress = address.replace(/'/g, "\\'");
  await client.command({
    query: `
      ALTER TABLE apartment_listings
      UPDATE
        latitude = ${latitude},
        longitude = ${longitude},
        address = '${escapedAddress}',
        h3_res0 = '${h3_res0}',
        h3_res1 = '${h3_res1}',
        h3_res2 = '${h3_res2}',
        h3_res3 = '${h3_res3}',
        h3_res4 = '${h3_res4}',
        h3_res5 = '${h3_res5}',
        h3_res6 = '${h3_res6}',
        h3_res7 = '${h3_res7}',
        h3_res8 = '${h3_res8}',
        h3_res9 = '${h3_res9}',
        h3_res10 = '${h3_res10}'
      WHERE listing_id = '${listingId}'
    `,
  });
}

async function main() {
  console.log('🔧 Coordinate Enrichment Script');
  console.log('================================');

  const client = createClickHouseClient();
  let browser: Browser | null = null;

  try {
    // Get listings that need enrichment
    const batchSize = parseInt(process.argv[2] || '50');
    console.log(`Fetching up to ${batchSize} listings that need coordinate enrichment...`);

    const listings = await getListingsToEnrich(client, batchSize);
    console.log(`Found ${listings.length} listings to enrich`);

    if (listings.length === 0) {
      console.log('No listings need enrichment!');
      return;
    }

    // Launch browser
    console.log('Launching browser...');
    const possiblePaths = [
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      '/etc/profiles/per-user/laged/bin/chromium',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/google-chrome',
    ].filter(Boolean) as string[];

    let executablePath: string | undefined;
    for (const path of possiblePaths) {
      if (await Bun.file(path).exists()) {
        executablePath = path;
        break;
      }
    }

    browser = await chromium.launch({
      headless: true,
      executablePath,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 720 },
    });

    const page = await context.newPage();

    let enriched = 0;
    let failed = 0;

    for (const listing of listings) {
      console.log(`\n[${enriched + failed + 1}/${listings.length}] Processing ${listing.listing_id}...`);

      const detailedData = await extractDetailedListingData(page, listing.listing_url);

      if (detailedData && detailedData.latitude && detailedData.longitude) {
        // Check if coordinates are significantly different from current
        const latDiff = Math.abs(detailedData.latitude - listing.current_lat);
        const lonDiff = Math.abs(detailedData.longitude - listing.current_lon);

        if (latDiff > 0.001 || lonDiff > 0.001) {
          await updateListingCoordinates(
            client,
            listing.listing_id,
            detailedData.latitude,
            detailedData.longitude,
            detailedData.address
          );
          console.log(`  ✓ Updated: ${detailedData.district} (${detailedData.latitude.toFixed(4)}, ${detailedData.longitude.toFixed(4)})`);
          console.log(`    Old: (${listing.current_lat.toFixed(4)}, ${listing.current_lon.toFixed(4)})`);
          enriched++;
        } else {
          console.log(`  = Coords already correct for ${listing.listing_id}`);
        }
      } else {
        console.log(`  ✗ Could not fetch coordinates for ${listing.listing_id}`);
        failed++;
      }

      // Rate limiting
      await page.waitForTimeout(500);
    }

    console.log('\n================================');
    console.log(`✓ Enriched: ${enriched}`);
    console.log(`✗ Failed: ${failed}`);
    console.log(`= Unchanged: ${listings.length - enriched - failed}`);

  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    if (browser) {
      await browser.close();
    }
    await client.close();
  }
}

main();
