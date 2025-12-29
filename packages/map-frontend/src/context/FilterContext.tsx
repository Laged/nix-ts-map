import { createContext, useContext, useState, useCallback, useMemo, type ReactNode } from 'react';

/**
 * Filter state interface matching GraphQL ApartmentFilters input
 */
export interface FilterState {
  cities: string[];
  minRooms: number | null;
  maxRooms: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  minSize: number | null;
  maxSize: number | null;
  buildingTypes: string[];
  minYearBuilt: number | null;
  maxYearBuilt: number | null;
  conditions: string[];
  hasBalcony: boolean | null;
  hasElevator: boolean | null;
  hasSauna: boolean | null;
  hasParking: boolean | null;
  // Phase 2 fields
  ownershipTypes: string[];
  plotOwnership: string[];
  heatingTypes: string[];
  energyClasses: string[];
  isNewConstruction: boolean | null;
}

/**
 * Default filter state - Helsinki family apartments
 */
export const DEFAULT_FILTERS: FilterState = {
  cities: ['Helsinki'],
  minRooms: 3,
  maxRooms: 5,
  minPrice: 600000,
  maxPrice: 1200000,
  minSize: 90,
  maxSize: 120,
  buildingTypes: [],
  minYearBuilt: null,
  maxYearBuilt: null,
  conditions: [],
  hasBalcony: null,
  hasElevator: null,
  hasSauna: null,
  hasParking: null,
  // Phase 2 fields - default to empty/null (show all)
  ownershipTypes: [],
  plotOwnership: [],
  heatingTypes: [],
  energyClasses: [],
  isNewConstruction: null,
};

/**
 * Filter context value interface
 */
interface FilterContextValue {
  filters: FilterState;
  setFilters: (filters: FilterState) => void;
  updateFilter: <K extends keyof FilterState>(key: K, value: FilterState[K]) => void;
  resetFilters: () => void;
  activeFilterCount: number;
  isFiltered: boolean;
  graphqlFilters: Record<string, unknown> | null;
}

const FilterContext = createContext<FilterContextValue | null>(null);

/**
 * Convert filter state to GraphQL input format
 * Returns null if no filters are active
 */
function toGraphQLFilters(filters: FilterState): Record<string, unknown> | null {
  const result: Record<string, unknown> = {};
  let hasActiveFilter = false;

  if (filters.cities.length > 0) {
    result.cities = filters.cities;
    hasActiveFilter = true;
  }
  if (filters.minRooms != null) {
    result.minRooms = filters.minRooms;
    hasActiveFilter = true;
  }
  if (filters.maxRooms != null) {
    result.maxRooms = filters.maxRooms;
    hasActiveFilter = true;
  }
  if (filters.minPrice != null) {
    result.minPrice = filters.minPrice;
    hasActiveFilter = true;
  }
  if (filters.maxPrice != null) {
    result.maxPrice = filters.maxPrice;
    hasActiveFilter = true;
  }
  if (filters.minSize != null) {
    result.minSize = filters.minSize;
    hasActiveFilter = true;
  }
  if (filters.maxSize != null) {
    result.maxSize = filters.maxSize;
    hasActiveFilter = true;
  }
  if (filters.buildingTypes.length > 0) {
    result.buildingTypes = filters.buildingTypes;
    hasActiveFilter = true;
  }
  if (filters.minYearBuilt != null) {
    result.minYearBuilt = filters.minYearBuilt;
    hasActiveFilter = true;
  }
  if (filters.maxYearBuilt != null) {
    result.maxYearBuilt = filters.maxYearBuilt;
    hasActiveFilter = true;
  }
  if (filters.conditions.length > 0) {
    result.conditions = filters.conditions;
    hasActiveFilter = true;
  }
  if (filters.hasBalcony != null) {
    result.hasBalcony = filters.hasBalcony;
    hasActiveFilter = true;
  }
  if (filters.hasElevator != null) {
    result.hasElevator = filters.hasElevator;
    hasActiveFilter = true;
  }
  if (filters.hasSauna != null) {
    result.hasSauna = filters.hasSauna;
    hasActiveFilter = true;
  }
  if (filters.hasParking != null) {
    result.hasParking = filters.hasParking;
    hasActiveFilter = true;
  }
  // Phase 2 filters
  if (filters.ownershipTypes.length > 0) {
    result.ownershipTypes = filters.ownershipTypes;
    hasActiveFilter = true;
  }
  if (filters.plotOwnership.length > 0) {
    result.plotOwnership = filters.plotOwnership;
    hasActiveFilter = true;
  }
  if (filters.heatingTypes.length > 0) {
    result.heatingTypes = filters.heatingTypes;
    hasActiveFilter = true;
  }
  if (filters.energyClasses.length > 0) {
    result.energyClasses = filters.energyClasses;
    hasActiveFilter = true;
  }
  if (filters.isNewConstruction != null) {
    result.isNewConstruction = filters.isNewConstruction;
    hasActiveFilter = true;
  }

  return hasActiveFilter ? result : null;
}

/**
 * Count number of active filters
 */
function countActiveFilters(filters: FilterState): number {
  let count = 0;

  if (filters.cities.length > 0) count++;
  if (filters.minRooms != null || filters.maxRooms != null) count++;
  if (filters.minPrice != null || filters.maxPrice != null) count++;
  if (filters.minSize != null || filters.maxSize != null) count++;
  if (filters.buildingTypes.length > 0) count++;
  if (filters.minYearBuilt != null || filters.maxYearBuilt != null) count++;
  if (filters.conditions.length > 0) count++;
  if (filters.hasBalcony != null) count++;
  if (filters.hasElevator != null) count++;
  if (filters.hasSauna != null) count++;
  if (filters.hasParking != null) count++;
  // Phase 2 filters
  if (filters.ownershipTypes.length > 0) count++;
  if (filters.plotOwnership.length > 0) count++;
  if (filters.heatingTypes.length > 0) count++;
  if (filters.energyClasses.length > 0) count++;
  if (filters.isNewConstruction != null) count++;

  return count;
}

interface FilterProviderProps {
  children: ReactNode;
}

/**
 * Filter provider component
 */
export function FilterProvider({ children }: FilterProviderProps) {
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);

  const updateFilter = useCallback(<K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, []);

  const activeFilterCount = useMemo(() => countActiveFilters(filters), [filters]);
  const isFiltered = activeFilterCount > 0;
  const graphqlFilters = useMemo(() => toGraphQLFilters(filters), [filters]);

  const value: FilterContextValue = {
    filters,
    setFilters,
    updateFilter,
    resetFilters,
    activeFilterCount,
    isFiltered,
    graphqlFilters,
  };

  return (
    <FilterContext.Provider value={value}>
      {children}
    </FilterContext.Provider>
  );
}

/**
 * Hook to use filter context
 */
export function useFilters() {
  const context = useContext(FilterContext);
  if (!context) {
    throw new Error('useFilters must be used within a FilterProvider');
  }
  return context;
}
