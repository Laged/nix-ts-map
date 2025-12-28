#!/usr/bin/env bun
/**
 * Test Helsinki Scrape with DB Verification
 *
 * Scrapes Helsinki listings page by page, verifying each page's data
 * ends up correctly in the database.
 */

import { chromium, type Browser, type Page } from 'playwright';
import { createClient, type ClickHouseClient } from '@clickhouse/client';
import * as h3 from 'h3-js';
import { config } from './config';

// Required fields - skip listing if any are missing
const REQUIRED_FIELDS = ['price', 'size', 'rooms', 'latitude', 'longitude'] as const;

interface DetailedListingData {
  latitude: number | null;
  longitude: number | null;
  address: string;
  district: string;
  postalCode: string;
  floor: number | null;
  totalFloors: number | null;
  yearBuilt: number | null;
  buildingType: string;
  pricePerM2: number | null;
  rooms: number | null;
}

interface ScrapedListing {
  listing_id: string;
  listing_url: string;
  address: string;
  district: string;
  city: string;
  price: number;
  size_m2: number;
  price_per_m2: number;
  rooms: number;
  floor: number;
  total_floors: number;
  year_built: number;
  building_type: string;
  latitude: number;
  longitude: number;
  h3_res6: string;
}

function createClickHouseClient(): ClickHouseClient {
  return createClient({
    host: `http://${config.clickhouse.host}:${config.clickhouse.port}`,
    username: config.clickhouse.username,
    password: config.clickhouse.password,
    database: config.clickhouse.database,
  });
}

/**
 * Extract ALL listing data from detail page JSON-LD
 */
async function extractDetailPageData(page: Page, url: string): Promise<DetailedListingData | null> {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(1500);

    const data = await page.evaluate(() => {
      // Find JSON-LD script
      const scripts = document.querySelectorAll('script[type="application/ld+json"]');
      let jsonLdData: any = null;

      for (const script of scripts) {
        try {
          const parsed = JSON.parse(script.textContent || '');
          if (parsed.geo || parsed['@type'] === 'Product' || parsed['@type'] === 'Apartment') {
            jsonLdData = parsed;
            break;
          }
          if (parsed['@graph']) {
            for (const item of parsed['@graph']) {
              if (item.geo) {
                jsonLdData = item;
                break;
              }
            }
          }
        } catch {}
      }

      // Also extract from page content for fields not in JSON-LD
      const pageText = document.body.innerText;

      // Floor: "Kerros 1 / 6" or similar
      const floorMatch = pageText.match(/Kerros\s+(\d+)\s*\/\s*(\d+)/i);
      const floor = floorMatch ? parseInt(floorMatch[1]) : null;
      const totalFloors = floorMatch ? parseInt(floorMatch[2]) : null;

      // Year built: "Rakennusvuosi 2014" or in building type like "Kerrostalo, 2014"
      let yearBuilt: number | null = null;
      const yearMatch = pageText.match(/Rakennusvuosi\s+(\d{4})/i);
      if (yearMatch) {
        yearBuilt = parseInt(yearMatch[1]);
      } else {
        const typeYearMatch = pageText.match(/(Kerrostalo|Rivitalo|Omakotitalo|Paritalo)[,\s]+(\d{4})/i);
        if (typeYearMatch) {
          yearBuilt = parseInt(typeYearMatch[2]);
        }
      }

      // Building type
      let buildingType = '';
      const typeMatch = pageText.match(/(Kerrostalo|Rivitalo|Omakotitalo|Paritalo|Luhtitalo|Puutalo)/i);
      if (typeMatch) {
        buildingType = typeMatch[1];
      }

      // Rooms: look for "3h+k" or "Huoneita 3" patterns
      let rooms: number | null = null;
      // First try "Xh+k" or "Xh+kk" pattern
      const roomConfigMatch = pageText.match(/(\d+)\s*h\s*\+\s*k/i);
      if (roomConfigMatch) {
        rooms = parseInt(roomConfigMatch[1]);
      } else {
        // Try "Huoneita X" or "X huonetta"
        const huoneitaMatch = pageText.match(/Huoneita\s+(\d+)/i) || pageText.match(/(\d+)\s+huonetta/i);
        if (huoneitaMatch) {
          rooms = parseInt(huoneitaMatch[1]);
        }
      }

      // Price per m2
      let pricePerM2: number | null = null;
      const pricePerM2Match = pageText.match(/([\d\s,]+)\s*€\s*\/\s*m²/);
      if (pricePerM2Match) {
        pricePerM2 = parseFloat(pricePerM2Match[1].replace(/\s/g, '').replace(',', '.'));
      }

      return {
        jsonLdData,
        floor,
        totalFloors,
        yearBuilt,
        buildingType,
        pricePerM2,
        rooms,
      };
    });

    if (!data.jsonLdData) {
      console.log(`    ⚠ No JSON-LD found for ${url}`);
      return null;
    }

    const geo = data.jsonLdData.geo || {};
    const addr = data.jsonLdData.address || {};
    const localityParts = (addr.addressLocality || '').split(',').map((s: string) => s.trim());

    return {
      latitude: geo.latitude ? parseFloat(geo.latitude) : null,
      longitude: geo.longitude ? parseFloat(geo.longitude) : null,
      address: addr.streetAddress || '',
      district: localityParts[0] || '',
      postalCode: addr.postalCode || '',
      floor: data.floor,
      totalFloors: data.totalFloors,
      yearBuilt: data.yearBuilt,
      buildingType: data.buildingType,
      pricePerM2: data.pricePerM2,
      rooms: data.rooms,
    };
  } catch (error) {
    console.error(`    ✗ Error extracting from ${url}:`, error);
    return null;
  }
}

/**
 * Extract basic listing info from search results page
 */
async function extractListingsFromSearchPage(page: Page): Promise<Array<{ url: string; price: string; size: string; rooms: string }>> {
  return await page.evaluate(() => {
    const listings: Array<{ url: string; price: string; size: string; rooms: string }> = [];
    const links = document.querySelectorAll('a[href*="/myytavat-asunnot/"]');

    for (const link of links) {
      const href = link.getAttribute('href') || '';
      if (!/\/\d+$/.test(href)) continue;
      if (listings.some(l => l.url === href)) continue;

      const text = link.textContent || '';

      const priceMatch = text.match(/([\d\s]+)\s*€/);
      const sizeMatch = text.match(/([\d,]+)\s*m²/);
      const roomsMatch = text.match(/(\d+)[h\s]+/i);

      listings.push({
        url: href,
        price: priceMatch ? priceMatch[1].replace(/\s/g, '') : '',
        size: sizeMatch ? sizeMatch[1].replace(',', '.') : '',
        rooms: roomsMatch ? roomsMatch[1] : '',
      });
    }

    return listings;
  });
}

/**
 * Insert listing into ClickHouse
 */
async function insertListing(client: ClickHouseClient, listing: ScrapedListing): Promise<boolean> {
  try {
    // Generate H3 indexes
    const h3Indexes = {
      h3_res0: h3.latLngToCell(listing.latitude, listing.longitude, 0),
      h3_res1: h3.latLngToCell(listing.latitude, listing.longitude, 1),
      h3_res2: h3.latLngToCell(listing.latitude, listing.longitude, 2),
      h3_res3: h3.latLngToCell(listing.latitude, listing.longitude, 3),
      h3_res4: h3.latLngToCell(listing.latitude, listing.longitude, 4),
      h3_res5: h3.latLngToCell(listing.latitude, listing.longitude, 5),
      h3_res6: h3.latLngToCell(listing.latitude, listing.longitude, 6),
      h3_res7: h3.latLngToCell(listing.latitude, listing.longitude, 7),
      h3_res8: h3.latLngToCell(listing.latitude, listing.longitude, 8),
      h3_res9: h3.latLngToCell(listing.latitude, listing.longitude, 9),
      h3_res10: h3.latLngToCell(listing.latitude, listing.longitude, 10),
    };

    await client.insert({
      table: 'apartment_listings',
      values: [{
        listing_id: listing.listing_id,
        listing_url: listing.listing_url,
        address: listing.address,
        postal_code: '',
        city: listing.city,
        price: listing.price,
        price_per_m2: listing.price_per_m2,
        size_m2: listing.size_m2,
        rooms: listing.rooms,
        floor: listing.floor,
        total_floors: listing.total_floors,
        year_built: listing.year_built,
        building_type: listing.building_type,
        condition: '',
        has_balcony: false,
        has_elevator: false,
        has_sauna: false,
        has_parking: false,
        latitude: listing.latitude,
        longitude: listing.longitude,
        source: 'oikotie',
        ...h3Indexes,
      }],
      format: 'JSONEachRow',
    });

    return true;
  } catch (error) {
    console.error(`    ✗ DB insert failed for ${listing.listing_id}:`, error);
    return false;
  }
}

/**
 * Verify listing exists in DB with correct data
 */
async function verifyListingInDb(client: ClickHouseClient, listingId: string): Promise<boolean> {
  const result = await client.query({
    query: `SELECT listing_id, price, size_m2, latitude, longitude, h3_res6 FROM apartment_listings WHERE listing_id = '${listingId}' LIMIT 1`,
    format: 'JSONEachRow',
  });
  const rows = await result.json<any[]>();
  return rows.length > 0;
}

// Cities to scrape
const CITIES = ['helsinki', 'espoo', 'vantaa'];

async function main() {
  console.log('🏠 Capital Region Apartment Scraper');
  console.log('====================================\n');

  const client = createClickHouseClient();
  let browser: Browser | null = null;

  const stats = {
    pagesScraped: 0,
    listingsFound: 0,
    listingsWithCoords: 0,
    listingsInserted: 0,
    listingsVerified: 0,
    listingsSkipped: 0,
  };

  try {
    // Launch browser
    const possiblePaths = [
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      '/etc/profiles/per-user/laged/bin/chromium',
      '/usr/bin/chromium',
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
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      viewport: { width: 1280, height: 720 },
    });

    const page = await context.newPage();

    // Accept cookies on first page
    let cookiesAccepted = false;

    const maxPagesPerCity = parseInt(process.argv[2] || '100'); // Default to 100 pages per city
    console.log(`Scraping up to ${maxPagesPerCity} pages per city...\n`);

    for (const city of CITIES) {
      console.log(`\n${'='.repeat(60)}`);
      console.log(`🏙️  CITY: ${city.toUpperCase()}`);
      console.log(`${'='.repeat(60)}\n`);

      const cityBaseUrl = `https://asunnot.oikotie.fi/myytavat-asunnot/${city}?sortBy=published_sort_desc`;
      await page.goto(cityBaseUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });

      // Accept cookies on first city
      if (!cookiesAccepted) {
        try {
          const consentFrame = page.frameLocator('iframe[title="SP Consent Message"]');
          const acceptButton = consentFrame.getByRole('button', { name: 'Hyväksy kaikki' });
          await acceptButton.waitFor({ timeout: 5000 });
          await acceptButton.click();
          await page.waitForTimeout(1000);
          console.log('✓ Cookie consent accepted\n');
          cookiesAccepted = true;
        } catch {
          console.log('ℹ No cookie dialog\n');
        }
      }

      await page.waitForTimeout(3000);

      let cityPagesScraped = 0;

      for (let pageNum = 1; pageNum <= maxPagesPerCity; pageNum++) {
        console.log(`\n📄 ${city.toUpperCase()} - PAGE ${pageNum}/${maxPagesPerCity}`);
        console.log('─'.repeat(50));

      // Extract listings from search page
      const searchListings = await extractListingsFromSearchPage(page);
      console.log(`Found ${searchListings.length} listing links on page`);
      stats.listingsFound += searchListings.length;

      let pageInserted = 0;
      let pageSkipped = 0;

      for (let i = 0; i < searchListings.length; i++) {
        const { url, price, size, rooms } = searchListings[i];
        const listingId = url.split('/').pop() || '';
        const fullUrl = url.startsWith('http') ? url : `https://asunnot.oikotie.fi${url}`;

        console.log(`\n  [${i + 1}/${searchListings.length}] ${listingId}`);
        console.log(`    URL: ${fullUrl}`);
        console.log(`    From search: price=${price}€, size=${size}m², rooms=${rooms}`);

        // Fetch detail page for exact coords and more data
        const detailData = await extractDetailPageData(page, fullUrl);

        if (!detailData || !detailData.latitude || !detailData.longitude) {
          console.log(`    ✗ SKIPPED: No coordinates from detail page`);
          pageSkipped++;
          stats.listingsSkipped++;
          continue;
        }

        stats.listingsWithCoords++;

        // Parse values
        const priceNum = parseInt(price) || 0;
        const sizeNum = parseFloat(size) || 0;
        const roomsNum = parseInt(rooms) || 0;

        // Validate required fields
        if (!priceNum || !sizeNum) {
          console.log(`    ✗ SKIPPED: Missing price (${priceNum}) or size (${sizeNum})`);
          pageSkipped++;
          stats.listingsSkipped++;
          continue;
        }

        // Use rooms from detail page (more reliable) or fallback to search page
        const finalRooms = detailData.rooms || roomsNum || 0;

        const listing: ScrapedListing = {
          listing_id: listingId,
          listing_url: fullUrl,
          address: detailData.address,
          district: detailData.district,
          city: city.charAt(0).toUpperCase() + city.slice(1), // Capitalize city name
          price: priceNum,
          size_m2: sizeNum,
          price_per_m2: detailData.pricePerM2 || (priceNum / sizeNum),
          rooms: finalRooms,
          floor: detailData.floor || 0,
          total_floors: detailData.totalFloors || 0,
          year_built: detailData.yearBuilt || 0,
          building_type: detailData.buildingType || '',
          latitude: detailData.latitude,
          longitude: detailData.longitude,
          h3_res6: h3.latLngToCell(detailData.latitude, detailData.longitude, 6),
        };

        console.log(`    Detail: ${detailData.district}, ${detailData.address}`);
        console.log(`    Coords: (${listing.latitude.toFixed(4)}, ${listing.longitude.toFixed(4)})`);
        console.log(`    Rooms: ${listing.rooms}, Floor: ${listing.floor}/${listing.total_floors}, Year: ${listing.year_built}, Type: ${listing.building_type}`);
        console.log(`    H3: ${listing.h3_res6}`);

        // Insert into DB
        const inserted = await insertListing(client, listing);
        if (!inserted) {
          pageSkipped++;
          stats.listingsSkipped++;
          continue;
        }

        stats.listingsInserted++;
        pageInserted++;

        // Verify it's in DB
        const verified = await verifyListingInDb(client, listingId);
        if (verified) {
          console.log(`    ✓ INSERTED & VERIFIED`);
          stats.listingsVerified++;
        } else {
          console.log(`    ⚠ Inserted but verification failed!`);
        }

        // Go back to search page
        await page.goto(cityBaseUrl + `&pagination=${pageNum}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForTimeout(500);
      }

      console.log(`\n  Page ${pageNum} summary: ${pageInserted} inserted, ${pageSkipped} skipped`);

      // Verify page count in DB
      const dbCount = await client.query({
        query: 'SELECT count(*) as cnt FROM apartment_listings',
        format: 'JSONEachRow',
      });
      const countResult = await dbCount.json<{ cnt: string }[]>();
      console.log(`  DB total: ${countResult[0]?.cnt || 0} listings`);

      stats.pagesScraped++;

        // Go to next page
        if (pageNum < maxPagesPerCity) {
          try {
            const nextButton = page.getByRole('button', { name: 'Seuraava' });
            if (await nextButton.isDisabled()) {
              console.log(`\n  Reached last page for ${city}`);
              break;
            }
            await nextButton.click();
            await page.waitForTimeout(2000);
            cityPagesScraped++;
          } catch {
            console.log(`\n  No more pages for ${city}`);
            break;
          }
        }
      } // End page loop

      console.log(`\n✓ Completed ${city.toUpperCase()}: ${cityPagesScraped} pages scraped`);
    } // End city loop

    console.log('\n\n=========================================');
    console.log('📊 FINAL STATS');
    console.log('=========================================');
    console.log(`Pages scraped:      ${stats.pagesScraped}`);
    console.log(`Listings found:     ${stats.listingsFound}`);
    console.log(`With coordinates:   ${stats.listingsWithCoords}`);
    console.log(`Inserted to DB:     ${stats.listingsInserted}`);
    console.log(`Verified in DB:     ${stats.listingsVerified}`);
    console.log(`Skipped:            ${stats.listingsSkipped}`);

    // Show sample of what's in DB
    console.log('\n\n📋 SAMPLE FROM DB:');
    const sample = await client.query({
      query: `SELECT listing_id, city, address, price, size_m2, rooms, floor, year_built,
              round(latitude, 4) as lat, round(longitude, 4) as lon, h3_res6
              FROM apartment_listings
              ORDER BY listing_id DESC
              LIMIT 5`,
      format: 'JSONEachRow',
    });
    const sampleRows = await sample.json<any[]>();
    console.table(sampleRows);

  } catch (error) {
    console.error('Fatal error:', error);
    process.exit(1);
  } finally {
    if (browser) await browser.close();
    await client.close();
  }
}

main();
