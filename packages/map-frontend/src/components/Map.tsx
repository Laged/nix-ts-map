import { useQuery, useLazyQuery } from '@apollo/client';
import { DeckGL } from '@deck.gl/react';
import { H3HexagonLayer } from '@deck.gl/geo-layers';
import { Map as MapLibreMap } from 'react-map-gl/maplibre';
import { GET_LATEST_APARTMENT_LISTINGS, GET_HEX_GRID, GET_APARTMENT_STATS, GET_HEX_SUMMARY } from '../graphql/queries';
import { FilterPanel } from './FilterPanel';
import { useFilters } from '../context/FilterContext';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useState, useMemo, useCallback } from 'react';
import * as h3 from 'h3-js';

// Full Uusimaa region bounds (26 municipalities from Hanko to Loviisa)
const HELSINKI_BOUNDS = {
  minLat: 59.8,   // South: Hanko peninsula
  maxLat: 60.7,   // North: Hyvinkää/Mäntsälä area
  minLon: 22.9,   // West: Hanko
  maxLon: 26.3,   // East: Loviisa/Lapinjärvi
};

// Helsinki city center coordinates
const HELSINKI_CENTER = {
  latitude: 60.17,
  longitude: 24.94,
};

// Calculate center and zoom focused on Helsinki
const calculateHelsinkiViewState = () => {
  return {
    longitude: HELSINKI_CENTER.longitude,
    latitude: HELSINKI_CENTER.latitude,
    zoom: 11,  // Zoomed in to Helsinki city
    pitch: 0,
    bearing: 0,
  };
};

const INITIAL_VIEW_STATE = calculateHelsinkiViewState();

// Price color scale: green (cheap) -> yellow -> orange -> red (expensive)
function getPriceColor(pricePerSqm: number, minPrice: number, maxPrice: number): [number, number, number, number] {
  if (pricePerSqm === 0) return [128, 128, 128, 40]; // Gray for no data

  // Normalize price to 0-1 range
  const range = maxPrice - minPrice;
  const normalized = range > 0 ? (pricePerSqm - minPrice) / range : 0.5;
  const clamped = Math.max(0, Math.min(1, normalized));

  // Color gradient: green -> yellow -> orange -> red
  let r: number, g: number, b: number;

  if (clamped < 0.33) {
    const t = clamped / 0.33;
    r = Math.floor(255 * t);
    g = Math.floor(200 + 55 * t);
    b = Math.floor(100 * (1 - t));
  } else if (clamped < 0.66) {
    const t = (clamped - 0.33) / 0.33;
    r = 255;
    g = Math.floor(255 - 127 * t);
    b = 0;
  } else {
    const t = (clamped - 0.66) / 0.34;
    r = 255;
    g = Math.floor(128 - 78 * t);
    b = Math.floor(50 * t);
  }

  const alpha = Math.floor(150 + 105 * clamped);
  return [r, g, b, alpha];
}

// Format price for display
function formatPrice(price: number): string {
  if (price >= 1000000) {
    return `${(price / 1000000).toFixed(1)}M€`;
  }
  if (price >= 1000) {
    return `${(price / 1000).toFixed(0)}k€`;
  }
  return `${price}€`;
}

interface HexGridData {
  h3Index: string;
  apartmentCount: number;
  avgPricePerSqm: number;
  avgPrice: number;
  avgSize: number;
  avgRooms: number;
}

interface ApartmentListing {
  listingId: string;
  latitude: number;
  longitude: number;
  price: number;
  pricePerSqm: number;
  size: number;
  rooms: number;
  address: string | null;
  city: string | null;
  lastUpdated: number;
  url: string | null;
}

// Extended apartment with zone comparison data
interface ApartmentWithZoneData extends ApartmentListing {
  h3Index: string;
  zoneAvgPricePerSqm: number;
  deviation: number; // Percentage deviation from zone average
}

interface HexSummaryData {
  h3Index: string;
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
  recentListings: Array<{
    listingId: string;
    price: number;
    pricePerSqm: number;
    size: number;
    rooms: number;
    address: string | null;
    url: string | null;
  }>;
}

export function FlightMap() {
  const [viewState, setViewState] = useState(INITIAL_VIEW_STATE);
  const [resolution, setResolution] = useState(8);
  const [hoveredHex, setHoveredHex] = useState<string | null>(null);
  const [hexSummary, setHexSummary] = useState<HexSummaryData | null>(null);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(true);

  // Get filter state from context
  const { graphqlFilters, activeFilterCount, isFiltered } = useFilters();

  const bbox: [number, number, number, number] = [
    HELSINKI_BOUNDS.minLat,
    HELSINKI_BOUNDS.minLon,
    HELSINKI_BOUNDS.maxLat,
    HELSINKI_BOUNDS.maxLon,
  ];

  // Fetch latest apartment listings (with filters)
  const { data: listingsData, loading: listingsLoading, error: listingsError } = useQuery(GET_LATEST_APARTMENT_LISTINGS, {
    variables: { bbox, limit: 1000, filters: graphqlFilters },
    pollInterval: 300000,
    errorPolicy: 'all',
  });

  // Fetch hex grid data (with filters)
  const { data: hexGridData, loading: hexGridLoading, error: hexGridError } = useQuery(GET_HEX_GRID, {
    variables: { resolution, bbox, filters: graphqlFilters },
    pollInterval: 300000,
    errorPolicy: 'all',
  });

  // Fetch apartment statistics (with filters)
  const { data: statsData, loading: statsLoading } = useQuery(GET_APARTMENT_STATS, {
    variables: { filters: graphqlFilters },
    pollInterval: 60000,
    errorPolicy: 'all',
  });

  // Lazy query for hex summary on hover (with filters)
  const [fetchHexSummary, { loading: hexSummaryLoading }] = useLazyQuery(GET_HEX_SUMMARY, {
    onCompleted: (data) => {
      if (data?.hexSummary) {
        setHexSummary(data.hexSummary);
      }
    },
  });

  // Handle hex hover
  const handleHexHover = useCallback((info: { object?: HexGridData }) => {
    if (info.object && info.object.h3Index && info.object.apartmentCount > 0) {
      if (info.object.h3Index !== hoveredHex) {
        setHoveredHex(info.object.h3Index);
        fetchHexSummary({
          variables: { h3Index: info.object.h3Index, resolution, filters: graphqlFilters },
        });
      }
    } else {
      setHoveredHex(null);
      setHexSummary(null);
    }
  }, [hoveredHex, resolution, fetchHexSummary, graphqlFilters]);

  const stats = statsData?.apartmentStats;

  // Filter valid hex grid data - only hexes with apartments
  const hexGridDataFiltered = useMemo(() => {
    return (hexGridData?.hexGrid || []).filter(
      (d: HexGridData) => d.h3Index && d.h3Index !== 'test' && d.h3Index.length > 0 && d.apartmentCount > 0
    );
  }, [hexGridData]);

  // Create map of h3Index -> hex data
  const dataMap = useMemo(() => {
    const map = new Map<string, HexGridData>();
    hexGridDataFiltered.forEach((d: HexGridData) => {
      map.set(d.h3Index, d);
    });
    return map;
  }, [hexGridDataFiltered]);

  // Calculate min/max price for hex color normalization
  const priceRange = useMemo(() => {
    if (hexGridDataFiltered.length === 0) return { min: 3000, max: 10000 };
    const prices = hexGridDataFiltered
      .map((d: HexGridData) => d.avgPricePerSqm)
      .filter((p: number) => p > 0);
    if (prices.length === 0) return { min: 3000, max: 10000 };
    return {
      min: Math.min(...prices),
      max: Math.max(...prices),
    };
  }, [hexGridDataFiltered]);

  // Enrich apartments with zone comparison data
  const apartmentsWithZoneData = useMemo((): ApartmentWithZoneData[] => {
    const listings = listingsData?.latestApartmentListings || [];
    return listings.map((apt: ApartmentListing) => {
      // Calculate H3 index for this apartment at current resolution
      const h3Index = h3.latLngToCell(apt.latitude, apt.longitude, resolution);
      const hexData = dataMap.get(h3Index);

      const zoneAvgPricePerSqm = hexData?.avgPricePerSqm || 0;
      const deviation = zoneAvgPricePerSqm > 0
        ? (apt.pricePerSqm - zoneAvgPricePerSqm) / zoneAvgPricePerSqm
        : 0;

      return {
        ...apt,
        h3Index,
        zoneAvgPricePerSqm,
        deviation,
      };
    });
  }, [listingsData, resolution, dataMap]);

  // Handle hex click - show modal with apartments in zone
  // Fetches listings from the backend instead of filtering pre-loaded data
  const handleHexClick = useCallback((info: { object?: HexGridData }) => {
    if (info.object && info.object.h3Index && info.object.apartmentCount > 0) {
      setSelectedZone(info.object.h3Index);
      // Fetch hex summary which includes recentListings for this specific hex
      fetchHexSummary({
        variables: { h3Index: info.object.h3Index, resolution, filters: graphqlFilters },
      });
    }
  }, [resolution, fetchHexSummary, graphqlFilters]);

  // Close modal
  const closeModal = useCallback(() => {
    setSelectedZone(null);
  }, []);

  const layers = [
    // H3 Hexagon Layer - 2D zone price heatmap (only hexes with data)
    new H3HexagonLayer({
      id: 'h3-hexagon-price-layer',
      data: hexGridDataFiltered,
      getHexagon: (d) => d.h3Index,
      getFillColor: (d: HexGridData) => {
        if (d.h3Index === hoveredHex || d.h3Index === selectedZone) {
          return [255, 255, 255, 220];
        }
        return getPriceColor(d.avgPricePerSqm, priceRange.min, priceRange.max);
      },
      extruded: false,
      filled: true,
      stroked: true,
      getLineColor: [255, 255, 255, 100],
      lineWidthMinPixels: 1,
      pickable: true,
      opacity: 0.8,
      onHover: handleHexHover,
      onClick: handleHexClick,
      updateTriggers: {
        getFillColor: [priceRange.min, priceRange.max, hoveredHex, selectedZone],
      },
    }),
  ];

  return (
    <div style={{ width: '100%', height: '100%', position: 'absolute', top: 0, left: 0 }}>
      <DeckGL
        viewState={viewState}
        onViewStateChange={(e) => {
          const newViewState = 'viewState' in e ? e.viewState : e;
          if (newViewState && typeof newViewState === 'object' && 'longitude' in newViewState) {
            setViewState({
              longitude: newViewState.longitude ?? viewState.longitude,
              latitude: newViewState.latitude ?? viewState.latitude,
              zoom: newViewState.zoom ?? viewState.zoom,
              pitch: newViewState.pitch ?? viewState.pitch,
              bearing: newViewState.bearing ?? viewState.bearing,
            });
          }
        }}
        controller={true}
        layers={layers}
        getCursor={({ isHovering, isDragging }) => {
          if (isDragging) return 'grabbing';
          if (isHovering) return 'pointer';
          return 'grab';
        }}
        onError={(error) => {
          if (error.message?.includes('maxTextureDimension2D') || error.message?.includes('device.limits')) {
            return;
          }
          console.error('DeckGL error:', error);
        }}
      >
        <MapLibreMap
          mapStyle="https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"
          reuseMaps
        />
      </DeckGL>

      {/* Resolution Slider */}
      <div
        style={{
          position: 'absolute',
          top: 10,
          right: 10,
          background: 'rgba(0,0,0,0.8)',
          color: 'white',
          padding: '12px 16px',
          borderRadius: '8px',
          fontFamily: 'monospace',
          fontSize: '14px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
          minWidth: '200px',
        }}
      >
        <div style={{ marginBottom: '8px' }}>
          <label htmlFor="resolution-slider" style={{ display: 'block', marginBottom: '4px' }}>
            Zone Resolution: r{resolution}
          </label>
          <input
            id="resolution-slider"
            type="range"
            min="4"
            max="10"
            value={resolution}
            onChange={(e) => setResolution(parseInt(e.target.value))}
            style={{ width: '100%' }}
          />
          <div style={{ fontSize: '11px', opacity: 0.7, marginTop: '4px' }}>
            {resolution === 4 && 'City district (~22km)'}
            {resolution === 5 && 'Neighborhood (~8km)'}
            {resolution === 6 && 'Area (~3km)'}
            {resolution === 7 && 'Block (~1km)'}
            {resolution === 8 && 'Street (~500m)'}
            {resolution === 9 && 'Building (~175m)'}
            {resolution === 10 && 'Address (~65m)'}
          </div>
        </div>
      </div>

      {/* Zone Price Legend */}
      <div
        style={{
          position: 'absolute',
          bottom: 10,
          right: 10,
          background: 'rgba(0,0,0,0.8)',
          color: 'white',
          padding: '12px 16px',
          borderRadius: '8px',
          fontFamily: 'monospace',
          fontSize: '12px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
        }}
      >
        <div style={{ marginBottom: '8px', fontWeight: 'bold' }}>Zone €/m²</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div
            style={{
              width: '120px',
              height: '12px',
              background: 'linear-gradient(to right, rgb(0, 200, 100), rgb(255, 255, 0), rgb(255, 128, 0), rgb(255, 50, 50))',
              borderRadius: '2px',
            }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
          <span>{priceRange.min.toLocaleString()}€</span>
          <span>{priceRange.max.toLocaleString()}€</span>
        </div>
      </div>

      {(listingsLoading || hexGridLoading) && (
        <div
          style={{
            position: 'absolute',
            top: 100,
            right: 10,
            background: 'rgba(0,0,0,0.7)',
            color: 'white',
            padding: '10px',
            borderRadius: '5px',
          }}
        >
          Loading...
        </div>
      )}

      {(listingsError || hexGridError) && (
        <div
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            background: 'rgba(255,0,0,0.7)',
            color: 'white',
            padding: '10px',
            borderRadius: '5px',
            maxWidth: '300px',
          }}
        >
          <strong>Error:</strong> {listingsError?.message || hexGridError?.message}
        </div>
      )}

      {/* Apartment Statistics */}
      <div
        style={{
          position: 'absolute',
          top: 10,
          left: 10,
          background: 'rgba(0,0,0,0.8)',
          color: 'white',
          padding: '12px 16px',
          borderRadius: '8px',
          fontFamily: 'monospace',
          fontSize: '14px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
        }}
      >
        <div style={{ marginBottom: '8px', fontWeight: 'bold', fontSize: '16px' }}>
          🏠 Uusimaa Region Apartments
        </div>
        {statsLoading ? (
          <div>Loading stats...</div>
        ) : stats ? (
          <div>
            <div style={{ marginBottom: '4px' }}>
              <strong>Listings:</strong> {stats.uniqueApartments.toLocaleString()}
              {isFiltered && <span style={{ color: '#60a5fa', marginLeft: '4px' }}>(filtered)</span>}
            </div>
            <div style={{ marginBottom: '4px' }}>
              <strong>Avg €/m²:</strong> {stats.avgPricePerSqm.toLocaleString()}€
            </div>
            <div style={{ marginBottom: '4px' }}>
              <strong>Visible:</strong> {apartmentsWithZoneData.length.toLocaleString()}
            </div>
            <div style={{ marginTop: '4px', fontSize: '12px', opacity: 0.7 }}>
              Zones with data: {hexGridDataFiltered.length}
            </div>
          </div>
        ) : (
          <div>No stats available</div>
        )}

        {/* Filter toggle button */}
        <button
          onClick={() => setShowFilters(!showFilters)}
          style={{
            marginTop: '12px',
            width: '100%',
            padding: '8px 12px',
            background: isFiltered ? '#3b82f6' : 'rgba(255,255,255,0.1)',
            border: 'none',
            borderRadius: '6px',
            color: 'white',
            fontSize: '13px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
          }}
        >
          🔍 {showFilters ? 'Hide' : 'Show'} Filters
          {activeFilterCount > 0 && (
            <span style={{
              background: 'rgba(255,255,255,0.2)',
              borderRadius: '10px',
              padding: '2px 8px',
              fontSize: '11px',
            }}>
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <div style={{ position: 'absolute', top: 200, left: 10 }}>
          <FilterPanel onClose={() => setShowFilters(false)} />
        </div>
      )}

      {/* Hex Summary Panel - shown on hex hover */}
      {hoveredHex && hexSummary && !selectedZone && (
        <div
          style={{
            position: 'absolute',
            top: 150,
            left: 10,
            background: 'rgba(0,0,0,0.9)',
            color: 'white',
            padding: '12px 16px',
            borderRadius: '8px',
            fontFamily: 'monospace',
            fontSize: '13px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
            minWidth: '240px',
            maxWidth: '300px',
          }}
        >
          <div style={{ marginBottom: '8px', fontWeight: 'bold', fontSize: '14px', borderBottom: '1px solid rgba(255,255,255,0.2)', paddingBottom: '6px' }}>
            📍 Zone Summary
          </div>
          {hexSummaryLoading ? (
            <div style={{ opacity: 0.7 }}>Loading...</div>
          ) : (
            <div>
              <div style={{ marginBottom: '8px' }}>
                <strong>Apartments:</strong> {hexSummary.apartmentCount}
              </div>

              <div style={{ marginBottom: '6px', fontSize: '12px', opacity: 0.8 }}>Price per m²</div>
              <div style={{ marginBottom: '8px', paddingLeft: '8px' }}>
                <div>Avg: <span style={{ color: '#4ade80', fontWeight: 'bold' }}>{hexSummary.avgPricePerSqm.toLocaleString()}€</span></div>
                <div style={{ fontSize: '11px', opacity: 0.7 }}>
                  Range: {hexSummary.minPricePerSqm.toLocaleString()}€ - {hexSummary.maxPricePerSqm.toLocaleString()}€
                </div>
              </div>

              <div style={{ marginBottom: '6px', fontSize: '12px', opacity: 0.8 }}>Total Price</div>
              <div style={{ marginBottom: '8px', paddingLeft: '8px' }}>
                <div>Avg: <span style={{ color: '#60a5fa' }}>{formatPrice(hexSummary.avgPrice)}</span></div>
                <div style={{ fontSize: '11px', opacity: 0.7 }}>
                  Range: {formatPrice(hexSummary.minPrice)} - {formatPrice(hexSummary.maxPrice)}
                </div>
              </div>

              <div style={{ marginBottom: '6px', fontSize: '12px', opacity: 0.8 }}>Size & Rooms</div>
              <div style={{ marginBottom: '8px', paddingLeft: '8px' }}>
                <div>Avg Size: <span style={{ color: '#fbbf24' }}>{hexSummary.avgSize.toFixed(1)} m²</span></div>
                <div style={{ fontSize: '11px', opacity: 0.7 }}>
                  Range: {hexSummary.minSize.toFixed(0)} - {hexSummary.maxSize.toFixed(0)} m²
                </div>
                <div>Avg Rooms: {hexSummary.avgRooms.toFixed(1)}</div>
              </div>

              {hexSummary.recentListings && hexSummary.recentListings.length > 0 && (
                <div style={{ marginTop: '8px', borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: '8px' }}>
                  <div style={{ marginBottom: '4px', fontSize: '12px', opacity: 0.8 }}>Recent Listings</div>
                  {hexSummary.recentListings.slice(0, 3).map((listing, idx) => (
                    <div key={listing.listingId} style={{ fontSize: '11px', marginBottom: '4px', opacity: 0.9 }}>
                      {idx + 1}. {listing.size}m², {listing.rooms}r - {formatPrice(listing.price)}
                      {listing.url && (
                        <a
                          href={listing.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: '#60a5fa', marginLeft: '4px' }}
                        >
                          ↗
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Apartment Modal - shown when zone is clicked */}
      {selectedZone && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
          onClick={closeModal}
        >
          <div
            style={{
              background: '#1a1a2e',
              borderRadius: '16px',
              padding: '24px',
              maxWidth: '900px',
              maxHeight: '80vh',
              width: '90%',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.5)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '20px',
                paddingBottom: '16px',
                borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
              }}
            >
              <div>
                <h2 style={{ margin: 0, color: 'white', fontSize: '20px' }}>
                  🏠 Apartments in Zone
                </h2>
                <p style={{ margin: '4px 0 0', color: 'rgba(255,255,255,0.6)', fontSize: '14px' }}>
                  {hexSummary?.recentListings?.length || 0} listings found
                  {hexSummary && (
                    <span> • Avg: {hexSummary.avgPricePerSqm.toLocaleString()}€/m²</span>
                  )}
                </p>
              </div>
              <button
                onClick={closeModal}
                style={{
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: 'none',
                  borderRadius: '8px',
                  color: 'white',
                  fontSize: '20px',
                  width: '40px',
                  height: '40px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                ✕
              </button>
            </div>

            {/* Apartment Cards Grid */}
            <div
              style={{
                overflowY: 'auto',
                flex: 1,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '16px',
                padding: '4px',
              }}
            >
              {hexSummaryLoading ? (
                <div style={{ color: 'rgba(255,255,255,0.6)', padding: '40px', textAlign: 'center', gridColumn: '1 / -1' }}>
                  Loading apartments...
                </div>
              ) : !hexSummary?.recentListings || hexSummary.recentListings.length === 0 ? (
                <div style={{ color: 'rgba(255,255,255,0.6)', padding: '40px', textAlign: 'center', gridColumn: '1 / -1' }}>
                  No apartments found in this zone. Try scraping more data.
                </div>
              ) : (
                [...hexSummary.recentListings]
                  .sort((a, b) => a.pricePerSqm - b.pricePerSqm)
                  .map((apt) => {
                    const zoneAvg = hexSummary.avgPricePerSqm || 0;
                    const deviation = zoneAvg > 0 ? ((apt.pricePerSqm - zoneAvg) / zoneAvg) * 100 : 0;
                    const isGoodDeal = deviation < -5;
                    const isExpensive = deviation > 5;

                    return (
                      <div
                        key={apt.listingId}
                        style={{
                          background: 'rgba(255, 255, 255, 0.05)',
                          borderRadius: '12px',
                          padding: '16px',
                          border: isGoodDeal
                            ? '2px solid rgba(74, 222, 128, 0.5)'
                            : isExpensive
                            ? '2px solid rgba(248, 113, 113, 0.3)'
                            : '1px solid rgba(255, 255, 255, 0.1)',
                        }}
                      >
                        {/* Price Header */}
                        <div style={{ marginBottom: '12px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                            <span style={{ fontSize: '22px', fontWeight: 'bold', color: 'white' }}>
                              {formatPrice(apt.price)}
                            </span>
                            <span
                              style={{
                                fontSize: '14px',
                                fontWeight: 'bold',
                                color: isGoodDeal ? '#4ade80' : isExpensive ? '#f87171' : '#fbbf24',
                              }}
                            >
                              {apt.pricePerSqm.toLocaleString()}€/m²
                            </span>
                          </div>
                          {zoneAvg > 0 && (
                            <div
                              style={{
                                fontSize: '12px',
                                color: isGoodDeal ? '#4ade80' : isExpensive ? '#f87171' : 'rgba(255,255,255,0.5)',
                                marginTop: '4px',
                              }}
                            >
                              {deviation > 0 ? '▲' : deviation < 0 ? '▼' : '●'}{' '}
                              {Math.abs(deviation).toFixed(1)}% {deviation < 0 ? 'below' : 'above'} zone avg
                              {isGoodDeal && ' 🎉'}
                            </div>
                          )}
                        </div>

                        {/* Property Details */}
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: '8px',
                            marginBottom: '12px',
                            fontSize: '14px',
                            color: 'rgba(255,255,255,0.8)',
                          }}
                        >
                          <div>
                            <span style={{ opacity: 0.6 }}>Size:</span> {apt.size} m²
                          </div>
                          <div>
                            <span style={{ opacity: 0.6 }}>Rooms:</span> {apt.rooms}
                          </div>
                        </div>

                        {/* Address */}
                        {apt.address && (
                          <div
                            style={{
                              fontSize: '13px',
                              color: 'rgba(255,255,255,0.6)',
                              marginBottom: '12px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            📍 {apt.address}
                          </div>
                        )}

                        {/* Action Button */}
                        <button
                          onClick={() => apt.url && window.open(apt.url, '_blank', 'noopener,noreferrer')}
                          disabled={!apt.url}
                          style={{
                            width: '100%',
                            padding: '10px 16px',
                            background: apt.url ? '#3b82f6' : 'rgba(255,255,255,0.1)',
                            color: 'white',
                            border: 'none',
                            borderRadius: '8px',
                            fontSize: '14px',
                            fontWeight: '500',
                            cursor: apt.url ? 'pointer' : 'not-allowed',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            opacity: apt.url ? 1 : 0.5,
                          }}
                        >
                          View on Oikotie
                          <span style={{ fontSize: '12px' }}>↗</span>
                        </button>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
