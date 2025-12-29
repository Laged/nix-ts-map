# Oikotie Apartment API - Research Report

**Date**: 2025-12-28
**Researcher**: Research Agent (Hive Mind)
**Status**: Complete

---

## Executive Summary

Oikotie operates TWO distinct API systems:
1. **Partner/Vendor API** - Official, authenticated API requiring contracts
2. **Public Cards Endpoint** - Undocumented endpoint used by their frontend

The 401 errors you're experiencing are likely because Oikotie has recently tightened access controls on the `/api/cards` endpoint.

---

## 1. Official Partner API (Authenticated)

### Authentication Method
- **Header-based**: `X-Oikotie-Key` or `key` header
- **Alternative**: Query parameter `?key=YOUR_API_KEY`
- **Access**: Requires vendor contract and company identifier
- **Generation**: Keys generated from company settings page after onboarding

### Example Authentication
```bash
curl -H 'X-Oikotie-Key: 32j4hg324k23h4...' https://asunnot.oikotie.fi/api/...
# or
curl https://asunnot.oikotie.fi/api/...?key=32j4hg324k23h4...
```

### Official Documentation
- **Main Docs**: [Oikotie Asunnot Documentation](https://docs.asunnot.oikotie.fi/)
- **Listing API**: [Listing API Docs](https://docs.asunnot.oikotie.fi/listing-api/)
- **Swagger UI**: [API Reference](https://api.asunnot.oikotie.fi/)
- **API Versions**: 5.0, 4.0, 3.0, 2.0, 1.0

### Response Headers
- Successful authentication returns `X-Oikotie-Key` header in response
- Failed authentication returns HTTP 403 (not 401)

### Access Requirements
1. Commercial contract with Oikotie
2. Vendor company identifier
3. API key with appropriate permissions
4. Contact customer service for onboarding

---

## 2. Public Cards Endpoint (Undocumented)

### Endpoint
```
https://asunnot.oikotie.fi/api/cards
```

### Known Parameters
- `cardType=100` - Apartment listings
- `limit=24` - Results per page
- `offset=0` - Pagination offset
- `locations=[...]` - Location filters
- `sortBy=published_desc` - Sort order
- Additional filters: `contractType`, `habitationType`, `lotOwnershipType`, `newDevelopment`, `onlineOffer`, `price[min]`, `price[max]`

### Historical Access Pattern
Based on [javiho/oikotie-scraper](https://github.com/javiho/oikotie-scraper/blob/master/apartement_scraping.py), this endpoint previously worked with:
- **Simple HTTP GET requests**
- **No authentication headers**
- **No API keys**
- **No cookies**

```python
# Historical working code (may no longer work)
response = requests.get(
    "https://asunnot.oikotie.fi/api/cards",
    params={
        "cardType": 100,
        "limit": 24,
        "offset": 0,
        "sortBy": "published_desc"
    }
)
```

### Current Status
- **Returns 401 Unauthorized** for direct API calls
- Likely protected by anti-scraping measures
- May require browser-like headers or session tokens
- `robots.txt` explicitly disallows `/api*` endpoints

---

## 3. Response Data Structure

### Card JSON Fields
Based on scrapers and documentation:

```json
{
  "cards": [
    {
      "id": "7357007",
      "cardId": "7357007",
      "description": "Apartment description...",
      "rooms": 3,
      "roomConfiguration": "3h+k",
      "price": 250000,
      "size": 75.5,
      "sizeLot": null,
      "buildYear": 1985,
      "city": "Helsinki",
      "url": "https://asunnot.oikotie.fi/myytavat-asunnot/7357007",
      "updatedAt": "2025-12-28T10:00:00Z"
    }
  ]
}
```

### Coordinate Data
- **Geocoding**: If coordinates not provided, Oikotie geocodes addresses automatically
- **Quality Check**: Takes geocoding quality into account
- **Fields**: Likely `latitude`, `longitude` or `lat`, `lon` in full listing details
- **Access**: May only be available in detailed listing view, not cards endpoint

---

## 4. Alternative Scraping Methods

### A. Browser Automation (Recommended)
Since direct API access returns 401, browser automation can bypass restrictions:

**Tools**:
- **Playwright** (recommended) - Modern, multi-browser, fast
- **Puppeteer** - Chrome-focused, Google-maintained
- **Selenium** - Mature, multi-language support

**Advantages**:
- Mimics real browser behavior
- Handles JavaScript rendering
- Can access session-based endpoints
- Bypasses simple anti-scraping measures

**Example with Playwright**:
```javascript
const { chromium } = require('playwright');

async function scrapeOikotie() {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  // Intercept API responses
  page.on('response', async (response) => {
    if (response.url().includes('/api/cards')) {
      const data = await response.json();
      console.log(data);
    }
  });

  await page.goto('https://asunnot.oikotie.fi/myytavat-asunnot?locations=...');
  await page.waitForTimeout(3000);

  await browser.close();
}
```

### B. Existing Scraping Libraries

#### 1. Finscraper (Python)
- **Repository**: [jmyrberg/finscraper](https://github.com/jmyrberg/finscraper)
- **Installation**: `pip install finscraper`
- **Usage**:
```python
from finscraper import OikotieApartment

spider = OikotieApartment()
df = spider.fetch()  # Returns pandas DataFrame
```
- **Status**: Unknown if currently working with 401 errors

#### 2. Apify Oikotie Scraper
- **Status**: DEPRECATED
- **Previous Features**:
  - Scraped with filters
  - Extracted basic info from API
  - Used multithreading for details
  - Applied Claude 3 Haiku for renovation cost analysis
- **Links**:
  - [Python API](https://apify.com/prebuy/oikotie-fi-scraper/api/python)
  - [Scraper Page](https://apify.com/prebuy/oikotie-fi-scraper)

#### 3. Django-Oikotie (City of Helsinki)
- **Repository**: [City-of-Helsinki/django-oikotie](https://github.com/City-of-Helsinki/django-oikotie)
- **Purpose**: Official Django wrapper for Oikotie API
- **Requirements**:
  - Environment variables for schema URLs
  - Validation schemas from Oikotie customer service
  - Likely requires official API access
- **Note**: Minimal public documentation

---

## 5. Coordinate Extraction Strategies

### Option 1: From API Response
If coordinates are in the cards response (check with browser automation):
```javascript
cards.map(card => ({
  id: card.id,
  lat: card.latitude || card.lat,
  lon: card.longitude || card.lon
}))
```

### Option 2: From Individual Listing Pages
Navigate to each listing URL and extract map coordinates:
```javascript
// Example coordinate extraction from listing page
const coordinates = await page.evaluate(() => {
  const mapElement = document.querySelector('[data-lat][data-lon]');
  return {
    lat: mapElement?.getAttribute('data-lat'),
    lon: mapElement?.getAttribute('data-lon')
  };
});
```

### Option 3: Geocode Addresses
If coordinates not available, use geocoding service:

**Services**:
- [Geoapify Geocoding API](https://www.geoapify.com/geocoding-api/)
- [Positionstack](https://positionstack.com/)
- [OpenCage Geocoding](https://opencagedata.com/api)
- [Geocode.maps.co](https://geocode.maps.co/) (Free)

**Example**:
```javascript
async function geocodeAddress(address) {
  const response = await fetch(
    `https://geocode.maps.co/search?q=${encodeURIComponent(address)}`
  );
  const data = await response.json();
  return {
    lat: data[0]?.lat,
    lon: data[0]?.lon
  };
}
```

---

## 6. Recommended Implementation Approach

### Phase 1: Browser Automation Setup
1. Use Playwright to visit Oikotie search page
2. Intercept network requests to `/api/cards`
3. Extract response data including any cookies/headers needed
4. Identify session token mechanism

### Phase 2: Request Replication
1. Attempt to replicate successful requests with discovered headers
2. Test if cookies/session tokens can be reused
3. Implement rotation if needed

### Phase 3: Data Extraction
1. Parse card data from API responses
2. Check if coordinates included in cards
3. If not, navigate to individual listings for coordinates
4. Store data in database (SQLite/PostgreSQL)

### Phase 4: Fallback Strategy
If direct API access remains blocked:
1. Scrape HTML from search results pages
2. Extract listing URLs
3. Visit each listing for detailed data
4. Parse map coordinates from listing page

---

## 7. Legal and Ethical Considerations

### Robots.txt
Oikotie's robots.txt **disallows** `/api*` endpoints:
```
Disallow: /api*
```

**Implications**:
- Official API scraping discouraged
- Consider alternatives or official partnership
- Browser automation of public pages may be acceptable
- Respect rate limits to avoid server overload

### Best Practices
1. **Rate Limiting**: Implement delays between requests (1-2 seconds minimum)
2. **User-Agent**: Use realistic browser user-agent
3. **Off-Peak Hours**: Scrape during low-traffic periods
4. **Caching**: Store results to minimize repeated requests
5. **Terms of Service**: Review Oikotie's TOS before large-scale scraping
6. **Official Access**: Contact Oikotie for official API access if possible

---

## 8. Required Headers for Browser-Like Requests

If attempting direct API calls, include these headers:

```javascript
const headers = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'fi-FI,fi;q=0.9,en-US;q=0.8,en;q=0.7',
  'Accept-Encoding': 'gzip, deflate, br',
  'Referer': 'https://asunnot.oikotie.fi/myytavat-asunnot',
  'Origin': 'https://asunnot.oikotie.fi',
  'Connection': 'keep-alive',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'same-origin'
};
```

**Note**: This may not work if Oikotie uses session tokens or CSRF protection.

---

## 9. Key Findings Summary

| Aspect | Finding | Status |
|--------|---------|--------|
| Official API | Requires vendor contract & API key | ✅ Documented |
| Cards Endpoint | Previously public, now returns 401 | ❌ Blocked |
| Authentication | `X-Oikotie-Key` header or `key` param | ✅ Known |
| Coordinates | Available via geocoding or listing pages | ⚠️ Indirect |
| Browser Automation | Viable workaround for scraping | ✅ Recommended |
| Existing Libraries | Finscraper, django-oikotie available | ⚠️ May be outdated |
| Legal Status | robots.txt disallows /api* | ⚠️ Use caution |

---

## 10. Next Steps

### Immediate Actions
1. **Test Browser Automation**
   - Implement Playwright scraper
   - Intercept network traffic
   - Identify required authentication mechanism

2. **Verify Coordinate Availability**
   - Check if coordinates in cards response
   - Test individual listing pages for map data
   - Prepare geocoding fallback

3. **Test Finscraper**
   - Install and test current version
   - Check if still works with recent changes
   - Contribute fixes if needed

### Long-Term Considerations
1. **Official Partnership**
   - Contact Oikotie for official API access
   - Discuss use case and data needs
   - Negotiate terms if applicable

2. **Data Quality**
   - Implement validation for scraped data
   - Handle missing coordinates gracefully
   - Monitor for structure changes

3. **Scalability**
   - Plan for rate limiting and politeness
   - Consider incremental updates vs full scrapes
   - Implement caching and deduplication

---

## 11. References

### Official Documentation
- [Oikotie Asunnot Documentation](https://docs.asunnot.oikotie.fi/)
- [Listing API Documentation](https://docs.asunnot.oikotie.fi/listing-api/)
- [API Swagger UI](https://api.asunnot.oikotie.fi/)
- [Statistics API](https://docs.asunnot.oikotie.fi/statistics/)

### GitHub Repositories
- [javiho/oikotie-scraper](https://github.com/javiho/oikotie-scraper) - Python scraper example
- [jmyrberg/finscraper](https://github.com/jmyrberg/finscraper) - Finnish websites scraper
- [City-of-Helsinki/django-oikotie](https://github.com/City-of-Helsinki/django-oikotie) - Django wrapper

### Third-Party Services
- [Apify Oikotie Scraper](https://apify.com/prebuy/oikotie-fi-scraper) (DEPRECATED)

### Geocoding Services
- [Geoapify Geocoding API](https://www.geoapify.com/geocoding-api/)
- [Geocode.maps.co](https://geocode.maps.co/)
- [Positionstack](https://positionstack.com/)

### Browser Automation
- [Playwright Documentation](https://playwright.dev/)
- [Puppeteer Documentation](https://pptr.dev/)
- [Selenium Documentation](https://www.selenium.dev/)

---

## Conclusion

The Oikotie `/api/cards` endpoint has likely been protected against unauthorized access. The most viable approaches are:

1. **Browser Automation** (Playwright/Puppeteer) to intercept legitimate API calls
2. **Official API Access** through partnership with Oikotie
3. **Finscraper Library** if still functional
4. **HTML Scraping** as a last resort

Coordinates can be obtained through geocoding addresses or extracting from individual listing pages. Always respect rate limits and legal considerations.

---

**Report Generated**: 2025-12-28
**Next Review**: When implementing scraper
**Priority**: High - Critical for project progress
