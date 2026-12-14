-- ============================================================
-- Fix RLS policies blocking authenticated users from fetching data
-- Root cause: Many tables only have TO public SELECT policies.
-- In Supabase, the `authenticated` role is separate from `public`.
-- When a user is signed in, they use the `authenticated` role,
-- which does NOT automatically inherit `public` role policies
-- in all contexts. We add explicit `TO authenticated` policies
-- for every table that authenticated users need to read/write.
-- ============================================================

-- ============================================================
-- 1. aircraft — add authenticated SELECT
-- ============================================================
DROP POLICY IF EXISTS "aircraft_authenticated_read" ON public.aircraft;
CREATE POLICY "aircraft_authenticated_read"
  ON public.aircraft
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "aircraft_authenticated_insert" ON public.aircraft;
CREATE POLICY "aircraft_authenticated_insert"
  ON public.aircraft
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "aircraft_authenticated_update" ON public.aircraft;
CREATE POLICY "aircraft_authenticated_update"
  ON public.aircraft
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "aircraft_authenticated_delete" ON public.aircraft;
CREATE POLICY "aircraft_authenticated_delete"
  ON public.aircraft
  FOR DELETE
  TO authenticated
  USING (true);

-- ============================================================
-- 2. aircraft_parts — add authenticated SELECT + write
-- ============================================================
DROP POLICY IF EXISTS "aircraft_parts_authenticated_read" ON public.aircraft_parts;
CREATE POLICY "aircraft_parts_authenticated_read"
  ON public.aircraft_parts
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "aircraft_parts_authenticated_insert" ON public.aircraft_parts;
CREATE POLICY "aircraft_parts_authenticated_insert"
  ON public.aircraft_parts
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "aircraft_parts_authenticated_update" ON public.aircraft_parts;
CREATE POLICY "aircraft_parts_authenticated_update"
  ON public.aircraft_parts
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "aircraft_parts_authenticated_delete" ON public.aircraft_parts;
CREATE POLICY "aircraft_parts_authenticated_delete"
  ON public.aircraft_parts
  FOR DELETE
  TO authenticated
  USING (true);

-- ============================================================
-- 3. corrosion_records — add authenticated SELECT + write
-- ============================================================
DROP POLICY IF EXISTS "corrosion_records_authenticated_read" ON public.corrosion_records;
CREATE POLICY "corrosion_records_authenticated_read"
  ON public.corrosion_records
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "corrosion_records_authenticated_insert" ON public.corrosion_records;
CREATE POLICY "corrosion_records_authenticated_insert"
  ON public.corrosion_records
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "corrosion_records_authenticated_update" ON public.corrosion_records;
CREATE POLICY "corrosion_records_authenticated_update"
  ON public.corrosion_records
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "corrosion_records_authenticated_delete" ON public.corrosion_records;
CREATE POLICY "corrosion_records_authenticated_delete"
  ON public.corrosion_records
  FOR DELETE
  TO authenticated
  USING (true);

-- ============================================================
-- 4. zone_images — add authenticated SELECT + write
-- ============================================================
DROP POLICY IF EXISTS "zone_images_authenticated_read" ON public.zone_images;
CREATE POLICY "zone_images_authenticated_read"
  ON public.zone_images
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "zone_images_authenticated_insert" ON public.zone_images;
CREATE POLICY "zone_images_authenticated_insert"
  ON public.zone_images
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "zone_images_authenticated_update" ON public.zone_images;
CREATE POLICY "zone_images_authenticated_update"
  ON public.zone_images
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "zone_images_authenticated_delete" ON public.zone_images;
CREATE POLICY "zone_images_authenticated_delete"
  ON public.zone_images
  FOR DELETE
  TO authenticated
  USING (true);

-- ============================================================
-- 5. zone_hotspots — add authenticated SELECT + write
-- ============================================================
DROP POLICY IF EXISTS "zone_hotspots_authenticated_read" ON public.zone_hotspots;
CREATE POLICY "zone_hotspots_authenticated_read"
  ON public.zone_hotspots
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "zone_hotspots_authenticated_insert" ON public.zone_hotspots;
CREATE POLICY "zone_hotspots_authenticated_insert"
  ON public.zone_hotspots
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "zone_hotspots_authenticated_update" ON public.zone_hotspots;
CREATE POLICY "zone_hotspots_authenticated_update"
  ON public.zone_hotspots
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "zone_hotspots_authenticated_delete" ON public.zone_hotspots;
CREATE POLICY "zone_hotspots_authenticated_delete"
  ON public.zone_hotspots
  FOR DELETE
  TO authenticated
  USING (true);

-- ============================================================
-- 6. wing_zone_polygons — add authenticated SELECT + write
-- ============================================================
DROP POLICY IF EXISTS "wing_zone_polygons_authenticated_read" ON public.wing_zone_polygons;
CREATE POLICY "wing_zone_polygons_authenticated_read"
  ON public.wing_zone_polygons
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "wing_zone_polygons_authenticated_insert" ON public.wing_zone_polygons;
CREATE POLICY "wing_zone_polygons_authenticated_insert"
  ON public.wing_zone_polygons
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "wing_zone_polygons_authenticated_update" ON public.wing_zone_polygons;
CREATE POLICY "wing_zone_polygons_authenticated_update"
  ON public.wing_zone_polygons
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "wing_zone_polygons_authenticated_delete" ON public.wing_zone_polygons;
CREATE POLICY "wing_zone_polygons_authenticated_delete"
  ON public.wing_zone_polygons
  FOR DELETE
  TO authenticated
  USING (true);

-- ============================================================
-- 7. zone_hotzones — add authenticated SELECT + write
-- ============================================================
DROP POLICY IF EXISTS "zone_hotzones_authenticated_read" ON public.zone_hotzones;
CREATE POLICY "zone_hotzones_authenticated_read"
  ON public.zone_hotzones
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "zone_hotzones_authenticated_insert" ON public.zone_hotzones;
CREATE POLICY "zone_hotzones_authenticated_insert"
  ON public.zone_hotzones
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "zone_hotzones_authenticated_update" ON public.zone_hotzones;
CREATE POLICY "zone_hotzones_authenticated_update"
  ON public.zone_hotzones
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "zone_hotzones_authenticated_delete" ON public.zone_hotzones;
CREATE POLICY "zone_hotzones_authenticated_delete"
  ON public.zone_hotzones
  FOR DELETE
  TO authenticated
  USING (true);

-- ============================================================
-- 8. level1_zone_polygons — add authenticated SELECT + write
-- ============================================================
DROP POLICY IF EXISTS "level1_zone_polygons_authenticated_read" ON public.level1_zone_polygons;
CREATE POLICY "level1_zone_polygons_authenticated_read"
  ON public.level1_zone_polygons
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "level1_zone_polygons_authenticated_insert" ON public.level1_zone_polygons;
CREATE POLICY "level1_zone_polygons_authenticated_insert"
  ON public.level1_zone_polygons
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "level1_zone_polygons_authenticated_update" ON public.level1_zone_polygons;
CREATE POLICY "level1_zone_polygons_authenticated_update"
  ON public.level1_zone_polygons
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "level1_zone_polygons_authenticated_delete" ON public.level1_zone_polygons;
CREATE POLICY "level1_zone_polygons_authenticated_delete"
  ON public.level1_zone_polygons
  FOR DELETE
  TO authenticated
  USING (true);

-- ============================================================
-- 9. reinforcement_plate_images — add authenticated SELECT + write
-- ============================================================
DROP POLICY IF EXISTS "reinforcement_plate_images_authenticated_read" ON public.reinforcement_plate_images;
CREATE POLICY "reinforcement_plate_images_authenticated_read"
  ON public.reinforcement_plate_images
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "reinforcement_plate_images_authenticated_insert" ON public.reinforcement_plate_images;
CREATE POLICY "reinforcement_plate_images_authenticated_insert"
  ON public.reinforcement_plate_images
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "reinforcement_plate_images_authenticated_update" ON public.reinforcement_plate_images;
CREATE POLICY "reinforcement_plate_images_authenticated_update"
  ON public.reinforcement_plate_images
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "reinforcement_plate_images_authenticated_delete" ON public.reinforcement_plate_images;
CREATE POLICY "reinforcement_plate_images_authenticated_delete"
  ON public.reinforcement_plate_images
  FOR DELETE
  TO authenticated
  USING (true);

-- ============================================================
-- 10. reinforcement_plate_hotspots — add authenticated SELECT + write
-- ============================================================
DROP POLICY IF EXISTS "reinforcement_plate_hotspots_authenticated_read" ON public.reinforcement_plate_hotspots;
CREATE POLICY "reinforcement_plate_hotspots_authenticated_read"
  ON public.reinforcement_plate_hotspots
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "reinforcement_plate_hotspots_authenticated_insert" ON public.reinforcement_plate_hotspots;
CREATE POLICY "reinforcement_plate_hotspots_authenticated_insert"
  ON public.reinforcement_plate_hotspots
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "reinforcement_plate_hotspots_authenticated_update" ON public.reinforcement_plate_hotspots;
CREATE POLICY "reinforcement_plate_hotspots_authenticated_update"
  ON public.reinforcement_plate_hotspots
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "reinforcement_plate_hotspots_authenticated_delete" ON public.reinforcement_plate_hotspots;
CREATE POLICY "reinforcement_plate_hotspots_authenticated_delete"
  ON public.reinforcement_plate_hotspots
  FOR DELETE
  TO authenticated
  USING (true);

-- ============================================================
-- 11. evaluation_cart — fix for authenticated users
-- The existing "users_manage_own_cart" policy requires user_id = auth.uid()
-- which blocks rows where user_id IS NULL (legacy rows) and also blocks
-- admins from reading all cart entries. We add:
--   a) A policy allowing reads/writes where user_id matches auth.uid()
--      (already exists as users_manage_own_cart, kept as-is)
--   b) A policy allowing admins to read all cart entries
--   c) A policy allowing authenticated users to insert with NULL user_id
--      (for backward compatibility with existing cart flow)
-- ============================================================

-- Allow admin to read all evaluation_cart entries
DROP POLICY IF EXISTS "admin_read_all_evaluation_cart" ON public.evaluation_cart;
CREATE POLICY "admin_read_all_evaluation_cart"
  ON public.evaluation_cart
  FOR SELECT
  TO authenticated
  USING (public.is_admin_user());

-- Allow authenticated users to insert cart entries (user_id may be set or null)
DROP POLICY IF EXISTS "authenticated_insert_evaluation_cart" ON public.evaluation_cart;
CREATE POLICY "authenticated_insert_evaluation_cart"
  ON public.evaluation_cart
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Allow authenticated users to update/delete their own cart entries
-- (covers both user_id = auth.uid() AND legacy null user_id rows)
DROP POLICY IF EXISTS "authenticated_manage_evaluation_cart" ON public.evaluation_cart;
CREATE POLICY "authenticated_manage_evaluation_cart"
  ON public.evaluation_cart
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid() OR user_id IS NULL)
  WITH CHECK (true);

-- ============================================================
-- 12. user_profiles — ensure authenticated users can always
--     read their own profile (belt-and-suspenders alongside
--     the existing users_read_own_profile policy)
-- ============================================================
DROP POLICY IF EXISTS "user_profiles_authenticated_self_read" ON public.user_profiles;
CREATE POLICY "user_profiles_authenticated_self_read"
  ON public.user_profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

-- Allow admins full access to all profiles (SECURITY DEFINER bypasses recursion)
DROP POLICY IF EXISTS "user_profiles_admin_all" ON public.user_profiles;
CREATE POLICY "user_profiles_admin_all"
  ON public.user_profiles
  FOR ALL
  TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());
