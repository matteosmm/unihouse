-- =====================================================
-- UniHouse Database Setup - Part 1: Extensions
-- =====================================================
-- Enable required PostgreSQL extensions
-- Run this first before creating tables

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enable PostGIS for location features (future use)
CREATE EXTENSION IF NOT EXISTS "postgis";

-- Enable pg_trgm for full-text search
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
