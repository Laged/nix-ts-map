import { useState, useEffect } from 'react';
import { useQuery } from '@apollo/client';
import { useFilters } from '../context/FilterContext';
import { GET_FILTER_OPTIONS } from '../graphql/queries';

interface FilterOptions {
  cities: string[];
  buildingTypes: string[];
  conditions: string[];
  minPrice: number;
  maxPrice: number;
  minSize: number;
  maxSize: number;
  minYearBuilt: number;
  maxYearBuilt: number;
  minRooms: number;
  maxRooms: number;
  // Phase 2 options
  ownershipTypes: string[];
  plotOwnership: string[];
  heatingTypes: string[];
  energyClasses: string[];
}

interface FilterPanelProps {
  onClose?: () => void;
}

export function FilterPanel({ onClose }: FilterPanelProps) {
  const { filters, updateFilter, resetFilters, activeFilterCount } = useFilters();
  const [isExpanded, setIsExpanded] = useState(false);

  const { data: optionsData, loading: optionsLoading } = useQuery<{ filterOptions: FilterOptions }>(GET_FILTER_OPTIONS);
  const options = optionsData?.filterOptions;

  // Local state for range inputs (to avoid too many updates)
  const [localPriceRange, setLocalPriceRange] = useState<[number | null, number | null]>([filters.minPrice, filters.maxPrice]);
  const [localSizeRange, setLocalSizeRange] = useState<[number | null, number | null]>([filters.minSize, filters.maxSize]);
  const [localRoomRange, setLocalRoomRange] = useState<[number | null, number | null]>([filters.minRooms, filters.maxRooms]);

  // Sync local state when filters change externally
  useEffect(() => {
    setLocalPriceRange([filters.minPrice, filters.maxPrice]);
    setLocalSizeRange([filters.minSize, filters.maxSize]);
    setLocalRoomRange([filters.minRooms, filters.maxRooms]);
  }, [filters.minPrice, filters.maxPrice, filters.minSize, filters.maxSize, filters.minRooms, filters.maxRooms]);

  // Apply range filters with debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      if (localPriceRange[0] !== filters.minPrice) updateFilter('minPrice', localPriceRange[0]);
      if (localPriceRange[1] !== filters.maxPrice) updateFilter('maxPrice', localPriceRange[1]);
    }, 300);
    return () => clearTimeout(timer);
  }, [localPriceRange, filters.minPrice, filters.maxPrice, updateFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (localSizeRange[0] !== filters.minSize) updateFilter('minSize', localSizeRange[0]);
      if (localSizeRange[1] !== filters.maxSize) updateFilter('maxSize', localSizeRange[1]);
    }, 300);
    return () => clearTimeout(timer);
  }, [localSizeRange, filters.minSize, filters.maxSize, updateFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (localRoomRange[0] !== filters.minRooms) updateFilter('minRooms', localRoomRange[0]);
      if (localRoomRange[1] !== filters.maxRooms) updateFilter('maxRooms', localRoomRange[1]);
    }, 300);
    return () => clearTimeout(timer);
  }, [localRoomRange, filters.minRooms, filters.maxRooms, updateFilter]);

  const toggleCity = (city: string) => {
    const newCities = filters.cities.includes(city)
      ? filters.cities.filter(c => c !== city)
      : [...filters.cities, city];
    updateFilter('cities', newCities);
  };

  const toggleBuildingType = (type: string) => {
    const newTypes = filters.buildingTypes.includes(type)
      ? filters.buildingTypes.filter(t => t !== type)
      : [...filters.buildingTypes, type];
    updateFilter('buildingTypes', newTypes);
  };

  const toggleCondition = (condition: string) => {
    const newConditions = filters.conditions.includes(condition)
      ? filters.conditions.filter(c => c !== condition)
      : [...filters.conditions, condition];
    updateFilter('conditions', newConditions);
  };

  const toggleFeature = (feature: 'hasBalcony' | 'hasElevator' | 'hasSauna' | 'hasParking' | 'isNewConstruction') => {
    const current = filters[feature];
    // Cycle through: null -> true -> null (skip false for cleaner UX)
    updateFilter(feature, current === null ? true : null);
  };

  const toggleOwnershipType = (type: string) => {
    const newTypes = filters.ownershipTypes.includes(type)
      ? filters.ownershipTypes.filter(t => t !== type)
      : [...filters.ownershipTypes, type];
    updateFilter('ownershipTypes', newTypes);
  };

  const togglePlotOwnership = (type: string) => {
    const newTypes = filters.plotOwnership.includes(type)
      ? filters.plotOwnership.filter(t => t !== type)
      : [...filters.plotOwnership, type];
    updateFilter('plotOwnership', newTypes);
  };

  const toggleHeatingType = (type: string) => {
    const newTypes = filters.heatingTypes.includes(type)
      ? filters.heatingTypes.filter(t => t !== type)
      : [...filters.heatingTypes, type];
    updateFilter('heatingTypes', newTypes);
  };

  const toggleEnergyClass = (cls: string) => {
    const newClasses = filters.energyClasses.includes(cls)
      ? filters.energyClasses.filter(c => c !== cls)
      : [...filters.energyClasses, cls];
    updateFilter('energyClasses', newClasses);
  };

  const formatPrice = (price: number | null): string => {
    if (price === null) return '-';
    if (price >= 1000000) return `${(price / 1000000).toFixed(1)}M€`;
    if (price >= 1000) return `${(price / 1000).toFixed(0)}k€`;
    return `${price}€`;
  };

  if (optionsLoading) {
    return (
      <div style={panelStyle}>
        <div style={headerStyle}>
          <span>🔍 Filters</span>
        </div>
        <div style={{ padding: '12px', color: 'rgba(255,255,255,0.6)' }}>Loading options...</div>
      </div>
    );
  }

  return (
    <div style={panelStyle}>
      {/* Header */}
      <div style={headerStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>🔍 Filters</span>
          {activeFilterCount > 0 && (
            <span style={badgeStyle}>{activeFilterCount}</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {activeFilterCount > 0 && (
            <button onClick={resetFilters} style={resetButtonStyle}>
              Reset
            </button>
          )}
          <button onClick={() => setIsExpanded(!isExpanded)} style={toggleButtonStyle}>
            {isExpanded ? '▲' : '▼'}
          </button>
          {onClose && (
            <button onClick={onClose} style={toggleButtonStyle}>✕</button>
          )}
        </div>
      </div>

      {/* Collapsed Quick Filters */}
      {!isExpanded && (
        <div style={quickFiltersStyle}>
          {/* City pills */}
          {options?.cities && options.cities.length > 0 && (
            <div style={pillContainerStyle}>
              {options.cities.slice(0, 5).map(city => (
                <button
                  key={city}
                  onClick={() => toggleCity(city)}
                  style={{
                    ...pillStyle,
                    ...(filters.cities.includes(city) ? activePillStyle : {}),
                  }}
                >
                  {city}
                </button>
              ))}
            </div>
          )}

          {/* Room quick buttons */}
          <div style={pillContainerStyle}>
            {[1, 2, 3, 4].map(rooms => (
              <button
                key={rooms}
                onClick={() => {
                  const isActive = filters.minRooms === rooms && filters.maxRooms === rooms;
                  if (isActive) {
                    updateFilter('minRooms', null);
                    updateFilter('maxRooms', null);
                  } else {
                    updateFilter('minRooms', rooms);
                    updateFilter('maxRooms', rooms);
                  }
                }}
                style={{
                  ...pillStyle,
                  ...((filters.minRooms === rooms && filters.maxRooms === rooms) ? activePillStyle : {}),
                }}
              >
                {rooms}h
              </button>
            ))}
            <button
              onClick={() => {
                const isActive = filters.minRooms === 5;
                updateFilter('minRooms', isActive ? null : 5);
                updateFilter('maxRooms', null);
              }}
              style={{
                ...pillStyle,
                ...(filters.minRooms === 5 ? activePillStyle : {}),
              }}
            >
              5h+
            </button>
          </div>
        </div>
      )}

      {/* Expanded Full Filters */}
      {isExpanded && (
        <div style={expandedFiltersStyle}>
          {/* Cities Section */}
          <div style={sectionStyle}>
            <div style={sectionHeaderStyle}>📍 Cities</div>
            <div style={checkboxGridStyle}>
              {options?.cities.map(city => (
                <label key={city} style={checkboxLabelStyle}>
                  <input
                    type="checkbox"
                    checked={filters.cities.includes(city)}
                    onChange={() => toggleCity(city)}
                    style={checkboxStyle}
                  />
                  {city}
                </label>
              ))}
            </div>
          </div>

          {/* Rooms Range */}
          <div style={sectionStyle}>
            <div style={sectionHeaderStyle}>
              🚪 Rooms: {localRoomRange[0] ?? options?.minRooms ?? 1} - {localRoomRange[1] ?? options?.maxRooms ?? 10}
            </div>
            <div style={rangeContainerStyle}>
              <input
                type="range"
                min={options?.minRooms ?? 1}
                max={options?.maxRooms ?? 10}
                step={1}
                value={localRoomRange[0] ?? options?.minRooms ?? 1}
                onChange={(e) => setLocalRoomRange([parseFloat(e.target.value), localRoomRange[1]])}
                style={rangeInputStyle}
              />
              <input
                type="range"
                min={options?.minRooms ?? 1}
                max={options?.maxRooms ?? 10}
                step={1}
                value={localRoomRange[1] ?? options?.maxRooms ?? 10}
                onChange={(e) => setLocalRoomRange([localRoomRange[0], parseFloat(e.target.value)])}
                style={rangeInputStyle}
              />
            </div>
          </div>

          {/* Price Range */}
          <div style={sectionStyle}>
            <div style={sectionHeaderStyle}>
              💰 Price: {formatPrice(localPriceRange[0] ?? options?.minPrice ?? 0)} - {formatPrice(localPriceRange[1] ?? options?.maxPrice ?? 2000000)}
            </div>
            <div style={rangeContainerStyle}>
              <input
                type="range"
                min={options?.minPrice ?? 0}
                max={options?.maxPrice ?? 2000000}
                step={10000}
                value={localPriceRange[0] ?? options?.minPrice ?? 0}
                onChange={(e) => setLocalPriceRange([parseInt(e.target.value), localPriceRange[1]])}
                style={rangeInputStyle}
              />
              <input
                type="range"
                min={options?.minPrice ?? 0}
                max={options?.maxPrice ?? 2000000}
                step={10000}
                value={localPriceRange[1] ?? options?.maxPrice ?? 2000000}
                onChange={(e) => setLocalPriceRange([localPriceRange[0], parseInt(e.target.value)])}
                style={rangeInputStyle}
              />
            </div>
          </div>

          {/* Size Range */}
          <div style={sectionStyle}>
            <div style={sectionHeaderStyle}>
              📐 Size: {localSizeRange[0] ?? options?.minSize ?? 0}m² - {localSizeRange[1] ?? options?.maxSize ?? 500}m²
            </div>
            <div style={rangeContainerStyle}>
              <input
                type="range"
                min={options?.minSize ?? 0}
                max={options?.maxSize ?? 500}
                step={5}
                value={localSizeRange[0] ?? options?.minSize ?? 0}
                onChange={(e) => setLocalSizeRange([parseFloat(e.target.value), localSizeRange[1]])}
                style={rangeInputStyle}
              />
              <input
                type="range"
                min={options?.minSize ?? 0}
                max={options?.maxSize ?? 500}
                step={5}
                value={localSizeRange[1] ?? options?.maxSize ?? 500}
                onChange={(e) => setLocalSizeRange([localSizeRange[0], parseFloat(e.target.value)])}
                style={rangeInputStyle}
              />
            </div>
          </div>

          {/* Building Types */}
          <div style={sectionStyle}>
            <div style={sectionHeaderStyle}>🏠 Building Type</div>
            <div style={checkboxGridStyle}>
              {options?.buildingTypes.map(type => (
                <label key={type} style={checkboxLabelStyle}>
                  <input
                    type="checkbox"
                    checked={filters.buildingTypes.includes(type)}
                    onChange={() => toggleBuildingType(type)}
                    style={checkboxStyle}
                  />
                  {type}
                </label>
              ))}
            </div>
          </div>

          {/* Conditions */}
          <div style={sectionStyle}>
            <div style={sectionHeaderStyle}>✨ Condition</div>
            <div style={checkboxGridStyle}>
              {options?.conditions.map(condition => (
                <label key={condition} style={checkboxLabelStyle}>
                  <input
                    type="checkbox"
                    checked={filters.conditions.includes(condition)}
                    onChange={() => toggleCondition(condition)}
                    style={checkboxStyle}
                  />
                  {condition}
                </label>
              ))}
            </div>
          </div>

          {/* Features */}
          <div style={sectionStyle}>
            <div style={sectionHeaderStyle}>🎯 Features</div>
            <div style={featureGridStyle}>
              <button
                onClick={() => toggleFeature('hasBalcony')}
                style={{
                  ...featureButtonStyle,
                  ...(filters.hasBalcony ? activeFeatureStyle : {}),
                }}
              >
                🌿 Balcony
              </button>
              <button
                onClick={() => toggleFeature('hasElevator')}
                style={{
                  ...featureButtonStyle,
                  ...(filters.hasElevator ? activeFeatureStyle : {}),
                }}
              >
                🛗 Elevator
              </button>
              <button
                onClick={() => toggleFeature('hasSauna')}
                style={{
                  ...featureButtonStyle,
                  ...(filters.hasSauna ? activeFeatureStyle : {}),
                }}
              >
                🧖 Sauna
              </button>
              <button
                onClick={() => toggleFeature('hasParking')}
                style={{
                  ...featureButtonStyle,
                  ...(filters.hasParking ? activeFeatureStyle : {}),
                }}
              >
                🚗 Parking
              </button>
              <button
                onClick={() => toggleFeature('isNewConstruction')}
                style={{
                  ...featureButtonStyle,
                  ...(filters.isNewConstruction ? activeFeatureStyle : {}),
                }}
              >
                🆕 New Build
              </button>
            </div>
          </div>

          {/* Ownership Type (Phase 2) */}
          {options?.ownershipTypes && options.ownershipTypes.length > 0 && (
            <div style={sectionStyle}>
              <div style={sectionHeaderStyle}>🏠 Ownership Type</div>
              <div style={checkboxGridStyle}>
                {options.ownershipTypes.map(type => (
                  <label key={type} style={checkboxLabelStyle}>
                    <input
                      type="checkbox"
                      checked={filters.ownershipTypes.includes(type)}
                      onChange={() => toggleOwnershipType(type)}
                      style={checkboxStyle}
                    />
                    {type === 'omistus' ? 'Omistus (Own)' :
                     type === 'asumisoikeus' ? 'Asumisoikeus (Right-of-occupancy)' :
                     type === 'osaomistus' ? 'Osaomistus (Part ownership)' : type}
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Plot Ownership (Phase 2) */}
          {options?.plotOwnership && options.plotOwnership.length > 0 && (
            <div style={sectionStyle}>
              <div style={sectionHeaderStyle}>🏞️ Plot Ownership</div>
              <div style={checkboxGridStyle}>
                {options.plotOwnership.map(type => (
                  <label key={type} style={checkboxLabelStyle}>
                    <input
                      type="checkbox"
                      checked={filters.plotOwnership.includes(type)}
                      onChange={() => togglePlotOwnership(type)}
                      style={checkboxStyle}
                    />
                    {type === 'oma' ? 'Oma (Owned)' :
                     type === 'vuokra' ? 'Vuokra (Leased)' :
                     type === 'valinnainen' ? 'Valinnainen (Optional)' : type}
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Energy Class (Phase 2) */}
          {options?.energyClasses && options.energyClasses.length > 0 && (
            <div style={sectionStyle}>
              <div style={sectionHeaderStyle}>⚡ Energy Class</div>
              <div style={pillContainerStyle}>
                {options.energyClasses.map(cls => (
                  <button
                    key={cls}
                    onClick={() => toggleEnergyClass(cls)}
                    style={{
                      ...pillStyle,
                      ...(filters.energyClasses.includes(cls) ? activePillStyle : {}),
                    }}
                  >
                    {cls}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Heating Type (Phase 2) */}
          {options?.heatingTypes && options.heatingTypes.length > 0 && (
            <div style={sectionStyle}>
              <div style={sectionHeaderStyle}>🔥 Heating Type</div>
              <div style={checkboxGridStyle}>
                {options.heatingTypes.map(type => (
                  <label key={type} style={checkboxLabelStyle}>
                    <input
                      type="checkbox"
                      checked={filters.heatingTypes.includes(type)}
                      onChange={() => toggleHeatingType(type)}
                      style={checkboxStyle}
                    />
                    {type}
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Styles
const panelStyle: React.CSSProperties = {
  background: 'rgba(0,0,0,0.9)',
  borderRadius: '12px',
  color: 'white',
  fontFamily: 'system-ui, -apple-system, sans-serif',
  fontSize: '13px',
  boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
  maxWidth: '320px',
  overflow: 'hidden',
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '12px 16px',
  borderBottom: '1px solid rgba(255,255,255,0.1)',
  fontWeight: 600,
  fontSize: '14px',
};

const badgeStyle: React.CSSProperties = {
  background: '#3b82f6',
  borderRadius: '10px',
  padding: '2px 8px',
  fontSize: '11px',
  fontWeight: 600,
};

const resetButtonStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.1)',
  border: 'none',
  borderRadius: '4px',
  color: 'rgba(255,255,255,0.8)',
  padding: '4px 8px',
  fontSize: '11px',
  cursor: 'pointer',
};

const toggleButtonStyle: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: 'rgba(255,255,255,0.6)',
  cursor: 'pointer',
  fontSize: '12px',
  padding: '4px',
};

const quickFiltersStyle: React.CSSProperties = {
  padding: '12px 16px',
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
};

const pillContainerStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '6px',
};

const pillStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.1)',
  border: '1px solid rgba(255,255,255,0.2)',
  borderRadius: '16px',
  color: 'rgba(255,255,255,0.8)',
  padding: '4px 12px',
  fontSize: '12px',
  cursor: 'pointer',
  transition: 'all 0.2s',
};

const activePillStyle: React.CSSProperties = {
  background: '#3b82f6',
  borderColor: '#3b82f6',
  color: 'white',
};

const expandedFiltersStyle: React.CSSProperties = {
  padding: '12px 16px',
  maxHeight: '60vh',
  overflowY: 'auto',
};

const sectionStyle: React.CSSProperties = {
  marginBottom: '16px',
};

const sectionHeaderStyle: React.CSSProperties = {
  fontSize: '12px',
  fontWeight: 600,
  marginBottom: '8px',
  color: 'rgba(255,255,255,0.9)',
};

const checkboxGridStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
};

const checkboxLabelStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  fontSize: '12px',
  color: 'rgba(255,255,255,0.8)',
  cursor: 'pointer',
};

const checkboxStyle: React.CSSProperties = {
  accentColor: '#3b82f6',
};

const rangeContainerStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
};

const rangeInputStyle: React.CSSProperties = {
  width: '100%',
  accentColor: '#3b82f6',
};

const featureGridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, 1fr)',
  gap: '8px',
};

const featureButtonStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.1)',
  border: '1px solid rgba(255,255,255,0.2)',
  borderRadius: '8px',
  color: 'rgba(255,255,255,0.8)',
  padding: '8px',
  fontSize: '12px',
  cursor: 'pointer',
  transition: 'all 0.2s',
  textAlign: 'center',
};

const activeFeatureStyle: React.CSSProperties = {
  background: 'rgba(59, 130, 246, 0.3)',
  borderColor: '#3b82f6',
  color: 'white',
};
