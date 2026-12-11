CREATE TABLE IF NOT EXISTS public.miniforge_game_votes (
  game_id text NOT NULL CHECK (game_id ~ '^[a-z0-9][a-z0-9-]{1,47}$'),
  voter_id uuid NOT NULL,
  vote smallint NOT NULL CHECK (vote IN (-1, 1)),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (game_id, voter_id)
);
ALTER TABLE public.miniforge_game_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.miniforge_game_votes FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.miniforge_game_rating_summary(p_voter_id uuid)
RETURNS TABLE(game_id text, likes bigint, dislikes bigint, my_vote smallint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT v.game_id,
         count(*) FILTER (WHERE v.vote = 1) AS likes,
         count(*) FILTER (WHERE v.vote = -1) AS dislikes,
         coalesce(max(v.vote) FILTER (WHERE v.voter_id = p_voter_id), 0)::smallint AS my_vote
  FROM public.miniforge_game_votes AS v
  GROUP BY v.game_id;
$$;
CREATE OR REPLACE FUNCTION public.miniforge_cast_game_vote(p_game_id text, p_voter_id uuid, p_vote smallint)
RETURNS TABLE(game_id text, likes bigint, dislikes bigint, my_vote smallint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_game_id IS NULL OR p_game_id !~ '^[a-z0-9][a-z0-9-]{1,47}$' OR p_voter_id IS NULL THEN
    RAISE EXCEPTION 'Invalid game vote identity';
  END IF;
  IF p_vote NOT IN (-1, 0, 1) THEN
    RAISE EXCEPTION 'Vote must be -1, 0, or 1';
  END IF;
  IF p_vote = 0 THEN
    DELETE FROM public.miniforge_game_votes
    WHERE miniforge_game_votes.game_id = p_game_id AND miniforge_game_votes.voter_id = p_voter_id;
  ELSE
    INSERT INTO public.miniforge_game_votes (game_id, voter_id, vote)
    VALUES (p_game_id, p_voter_id, p_vote)
    ON CONFLICT (game_id, voter_id) DO UPDATE SET vote = EXCLUDED.vote, updated_at = now();
  END IF;
  RETURN QUERY
  SELECT p_game_id, count(*) FILTER (WHERE v.vote = 1), count(*) FILTER (WHERE v.vote = -1),
         coalesce(max(v.vote) FILTER (WHERE v.voter_id = p_voter_id), 0)::smallint
  FROM public.miniforge_game_votes AS v WHERE v.game_id = p_game_id;
END;
$$;
REVOKE ALL ON FUNCTION public.miniforge_game_rating_summary(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.miniforge_cast_game_vote(text, uuid, smallint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.miniforge_game_rating_summary(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.miniforge_cast_game_vote(text, uuid, smallint) TO anon, authenticated;
