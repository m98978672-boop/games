-- Output-table parameter names can shadow the conflict target in PL/pgSQL.
-- Name the constraint explicitly so anonymous votes can be inserted or changed.
CREATE OR REPLACE FUNCTION public.miniforge_cast_game_vote(
  p_game_id text,
  p_voter_id uuid,
  p_vote smallint
)
RETURNS TABLE(game_id text, likes bigint, dislikes bigint, my_vote smallint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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
    WHERE miniforge_game_votes.game_id = p_game_id
      AND miniforge_game_votes.voter_id = p_voter_id;
  ELSE
    INSERT INTO public.miniforge_game_votes (game_id, voter_id, vote)
    VALUES (p_game_id, p_voter_id, p_vote)
    ON CONFLICT ON CONSTRAINT miniforge_game_votes_pkey
    DO UPDATE SET vote = EXCLUDED.vote, updated_at = now();
  END IF;

  RETURN QUERY
  SELECT p_game_id,
         count(*) FILTER (WHERE v.vote = 1),
         count(*) FILTER (WHERE v.vote = -1),
         coalesce(max(v.vote) FILTER (WHERE v.voter_id = p_voter_id), 0)::smallint
  FROM public.miniforge_game_votes AS v
  WHERE v.game_id = p_game_id;
END;
$$;
