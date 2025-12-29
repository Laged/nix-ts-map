import { GraphQLResolveInfo, GraphQLScalarType, GraphQLScalarTypeConfig } from 'graphql';
import { Context } from '../context';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type RequireFields<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  DateTime: { input: any; output: any; }
};

/** @deprecated This type is for flight tracking. Use ApartmentPosition instead. */
export type AircraftPosition = {
  __typename?: 'AircraftPosition';
  altitude: Scalars['Float']['output'];
  icao24: Scalars['String']['output'];
  lastSeen: Scalars['DateTime']['output'];
  latitude: Scalars['Float']['output'];
  longitude: Scalars['Float']['output'];
};

/** Input type for filtering apartment listings */
export type ApartmentFilters = {
  /** Filter by building types (e.g., ['kerrostalo', 'rivitalo']) */
  buildingTypes?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by city names (e.g., ['Helsinki', 'Espoo']) */
  cities?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by condition (e.g., ['hyvä', 'uusi']) */
  conditions?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by energy class (e.g., ['A', 'B', 'C']) */
  energyClasses?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter for apartments with balcony */
  hasBalcony?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter for apartments with elevator */
  hasElevator?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter for apartments with parking */
  hasParking?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter for apartments with sauna */
  hasSauna?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by heating type (e.g., ['kaukolämpö', 'maalämpö']) */
  heatingTypes?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter for new construction only */
  isNewConstruction?: InputMaybe<Scalars['Boolean']['input']>;
  /** Maximum price in euros */
  maxPrice?: InputMaybe<Scalars['Int']['input']>;
  /** Maximum number of rooms */
  maxRooms?: InputMaybe<Scalars['Float']['input']>;
  /** Maximum size in square meters */
  maxSize?: InputMaybe<Scalars['Float']['input']>;
  /** Maximum construction year */
  maxYearBuilt?: InputMaybe<Scalars['Int']['input']>;
  /** Minimum price in euros */
  minPrice?: InputMaybe<Scalars['Int']['input']>;
  /** Minimum number of rooms */
  minRooms?: InputMaybe<Scalars['Float']['input']>;
  /** Minimum size in square meters */
  minSize?: InputMaybe<Scalars['Float']['input']>;
  /** Minimum construction year */
  minYearBuilt?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by ownership type (e.g., ['omistus', 'asumisoikeus']) */
  ownershipTypes?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by plot ownership (e.g., ['oma', 'vuokra']) */
  plotOwnership?: InputMaybe<Array<Scalars['String']['input']>>;
};

/** Represents the current position and price of an apartment listing. */
export type ApartmentPosition = {
  __typename?: 'ApartmentPosition';
  /** Street address */
  address?: Maybe<Scalars['String']['output']>;
  /** City name */
  city?: Maybe<Scalars['String']['output']>;
  /** Last time this listing was updated */
  lastUpdated: Scalars['DateTime']['output'];
  /** Latitude in decimal degrees */
  latitude: Scalars['Float']['output'];
  /** Unique listing ID from the data source */
  listingId: Scalars['String']['output'];
  /** Longitude in decimal degrees */
  longitude: Scalars['Float']['output'];
  /** Current price in euros */
  price: Scalars['Int']['output'];
  /** Price per square meter in euros */
  pricePerSqm: Scalars['Float']['output'];
  /** Number of rooms */
  rooms: Scalars['Float']['output'];
  /** Size in square meters */
  size: Scalars['Float']['output'];
  /** URL to the original listing */
  url?: Maybe<Scalars['String']['output']>;
};

/** Statistics about the apartment data in the database. */
export type ApartmentStats = {
  __typename?: 'ApartmentStats';
  /** Average price per square meter across all listings */
  avgPricePerSqm: Scalars['Float']['output'];
  /** Number of hexagons with data (at resolution 6) */
  hexagonsWithData: Scalars['Int']['output'];
  /** Total number of apartment listing records */
  totalListings: Scalars['Int']['output'];
  /** Number of unique apartments */
  uniqueApartments: Scalars['Int']['output'];
};

/** Available filter options for UI dropdowns */
export type FilterOptions = {
  __typename?: 'FilterOptions';
  /** List of available building types */
  buildingTypes: Array<Scalars['String']['output']>;
  /** List of available cities */
  cities: Array<Scalars['String']['output']>;
  /** List of available conditions */
  conditions: Array<Scalars['String']['output']>;
  /** List of available energy classes */
  energyClasses: Array<Scalars['String']['output']>;
  /** List of available heating types */
  heatingTypes: Array<Scalars['String']['output']>;
  /** Maximum price in the database */
  maxPrice: Scalars['Int']['output'];
  /** Maximum number of rooms */
  maxRooms: Scalars['Float']['output'];
  /** Maximum size in the database */
  maxSize: Scalars['Float']['output'];
  /** Maximum year built in the database */
  maxYearBuilt: Scalars['Int']['output'];
  /** Minimum price in the database */
  minPrice: Scalars['Int']['output'];
  /** Minimum number of rooms */
  minRooms: Scalars['Float']['output'];
  /** Minimum size in the database */
  minSize: Scalars['Float']['output'];
  /** Minimum year built in the database */
  minYearBuilt: Scalars['Int']['output'];
  /** List of available ownership types */
  ownershipTypes: Array<Scalars['String']['output']>;
  /** List of available plot ownership options */
  plotOwnership: Array<Scalars['String']['output']>;
};

/** @deprecated This type is for flight tracking. Use ApartmentStats instead. */
export type FlightStats = {
  __typename?: 'FlightStats';
  totalEvents: Scalars['Int']['output'];
  uniqueFlights: Scalars['Int']['output'];
};

/**
 * Aggregated data for a single hexagonal grid cell.
 * Used for heatmap visualization of apartment prices.
 */
export type HexGridCell = {
  __typename?: 'HexGridCell';
  /** Number of apartments in this hexagon */
  apartmentCount: Scalars['Int']['output'];
  /** Average total price in euros */
  avgPrice: Scalars['Float']['output'];
  /** Average price per square meter in euros */
  avgPricePerSqm: Scalars['Float']['output'];
  /** Average number of rooms */
  avgRooms: Scalars['Float']['output'];
  /** Average apartment size in square meters */
  avgSize: Scalars['Float']['output'];
  /** H3 index of the hexagon */
  h3Index: Scalars['String']['output'];
};

/**
 * Detailed summary for a specific hexagon.
 * Used for hover tooltips and detailed hex information panel.
 */
export type HexSummary = {
  __typename?: 'HexSummary';
  /** Total number of apartments in this hexagon */
  apartmentCount: Scalars['Int']['output'];
  /** Average total price in euros */
  avgPrice: Scalars['Float']['output'];
  /** Average price per square meter in euros */
  avgPricePerSqm: Scalars['Float']['output'];
  /** Average number of rooms */
  avgRooms: Scalars['Float']['output'];
  /** Average apartment size in square meters */
  avgSize: Scalars['Float']['output'];
  /** H3 index of the hexagon */
  h3Index: Scalars['String']['output'];
  /** Maximum total price in euros */
  maxPrice: Scalars['Float']['output'];
  /** Maximum price per square meter in euros */
  maxPricePerSqm: Scalars['Float']['output'];
  /** Maximum apartment size in square meters */
  maxSize: Scalars['Float']['output'];
  /** Minimum total price in euros */
  minPrice: Scalars['Float']['output'];
  /** Minimum price per square meter in euros */
  minPricePerSqm: Scalars['Float']['output'];
  /** Minimum apartment size in square meters */
  minSize: Scalars['Float']['output'];
  /** Most recent listings in this hexagon */
  recentListings: Array<ApartmentPosition>;
};

export type Query = {
  __typename?: 'Query';
  /** Fetches statistics about scraped apartment data. */
  apartmentStats: ApartmentStats;
  /** Fetches available filter options for UI dropdowns. */
  filterOptions: FilterOptions;
  /** @deprecated Use apartmentStats instead */
  flightStats: FlightStats;
  /**
   * Fetches aggregated apartment price data for a hexagonal grid.
   * Used for heatmap visualization of price per square meter.
   */
  hexGrid: Array<HexGridCell>;
  /**
   * Fetches detailed summary for a specific hexagon.
   * Used for hover tooltips and detailed hex information.
   */
  hexSummary?: Maybe<HexSummary>;
  /** @deprecated Use latestApartmentListings instead */
  latestAircraftPositions: Array<AircraftPosition>;
  /**
   * Fetches the most recent apartment listings within a bounding box.
   * Returns the latest price and details for each unique listing.
   */
  latestApartmentListings: Array<ApartmentPosition>;
};


export type QueryApartmentStatsArgs = {
  filters?: InputMaybe<ApartmentFilters>;
};


export type QueryHexGridArgs = {
  bbox: Array<Scalars['Float']['input']>;
  filters?: InputMaybe<ApartmentFilters>;
  resolution: Scalars['Int']['input'];
};


export type QueryHexSummaryArgs = {
  filters?: InputMaybe<ApartmentFilters>;
  h3Index: Scalars['String']['input'];
  resolution: Scalars['Int']['input'];
};


export type QueryLatestAircraftPositionsArgs = {
  bbox: Array<Scalars['Float']['input']>;
  since: Scalars['DateTime']['input'];
};


export type QueryLatestApartmentListingsArgs = {
  bbox: Array<Scalars['Float']['input']>;
  filters?: InputMaybe<ApartmentFilters>;
  limit?: InputMaybe<Scalars['Int']['input']>;
};

export type WithIndex<TObject> = TObject & Record<string, any>;
export type ResolversObject<TObject> = WithIndex<TObject>;

export type ResolverTypeWrapper<T> = Promise<T> | T;


export type ResolverWithResolve<TResult, TParent, TContext, TArgs> = {
  resolve: ResolverFn<TResult, TParent, TContext, TArgs>;
};
export type Resolver<TResult, TParent = {}, TContext = {}, TArgs = {}> = ResolverFn<TResult, TParent, TContext, TArgs> | ResolverWithResolve<TResult, TParent, TContext, TArgs>;

export type ResolverFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => Promise<TResult> | TResult;

export type SubscriptionSubscribeFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => AsyncIterable<TResult> | Promise<AsyncIterable<TResult>>;

export type SubscriptionResolveFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;

export interface SubscriptionSubscriberObject<TResult, TKey extends string, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<{ [key in TKey]: TResult }, TParent, TContext, TArgs>;
  resolve?: SubscriptionResolveFn<TResult, { [key in TKey]: TResult }, TContext, TArgs>;
}

export interface SubscriptionResolverObject<TResult, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<any, TParent, TContext, TArgs>;
  resolve: SubscriptionResolveFn<TResult, any, TContext, TArgs>;
}

export type SubscriptionObject<TResult, TKey extends string, TParent, TContext, TArgs> =
  | SubscriptionSubscriberObject<TResult, TKey, TParent, TContext, TArgs>
  | SubscriptionResolverObject<TResult, TParent, TContext, TArgs>;

export type SubscriptionResolver<TResult, TKey extends string, TParent = {}, TContext = {}, TArgs = {}> =
  | ((...args: any[]) => SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>)
  | SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>;

export type TypeResolveFn<TTypes, TParent = {}, TContext = {}> = (
  parent: TParent,
  context: TContext,
  info: GraphQLResolveInfo
) => Maybe<TTypes> | Promise<Maybe<TTypes>>;

export type IsTypeOfResolverFn<T = {}, TContext = {}> = (obj: T, context: TContext, info: GraphQLResolveInfo) => boolean | Promise<boolean>;

export type NextResolverFn<T> = () => Promise<T>;

export type DirectiveResolverFn<TResult = {}, TParent = {}, TContext = {}, TArgs = {}> = (
  next: NextResolverFn<TResult>,
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;



/** Mapping between all available schema types and the resolvers types */
export type ResolversTypes = ResolversObject<{
  AircraftPosition: ResolverTypeWrapper<AircraftPosition>;
  ApartmentFilters: ApartmentFilters;
  ApartmentPosition: ResolverTypeWrapper<ApartmentPosition>;
  ApartmentStats: ResolverTypeWrapper<ApartmentStats>;
  Boolean: ResolverTypeWrapper<Scalars['Boolean']['output']>;
  DateTime: ResolverTypeWrapper<Scalars['DateTime']['output']>;
  FilterOptions: ResolverTypeWrapper<FilterOptions>;
  FlightStats: ResolverTypeWrapper<FlightStats>;
  Float: ResolverTypeWrapper<Scalars['Float']['output']>;
  HexGridCell: ResolverTypeWrapper<HexGridCell>;
  HexSummary: ResolverTypeWrapper<HexSummary>;
  Int: ResolverTypeWrapper<Scalars['Int']['output']>;
  Query: ResolverTypeWrapper<{}>;
  String: ResolverTypeWrapper<Scalars['String']['output']>;
}>;

/** Mapping between all available schema types and the resolvers parents */
export type ResolversParentTypes = ResolversObject<{
  AircraftPosition: AircraftPosition;
  ApartmentFilters: ApartmentFilters;
  ApartmentPosition: ApartmentPosition;
  ApartmentStats: ApartmentStats;
  Boolean: Scalars['Boolean']['output'];
  DateTime: Scalars['DateTime']['output'];
  FilterOptions: FilterOptions;
  FlightStats: FlightStats;
  Float: Scalars['Float']['output'];
  HexGridCell: HexGridCell;
  HexSummary: HexSummary;
  Int: Scalars['Int']['output'];
  Query: {};
  String: Scalars['String']['output'];
}>;

export type AircraftPositionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['AircraftPosition'] = ResolversParentTypes['AircraftPosition']> = ResolversObject<{
  altitude?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  icao24?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  lastSeen?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  latitude?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  longitude?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
}>;

export type ApartmentPositionResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ApartmentPosition'] = ResolversParentTypes['ApartmentPosition']> = ResolversObject<{
  address?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  city?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  lastUpdated?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  latitude?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  listingId?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  longitude?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  price?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  pricePerSqm?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  rooms?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  size?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  url?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
}>;

export type ApartmentStatsResolvers<ContextType = Context, ParentType extends ResolversParentTypes['ApartmentStats'] = ResolversParentTypes['ApartmentStats']> = ResolversObject<{
  avgPricePerSqm?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  hexagonsWithData?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  totalListings?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  uniqueApartments?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
}>;

export interface DateTimeScalarConfig extends GraphQLScalarTypeConfig<ResolversTypes['DateTime'], any> {
  name: 'DateTime';
}

export type FilterOptionsResolvers<ContextType = Context, ParentType extends ResolversParentTypes['FilterOptions'] = ResolversParentTypes['FilterOptions']> = ResolversObject<{
  buildingTypes?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  cities?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  conditions?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  energyClasses?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  heatingTypes?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  maxPrice?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  maxRooms?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  maxSize?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  maxYearBuilt?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  minPrice?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  minRooms?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  minSize?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  minYearBuilt?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  ownershipTypes?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  plotOwnership?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
}>;

export type FlightStatsResolvers<ContextType = Context, ParentType extends ResolversParentTypes['FlightStats'] = ResolversParentTypes['FlightStats']> = ResolversObject<{
  totalEvents?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  uniqueFlights?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
}>;

export type HexGridCellResolvers<ContextType = Context, ParentType extends ResolversParentTypes['HexGridCell'] = ResolversParentTypes['HexGridCell']> = ResolversObject<{
  apartmentCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  avgPrice?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  avgPricePerSqm?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  avgRooms?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  avgSize?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  h3Index?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
}>;

export type HexSummaryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['HexSummary'] = ResolversParentTypes['HexSummary']> = ResolversObject<{
  apartmentCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  avgPrice?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  avgPricePerSqm?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  avgRooms?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  avgSize?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  h3Index?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  maxPrice?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  maxPricePerSqm?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  maxSize?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  minPrice?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  minPricePerSqm?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  minSize?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  recentListings?: Resolver<Array<ResolversTypes['ApartmentPosition']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
}>;

export type QueryResolvers<ContextType = Context, ParentType extends ResolversParentTypes['Query'] = ResolversParentTypes['Query']> = ResolversObject<{
  apartmentStats?: Resolver<ResolversTypes['ApartmentStats'], ParentType, ContextType, Partial<QueryApartmentStatsArgs>>;
  filterOptions?: Resolver<ResolversTypes['FilterOptions'], ParentType, ContextType>;
  flightStats?: Resolver<ResolversTypes['FlightStats'], ParentType, ContextType>;
  hexGrid?: Resolver<Array<ResolversTypes['HexGridCell']>, ParentType, ContextType, RequireFields<QueryHexGridArgs, 'bbox' | 'resolution'>>;
  hexSummary?: Resolver<Maybe<ResolversTypes['HexSummary']>, ParentType, ContextType, RequireFields<QueryHexSummaryArgs, 'h3Index' | 'resolution'>>;
  latestAircraftPositions?: Resolver<Array<ResolversTypes['AircraftPosition']>, ParentType, ContextType, RequireFields<QueryLatestAircraftPositionsArgs, 'bbox' | 'since'>>;
  latestApartmentListings?: Resolver<Array<ResolversTypes['ApartmentPosition']>, ParentType, ContextType, RequireFields<QueryLatestApartmentListingsArgs, 'bbox'>>;
}>;

export type Resolvers<ContextType = Context> = ResolversObject<{
  AircraftPosition?: AircraftPositionResolvers<ContextType>;
  ApartmentPosition?: ApartmentPositionResolvers<ContextType>;
  ApartmentStats?: ApartmentStatsResolvers<ContextType>;
  DateTime?: GraphQLScalarType;
  FilterOptions?: FilterOptionsResolvers<ContextType>;
  FlightStats?: FlightStatsResolvers<ContextType>;
  HexGridCell?: HexGridCellResolvers<ContextType>;
  HexSummary?: HexSummaryResolvers<ContextType>;
  Query?: QueryResolvers<ContextType>;
}>;

