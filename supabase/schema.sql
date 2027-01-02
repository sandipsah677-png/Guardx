-- GUARDX Society Visitor Management System - Database Schema
-- Project: kkdpcyypwzoqikwscpom

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Private schema for password hashes (never exposed via PostgREST)
CREATE SCHEMA IF NOT EXISTS guardx_private;

-- 1. Societies
CREATE TABLE IF NOT EXISTS public.societies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  location text NOT NULL,
  total_flats integer NOT NULL DEFAULT 100 CHECK (total_flats >= 0),
  subscription_plan text NOT NULL DEFAULT 'Standard' CHECK (subscription_plan IN ('Basic', 'Standard', 'Premium', 'Enterprise')),
  subscription_status text NOT NULL DEFAULT 'Active' CHECK (subscription_status IN ('Active', 'Pending', 'Suspended')),
  monthly_fee numeric(10, 2) NOT NULL DEFAULT 2999.00,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Users (public directory without password hashes)
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid REFERENCES public.societies(id) ON DELETE SET NULL,
  role text NOT NULL CHECK (role IN ('super_admin', 'incharge', 'guard', 'resident')),
  full_name text NOT NULL,
  mobile text NOT NULL UNIQUE,
  email text,
  block_name text,
  flat_number text,
  avatar_url text,
  is_active boolean NOT NULL DEFAULT true,
  settings jsonb NOT NULL DEFAULT '{"push_notifications": true, "sound_alert": true, "dark_mode": false, "language": "English"}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS guardx_private.credentials (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Gates
CREATE TABLE IF NOT EXISTS public.gates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Visitors
CREATE TABLE IF NOT EXISTS public.visitors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  gate_id uuid REFERENCES public.gates(id) ON DELETE SET NULL,
  guard_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  resident_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  visitor_name text NOT NULL,
  mobile text NOT NULL,
  category text NOT NULL DEFAULT 'Guest',
  delivery_company text,
  block_name text NOT NULL,
  flat_number text NOT NULL,
  purpose text,
  photo_url text,
  qr_code text UNIQUE DEFAULT ('GX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Inside', 'Out', 'Rejected')),
  entry_time timestamptz NOT NULL DEFAULT now(),
  exit_time timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Blocked / Allowed Persons
CREATE TABLE IF NOT EXISTS public.blocked_persons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  mobile text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'Blocked' CHECK (status IN ('Blocked', 'Allowed')),
  blocked_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Complaints
CREATE TABLE IF NOT EXISTS public.complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  resident_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  flat_label text NOT NULL,
  category text NOT NULL DEFAULT 'Security Issue',
  description text NOT NULL,
  photo_url text,
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid REFERENCES public.societies(id) ON DELETE CASCADE,
  target_role text NOT NULL DEFAULT 'all' CHECK (target_role IN ('all', 'super_admin', 'incharge', 'guard', 'resident')),
  target_user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  type text NOT NULL DEFAULT 'info' CHECK (type IN ('visitor', 'delivery', 'exit', 'alert', 'complaint', 'info')),
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Payments & Billing
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  plan_name text NOT NULL,
  amount numeric(10, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'Paid' CHECK (status IN ('Paid', 'Pending', 'Overdue')),
  billing_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes on foreign keys and hot query paths
CREATE INDEX IF NOT EXISTS idx_users_society_role ON public.users(society_id, role);
CREATE INDEX IF NOT EXISTS idx_gates_society ON public.gates(society_id);
CREATE INDEX IF NOT EXISTS idx_visitors_society_status ON public.visitors(society_id, status);
CREATE INDEX IF NOT EXISTS idx_visitors_entry_time ON public.visitors(entry_time DESC);
CREATE INDEX IF NOT EXISTS idx_visitors_resident ON public.visitors(resident_id);
CREATE INDEX IF NOT EXISTS idx_blocked_society ON public.blocked_persons(society_id);
CREATE INDEX IF NOT EXISTS idx_complaints_society ON public.complaints(society_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_target ON public.notifications(society_id, target_role, is_read);
CREATE INDEX IF NOT EXISTS idx_payments_society ON public.payments(society_id);

-- Auth Helper Functions (password hashing stays inside guardx_private)
CREATE OR REPLACE FUNCTION public.guardx_login(
  p_identifier text,
  p_password text,
  p_role text
)
RETURNS TABLE (
  id uuid,
  society_id uuid,
  role text,
  full_name text,
  mobile text,
  email text,
  block_name text,
  flat_number text,
  avatar_url text,
  settings jsonb,
  society_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, guardx_private, extensions
AS $$
BEGIN
  RETURN QUERY
  SELECT
    u.id,
    u.society_id,
    u.role,
    u.full_name,
    u.mobile,
    u.email,
    u.block_name,
    u.flat_number,
    u.avatar_url,
    u.settings,
    s.name AS society_name
  FROM public.users u
  JOIN guardx_private.credentials c ON c.user_id = u.id
  LEFT JOIN public.societies s ON s.id = u.society_id
  WHERE u.is_active = true
    AND u.role = p_role
    AND (u.mobile = trim(p_identifier) OR lower(coalesce(u.email, '')) = lower(trim(p_identifier)))
    AND c.password_hash = crypt(p_password, c.password_hash)
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.guardx_create_user(
  p_society_id uuid,
  p_role text,
  p_full_name text,
  p_mobile text,
  p_email text DEFAULT NULL,
  p_block_name text DEFAULT NULL,
  p_flat_number text DEFAULT NULL,
  p_password text DEFAULT '123456'
)
RETURNS public.users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, guardx_private, extensions
AS $$
DECLARE
  v_user public.users;
BEGIN
  INSERT INTO public.users (society_id, role, full_name, mobile, email, block_name, flat_number)
  VALUES (p_society_id, p_role, trim(p_full_name), trim(p_mobile), NULLIF(trim(coalesce(p_email, '')), ''), p_block_name, p_flat_number)
  RETURNING * INTO v_user;

  INSERT INTO guardx_private.credentials (user_id, password_hash)
  VALUES (v_user.id, crypt(coalesce(NULLIF(p_password, ''), '123456'), gen_salt('bf')));

  RETURN v_user;
END;
$$;

CREATE OR REPLACE FUNCTION public.guardx_change_password(
  p_user_id uuid,
  p_old_password text,
  p_new_password text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, guardx_private, extensions
AS $$
DECLARE
  v_ok boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM guardx_private.credentials
    WHERE user_id = p_user_id AND password_hash = crypt(p_old_password, password_hash)
  ) INTO v_ok;

  IF NOT v_ok THEN
    RETURN false;
  END IF;

  UPDATE guardx_private.credentials
  SET password_hash = crypt(p_new_password, gen_salt('bf')), updated_at = now()
  WHERE user_id = p_user_id;

  RETURN true;
END;
$$;

-- Enable RLS on all public tables
ALTER TABLE public.societies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_persons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- Grant Data API access to anon & authenticated roles for the GuardX web portals
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guardx_login(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guardx_create_user(uuid, text, text, text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guardx_change_password(uuid, text, text) TO anon, authenticated;

-- Admin password reset (Super Admin resets any user's password)
CREATE OR REPLACE FUNCTION public.guardx_admin_reset_password(
  p_user_id uuid,
  p_new_password text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, guardx_private, extensions
AS $$
BEGIN
  IF p_user_id IS NULL OR length(trim(coalesce(p_new_password, ''))) < 4 THEN
    RETURN false;
  END IF;

  INSERT INTO guardx_private.credentials (user_id, password_hash, updated_at)
  VALUES (p_user_id, crypt(p_new_password, gen_salt('bf')), now())
  ON CONFLICT (user_id) DO UPDATE
    SET password_hash = crypt(p_new_password, gen_salt('bf')),
        updated_at = now();

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.guardx_admin_reset_password(uuid, text) TO anon, authenticated;

-- RLS policies for GuardX portal operations (drop if re-running)
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['societies', 'users', 'gates', 'visitors', 'blocked_persons', 'complaints', 'notifications', 'payments']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "guardx_%s_all" ON public.%I;', t, t);
    EXECUTE format('CREATE POLICY "guardx_%s_all" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);', t, t);
  END LOOP;
END $$;

-- Enable Supabase Realtime for live visitor alerts & gate updates
DO $$
BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.visitors; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.gates; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.blocked_persons; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.complaints; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;
