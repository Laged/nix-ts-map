We want to refactor the current flight-scraping project to work almost the same, but to scrape Oikotie for apartments and their prices instead.

To scrape Oikotie efficiently with Bun and TypeScript, you should bypass their HTML and hit their internal API directly. This API powers their map/card view, returns clean JSON, and includes coordinates for about 95% of listings, which saves you from geocoding addresses manually.
1. Oikotie API Specification

    Endpoint: https://asunnot.oikotie.fi/api/cards

    Method: GET

    Content-Type: application/json

Required Headers

Oikotie uses a Web Application Firewall (WAF) that blocks requests without a valid User-Agent or Referer.
JSON

{
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Referer": "https://asunnot.oikotie.fi/myytavat-asunnot/helsinki"
}

Query Parameters

The locations parameter is the most critical. It expects a URL-encoded JSON string of a nested array.
Parameter	Value	Description
cardType	100	

100 = For Sale (Myytävät)

101 = For Rent (Vuokrattavat)
locations	[[64,6,"Helsinki"]]	Critical. 64 is the ID for Helsinki, 6 is the region type (City).
limit	24	Batch size (default 24).
offset	0	Pagination cursor (0, 24, 48...).
sortBy	published_sort_desc	Get newest listings first.
habitationType[]	1	Optional. 1=Apartment (Kerrostalo), 3=House (Omakotitalo). Remove to fetch all types.
2. TypeScript Interfaces (types.ts)

Create a types.ts file. Oikotie's API is "loose" with types—prices can be numbers or formatted strings (e.g., "1 200 000 €") depending on the listing context.
TypeScript

export interface OikotieResponse {
  cards: OikotieCard[];
  meta: {
    count: number;
    totalCount: number;
    offset: number;
    limit: number;
  };
}

export interface OikotieCard {
  id: number;
  url: string; // Relative path, e.g., "/myytavat-asunnot/helsinki/123"
  
  // Price logic: "unencumberedPrice" (Velaton hinta) is the true market value 
  // (Sales price + Housing company loan share). Use this for stats.
  price: string | number | null; 
  unencumberedPrice?: string | number | null; 
  
  livingArea: number; // m²
  roomCount: number;
  
  // Geospatial Data (Ready for H3)
  coordinates: {
    latitude: number;
    longitude: number;
  };

  // Address info for aggregation/fallback
  building: {
    address: {
      street: string;
      city: string;
      zipCode: string; // e.g. "00100"
    };
    yearOfConstruction?: number;
    energyClass?: string;
  };
}

3. The Bun Scraper (scraper.ts)

This script fetches all active listings, handles pagination, parses the prices safely, and saves a JSON file ready for your ClickHouse/H3 pipeline.

Prerequisites:
Bash

bun init
bun add h3-js

Script:
TypeScript

import { latLngToCell } from "h3-js"; // Calculate hexes immediately
import type { OikotieResponse, OikotieCard } from "./types";

const BASE_URL = "https://asunnot.oikotie.fi/api/cards";
const H3_RESOLUTION = 9; // ~0.1 km² hex size

// Headers to mimic a real user
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Referer": "https://asunnot.oikotie.fi/myytavat-asunnot/helsinki",
  "Accept": "application/json"
};

// Helper: Parse messy price strings ("1 200 €") to integers
const cleanPrice = (val: string | number | null | undefined): number | null => {
  if (typeof val === "number") return val;
  if (!val) return null;
  const cleaned = val.replace(/[^\d]/g, ""); // Remove spaces, €, text
  return cleaned ? parseInt(cleaned, 10) : null;
};

async function scrapeHelsinki() {
  let offset = 0;
  let hasMore = true;
  const dataset: any[] = [];
  
  // Helsinki ID = 64. Encoded as JSON array of arrays.
  const locationParam = JSON.stringify([[64, 6, "Helsinki"]]);

  console.log(`🏙  Starting Oikotie Scrape (H3 Res: ${H3_RESOLUTION})...`);

  while (hasMore) {
    const params = new URLSearchParams({
      cardType: "100", // For Sale
      limit: "24",
      offset: offset.toString(),
      sortBy: "published_sort_desc",
      locations: locationParam,
    });

    try {
      const url = `${BASE_URL}?${params.toString()}`;
      const response = await fetch(url, { headers: HEADERS });

      if (!response.ok) {
        if (response.status === 403) {
            console.error("⛔️ 403 Forbidden: You are being blocked. Increase delay.");
            process.exit(1);
        }
        throw new Error(`HTTP Error: ${response.status}`);
      }

      const data = (await response.json()) as OikotieResponse;
      const cards = data.cards || [];

      if (cards.length === 0) {
        hasMore = false;
        console.log("🏁 Scrape finished.");
        break;
      }

      // Process Batch
      for (const card of cards) {
        // Prioritize "Velaton hinta" (Debt-free price) for accurate stats
        const price = cleanPrice(card.unencumberedPrice) || cleanPrice(card.price);
        
        // Skip listings with no price (e.g. "Kysy hintaa") or no area
        if (!price || !card.livingArea) continue;

        // Calculate H3 Index
        let h3Index = null;
        if (card.coordinates?.latitude && card.coordinates.longitude) {
            h3Index = latLngToCell(
                card.coordinates.latitude, 
                card.coordinates.longitude, 
                H3_RESOLUTION
            );
        }

        dataset.push({
          id: card.id,
          h3_index: h3Index, // Store this directly in ClickHouse (UInt64)
          price_total: price,
          area: card.livingArea,
          price_per_sqm: Math.round(price / card.livingArea),
          year: card.building?.yearOfConstruction,
          postal_code: card.building?.address?.zipCode,
          lat: card.coordinates?.latitude,
          lon: card.coordinates?.longitude
        });
      }

      console.log(`✅ Offset ${offset}: Parsed ${cards.length} cards.`);
      offset += 24;

      // ⏳ RATE LIMITING: Random sleep 500ms - 1500ms
      const delay = 500 + Math.random() * 1000;
      await new Promise(r => setTimeout(r, delay));

    } catch (err) {
      console.error("❌ Error:", err);
      hasMore = false;
    }
  }

  // Save to Disk
  await Bun.write("helsinki_listings.json", JSON.stringify(dataset, null, 2));
  console.log(`💾 Saved ${dataset.length} listings to helsinki_listings.json`);
}

scrapeHelsinki();

4. Implementation Notes

    H3 Indexing: The script above uses h3-js to calculate the hex index during the scrape. This is more efficient than calculating it in the database later. You can ingest the h3_index field directly into ClickHouse as a String or UInt64 (if you parse the hex string to Int).

    Missing Coordinates: About 5% of listings (usually "New Developments / Tulossa") have coordinates: null.

        Fix: The script captures postal_code. In your Deck.gl visualization, if a hex is missing, you can fallback to showing the average price of the postal code polygon.

    Price Logic:

        Myyntihinta (Sales Price): Cash required to buy.

        Velaton hinta (Unencumbered Price): Sales Price + Share of Housing Company Loans.

        Analyst Note: Always use unencumberedPrice for heatmaps. Many Helsinki apartments have large company loans (yhtiölaina), so using the basic Sales Price will make those areas look artificially cheap.