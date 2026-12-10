-- MiniForge Worlds: isolated, short-lived player-position channel.
-- Only opt-in players write positions. Rows older than 30 seconds are not readable.
CREATE TABLE IF NOT EXISTS public.miniforge_world_presence (
  peer_id TEXT PRIMARY KEY CHECK (char_length(peer_id) BETWEEN 8 AND 80),
  world_id TEXT NOT NULL CHECK (char_length(world_id) BETWEEN 2 AND 80),
  display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 32),
  x REAL NOT NULL DEFAULT 0 CHECK (x BETWEEN -100 AND 100),
  z REAL NOT NULL DEFAULT 0 CHECK (z BETWEEN -100 AND 100),
  color TEXT NOT NULL DEFAULT '#7d65dc' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS miniforge_world_presence_world_updated_idx
  ON public.miniforge_world_presence(world_id, updated_at DESC);
ALTER TABLE public.miniforge_world_presence ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.miniforge_world_presence TO anon, authenticated;
DROP POLICY IF EXISTS miniforge_world_presence_read_live ON public.miniforge_world_presence;
CREATE POLICY miniforge_world_presence_read_live ON public.miniforge_world_presence
  FOR SELECT TO anon, authenticated
  USING (updated_at > now() - interval '30 seconds');
DROP POLICY IF EXISTS miniforge_world_presence_insert ON public.miniforge_world_presence;
CREATE POLICY miniforge_world_presence_insert ON public.miniforge_world_presence
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    char_length(peer_id) BETWEEN 8 AND 80 AND char_length(world_id) BETWEEN 2 AND 80
    AND char_length(display_name) BETWEEN 1 AND 32 AND x BETWEEN -100 AND 100
    AND z BETWEEN -100 AND 100 AND color ~ '^#[0-9a-fA-F]{6}$'
  );
DROP POLICY IF EXISTS miniforge_world_presence_update ON public.miniforge_world_presence;
CREATE POLICY miniforge_world_presence_update ON public.miniforge_world_presence
  FOR UPDATE TO anon, authenticated USING (true)
  WITH CHECK (
    char_length(peer_id) BETWEEN 8 AND 80 AND char_length(world_id) BETWEEN 2 AND 80
    AND char_length(display_name) BETWEEN 1 AND 32 AND x BETWEEN -100 AND 100
    AND z BETWEEN -100 AND 100 AND color ~ '^#[0-9a-fA-F]{6}$'
  );
