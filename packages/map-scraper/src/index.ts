import { fetchOikotieData } from './providers/oikotie';
import { createClickHouseClient, insertApartmentListings } from './writer';
import { config } from './config';

/**
 * Query existing listing IDs from ClickHouse
 * Used to detect duplicates and implement early stop
 */
async function getKnownListingIds(): Promise<Set<string>> {
  const client = createClickHouseClient();
  try {
    const result = await client.query({
      query: 'SELECT DISTINCT listing_id FROM apartment_listings',
      format: 'JSONEachRow',
    });
    const data = await result.json<Array<{ listing_id: string }>>();
    return new Set(data.map(row => row.listing_id));
  } catch (error) {
    console.warn('Could not fetch known listing IDs:', error);
    return new Set();
  } finally {
    await client.close();
  }
}

/**
 * Main scraping function
 * Fetches apartment data from Oikotie and inserts into ClickHouse
 * Uses smart deduplication to avoid re-scraping known listings
 */
async function scrape(): Promise<void> {
  const startTime = Date.now();
  console.log(`[${new Date().toISOString()}] Starting apartment scraping cycle...`);

  try {
    // Get already-known listing IDs for deduplication
    console.log('Fetching known listing IDs from database...');
    const knownIds = await getKnownListingIds();
    console.log(`Found ${knownIds.size} existing listings in database`);

    // Fetch data from Oikotie using Playwright browser automation
    // Scrape all 26 Uusimaa municipalities for complete regional coverage
    console.log('Fetching apartment data from Oikotie (all Uusimaa municipalities)...');

    // All Uusimaa municipalities organized by sub-region
    const uusimaaMunicipalities = [
      // Capital Region (highest volume - scrape first)
      'Helsinki', 'Espoo', 'Vantaa', 'Kauniainen',
      // Central Uusimaa (high volume)
      'Nurmijärvi', 'Tuusula', 'Kerava', 'Järvenpää', 'Hyvinkää',
      // Western Uusimaa
      'Kirkkonummi', 'Vihti', 'Lohja', 'Siuntio', 'Inkoo', 'Raasepori', 'Hanko', 'Karkkila',
      // Eastern Uusimaa
      'Sipoo', 'Porvoo', 'Mäntsälä', 'Askola', 'Pornainen', 'Pukkila', 'Myrskylä', 'Loviisa', 'Lapinjärvi',
    ];

    const listings = await fetchOikotieData({
      locations: uusimaaMunicipalities,
      maxPages: config.oikotie.maxPages,
      headless: true,
      knownIds, // Pass known IDs for early stop detection
    });
    console.log(`Fetched ${listings.length} apartment listings from Oikotie`);

    // Filter to only new listings
    const newListings = listings.filter(l => !knownIds.has(l.id));
    const duplicateCount = listings.length - newListings.length;
    console.log(`New: ${newListings.length}, Already known: ${duplicateCount}`);

    if (newListings.length === 0) {
      console.log('No new listings to insert.');
      const duration = Date.now() - startTime;
      console.log(`[${new Date().toISOString()}] Scraping cycle complete (${duration}ms) - no new data`);
      return;
    }

    // Insert only new listings into ClickHouse
    console.log(`Inserting ${newListings.length} new apartment listings into ClickHouse...`);
    const client = createClickHouseClient();
    await insertApartmentListings(client, newListings);
    await client.close();

    const duration = Date.now() - startTime;
    console.log(`[${new Date().toISOString()}] Scraping cycle complete (${duration}ms)`);
  } catch (error) {
    console.error('Error during scraping cycle:', error);
    // Don't throw - we want the scraper to continue running
  }
}

/**
 * Main entry point
 */
async function main() {
  console.log('🏠 Oikotie Apartment Scraper');
  console.log(`Configuration:`);
  console.log(`  - ClickHouse: ${config.clickhouse.host}:${config.clickhouse.port}`);
  console.log(`  - Database: ${config.clickhouse.database}`);
  console.log(`  - Helsinki Bounds: ${config.helsinkiBounds.join(', ')}`);
  console.log(`  - Scrape Interval: ${config.scrapeIntervalSeconds}s`);
  console.log(`  - Max Pages: ${config.oikotie.maxPages}`);
  console.log('');

  // Run initial scrape
  await scrape();

  // Schedule periodic scraping
  setInterval(async () => {
    await scrape();
  }, config.scrapeIntervalSeconds * 1000);

  console.log(`Scraper running. Will scrape every ${config.scrapeIntervalSeconds} seconds.`);
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down scraper...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\nShutting down scraper...');
  process.exit(0);
});

// Start the scraper
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
