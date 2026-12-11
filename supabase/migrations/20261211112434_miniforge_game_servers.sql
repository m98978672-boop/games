-- MiniForge realtime game rooms and server browser.
-- The tables are private; clients use bounded SECURITY DEFINER RPCs and
-- Supabase Realtime public Broadcast for low-latency player positions.
CREATE TABLE IF NOT EXISTS public.miniforge_game_servers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id text NOT NULL CHECK (game_id ~ '^[a-z0-9][a-z0-9-]{1,47}$'),
  server_name text NOT NULL CHECK (char_length(server_name) BETWEEN 1 AND 48),
  owner_id uuid NOT NULL,
  owner_name text NOT NULL CHECK (char_length(owner_name) BETWEEN 1 AND 24),
  max_players smallint NOT NULL DEFAULT 8 CHECK (max_players BETWEEN 2 AND 16),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS miniforge_game_servers_live_idx
  ON public.miniforge_game_servers(game_id, last_seen DESC);

CREATE TABLE IF NOT EXISTS public.miniforge_game_server_players (
  server_id uuid NOT NULL REFERENCES public.miniforge_game_servers(id) ON DELETE CASCADE,
  player_id uuid NOT NULL,
  player_name text NOT NULL CHECK (char_length(player_name) BETWEEN 1 AND 24),
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (server_id, player_id)
);
CREATE INDEX IF NOT EXISTS miniforge_game_server_players_live_idx
  ON public.miniforge_game_server_players(server_id, last_seen DESC);

ALTER TABLE public.miniforge_game_servers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.miniforge_game_server_players ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.miniforge_game_servers FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.miniforge_game_server_players FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.miniforge_list_game_servers(p_game_id text)
RETURNS TABLE(server_id uuid, game_id text, server_name text, owner_name text, player_count bigint, max_players smallint, last_seen timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_game_id IS NULL OR p_game_id !~ '^[a-z0-9][a-z0-9-]{1,47}$' THEN
    RAISE EXCEPTION 'Invalid game id';
  END IF;
  DELETE FROM public.miniforge_game_servers AS s
  WHERE s.last_seen < now() - interval '90 seconds';
  DELETE FROM public.miniforge_game_server_players AS p
  WHERE p.last_seen < now() - interval '35 seconds';
  RETURN QUERY
  SELECT s.id, s.game_id, s.server_name, s.owner_name,
         count(p.player_id), s.max_players, s.last_seen
  FROM public.miniforge_game_servers AS s
  LEFT JOIN public.miniforge_game_server_players AS p
    ON p.server_id = s.id AND p.last_seen > now() - interval '35 seconds'
  WHERE s.game_id = p_game_id AND s.last_seen > now() - interval '90 seconds'
  GROUP BY s.id
  ORDER BY s.last_seen DESC
  LIMIT 50;
END;
$$;

CREATE OR REPLACE FUNCTION public.miniforge_create_game_server(
  p_game_id text, p_server_name text, p_owner_id uuid, p_owner_name text, p_max_players smallint DEFAULT 8
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_server public.miniforge_game_servers%ROWTYPE;
BEGIN
  IF p_game_id IS NULL OR p_game_id !~ '^[a-z0-9][a-z0-9-]{1,47}$'
     OR p_owner_id IS NULL
     OR p_server_name IS NULL OR char_length(btrim(p_server_name)) NOT BETWEEN 1 AND 48
     OR p_owner_name IS NULL OR char_length(btrim(p_owner_name)) NOT BETWEEN 1 AND 24
     OR p_max_players IS NULL OR p_max_players NOT BETWEEN 2 AND 16 THEN
    RAISE EXCEPTION 'Invalid game server settings';
  END IF;
  DELETE FROM public.miniforge_game_servers AS s
  WHERE s.last_seen < now() - interval '90 seconds';
  DELETE FROM public.miniforge_game_servers AS s
  WHERE s.owner_id = p_owner_id AND s.game_id = p_game_id AND s.last_seen < now() - interval '35 seconds';
  IF (SELECT count(*) FROM public.miniforge_game_servers AS s
      WHERE s.owner_id = p_owner_id AND s.last_seen > now() - interval '35 seconds') >= 3 THEN
    RAISE EXCEPTION 'Server creation limit reached';
  END IF;
  INSERT INTO public.miniforge_game_servers(game_id, server_name, owner_id, owner_name, max_players)
  VALUES (p_game_id, btrim(p_server_name), p_owner_id, btrim(p_owner_name), p_max_players)
  RETURNING * INTO v_server;
  INSERT INTO public.miniforge_game_server_players(server_id, player_id, player_name)
  VALUES (v_server.id, p_owner_id, btrim(p_owner_name));
  RETURN jsonb_build_object('server_id', v_server.id, 'game_id', v_server.game_id,
    'server_name', v_server.server_name, 'owner_name', v_server.owner_name,
    'player_count', 1, 'max_players', v_server.max_players);
END;
$$;

CREATE OR REPLACE FUNCTION public.miniforge_join_game_server(
  p_server_id uuid, p_player_id uuid, p_player_name text
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_server public.miniforge_game_servers%ROWTYPE; v_count bigint;
BEGIN
  IF p_server_id IS NULL OR p_player_id IS NULL OR p_player_name IS NULL
     OR char_length(btrim(p_player_name)) NOT BETWEEN 1 AND 24 THEN
    RAISE EXCEPTION 'Invalid player or server';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('miniforge-server:' || p_server_id::text));
  DELETE FROM public.miniforge_game_server_players AS p
  WHERE p.server_id = p_server_id AND p.last_seen < now() - interval '35 seconds';
  SELECT s.* INTO v_server FROM public.miniforge_game_servers AS s
  WHERE s.id = p_server_id AND s.last_seen > now() - interval '90 seconds' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Server is offline'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.miniforge_game_server_players AS p
                 WHERE p.server_id = p_server_id AND p.player_id = p_player_id)
     AND (SELECT count(*) FROM public.miniforge_game_server_players AS p
          WHERE p.server_id = p_server_id AND p.last_seen > now() - interval '35 seconds') >= v_server.max_players THEN
    RAISE EXCEPTION 'Server is full';
  END IF;
  INSERT INTO public.miniforge_game_server_players(server_id, player_id, player_name)
  VALUES (p_server_id, p_player_id, btrim(p_player_name))
  ON CONFLICT (server_id, player_id) DO UPDATE
    SET player_name = EXCLUDED.player_name, last_seen = now();
  UPDATE public.miniforge_game_servers AS s SET last_seen = now() WHERE s.id = p_server_id;
  SELECT count(*) INTO v_count FROM public.miniforge_game_server_players AS p
  WHERE p.server_id = p_server_id AND p.last_seen > now() - interval '35 seconds';
  RETURN jsonb_build_object('server_id', v_server.id, 'game_id', v_server.game_id,
    'server_name', v_server.server_name, 'owner_name', v_server.owner_name,
    'player_count', v_count, 'max_players', v_server.max_players);
END;
$$;

CREATE OR REPLACE FUNCTION public.miniforge_heartbeat_game_server(p_server_id uuid, p_player_id uuid)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_count bigint;
BEGIN
  IF p_server_id IS NULL OR p_player_id IS NULL THEN RAISE EXCEPTION 'Invalid heartbeat'; END IF;
  UPDATE public.miniforge_game_server_players AS p SET last_seen = now()
  WHERE p.server_id = p_server_id AND p.player_id = p_player_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Player is not in this server'; END IF;
  UPDATE public.miniforge_game_servers AS s SET last_seen = now() WHERE s.id = p_server_id;
  SELECT count(*) INTO v_count FROM public.miniforge_game_server_players AS p
  WHERE p.server_id = p_server_id AND p.last_seen > now() - interval '35 seconds';
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.miniforge_leave_game_server(p_server_id uuid, p_player_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_owner uuid;
BEGIN
  IF p_server_id IS NULL OR p_player_id IS NULL THEN RETURN false; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('miniforge-server:' || p_server_id::text));
  SELECT s.owner_id INTO v_owner FROM public.miniforge_game_servers AS s WHERE s.id = p_server_id;
  IF NOT FOUND THEN RETURN true; END IF;
  IF v_owner = p_player_id THEN
    DELETE FROM public.miniforge_game_servers AS s WHERE s.id = p_server_id;
  ELSE
    DELETE FROM public.miniforge_game_server_players AS p
    WHERE p.server_id = p_server_id AND p.player_id = p_player_id;
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.miniforge_list_game_servers(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.miniforge_create_game_server(text, text, uuid, text, smallint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.miniforge_join_game_server(uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.miniforge_heartbeat_game_server(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.miniforge_leave_game_server(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.miniforge_list_game_servers(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.miniforge_create_game_server(text, text, uuid, text, smallint) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.miniforge_join_game_server(uuid, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.miniforge_heartbeat_game_server(uuid, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.miniforge_leave_game_server(uuid, uuid) TO anon, authenticated;
