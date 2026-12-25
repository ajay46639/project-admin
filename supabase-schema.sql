CREATE TABLE IF NOT EXISTS public.app_security_config (
  app_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  is_locked BOOLEAN NOT NULL DEFAULT true,
  access_pin TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS so nobody can read PINs directly from the browser
ALTER TABLE public.app_security_config ENABLE ROW LEVEL SECURITY;

-- Pre-populate your current apps (change the PINs immediately in the dashboard!)
INSERT INTO public.app_security_config (app_id, display_name, is_locked, access_pin)
VALUES
  ('photovault', 'PhotoVault', true, '1111'),
  ('quickdrop-bucket', 'QuickDrop Bucket', true, '2222'),
  ('unlocked-by-ap', 'Unlocked by AP', true, '3333')
ON CONFLICT (app_id) DO NOTHING;
