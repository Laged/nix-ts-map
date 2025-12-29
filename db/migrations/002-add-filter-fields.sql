-- ============================================================================
-- MIGRATION 002: Add Filter Fields for Ownership Type and Plot Ownership
-- ============================================================================
-- This migration adds critical missing fields identified in the implementation
-- plan for frontend filtering capabilities.
--
-- Date: 2025-12-29
-- Author: Migration Agent
-- ============================================================================

-- Add new columns to apartment_listings table
-- Note: In ClickHouse, ALTER TABLE ADD COLUMN is a lightweight operation
-- that doesn't rewrite data. Existing rows get default values.

-- HIGH PRIORITY: Ownership and plot fields (user specifically requested)
ALTER TABLE apartment_listings
  ADD COLUMN IF NOT EXISTS ownership_type LowCardinality(String) DEFAULT '';

ALTER TABLE apartment_listings
  ADD COLUMN IF NOT EXISTS plot_ownership LowCardinality(String) DEFAULT '';

-- MEDIUM PRIORITY: Additional useful filter fields
ALTER TABLE apartment_listings
  ADD COLUMN IF NOT EXISTS heating_type LowCardinality(String) DEFAULT '';

ALTER TABLE apartment_listings
  ADD COLUMN IF NOT EXISTS plot_size_m2 Float64 DEFAULT 0;

ALTER TABLE apartment_listings
  ADD COLUMN IF NOT EXISTS energy_class LowCardinality(String) DEFAULT '';

ALTER TABLE apartment_listings
  ADD COLUMN IF NOT EXISTS monthly_fee UInt32 DEFAULT 0;

ALTER TABLE apartment_listings
  ADD COLUMN IF NOT EXISTS unencumbered_price UInt64 DEFAULT 0;

-- LOW PRIORITY: Boolean flags
ALTER TABLE apartment_listings
  ADD COLUMN IF NOT EXISTS is_new_construction Bool DEFAULT false;

-- ============================================================================
-- VERIFICATION QUERIES (run after migration)
-- ============================================================================
-- SELECT
--   name,
--   type,
--   default_expression
-- FROM system.columns
-- WHERE database = currentDatabase()
--   AND table = 'apartment_listings'
--   AND name IN ('ownership_type', 'plot_ownership', 'heating_type',
--                'plot_size_m2', 'energy_class', 'monthly_fee',
--                'unencumbered_price', 'is_new_construction');

-- ============================================================================
-- VALUE MAPPINGS REFERENCE
-- ============================================================================
-- ownership_type values (Finnish -> stored):
--   'omistus'       -> 'omistus'       (Owned)
--   'asumisoikeus'  -> 'asumisoikeus'  (Right-of-occupancy)
--   'osaomistus'    -> 'osaomistus'    (Part ownership)
--
-- plot_ownership values (Finnish -> stored):
--   'oma'           -> 'oma'           (Owned plot)
--   'vuokra'        -> 'vuokra'        (Leased plot)
--   'valinnainen'   -> 'valinnainen'   (Optional lease)
--
-- heating_type values:
--   'kaukolämpö', 'maalämpö', 'sähkö', 'öljy', 'kaasu', 'puu',
--   'pelletti', 'ilmalämpöpumppu', 'vesikiertoinen', 'suora sähkö', 'muu'
--
-- energy_class values: 'A', 'B', 'C', 'D', 'E', 'F', 'G'
