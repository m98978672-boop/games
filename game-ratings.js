import { SUPABASE_PUBLIC_CONFIG } from './ratmes/src/engine/cloud-hub.mjs';

const voterStorageKey = 'miniforge:game-voter-id:v1';
const api = `${SUPABASE_PUBLIC_CONFIG.restUrl}/rpc`;
const headers = {
  apikey: SUPABASE_PUBLIC_CONFIG.publishableKey,
  Authorization: `Bearer ${SUPABASE_PUBLIC_CONFIG.publishableKey}`,
  'Content-Type': 'application/json',
};

function getVoterId() {
  try {
    let id = localStorage.getItem(voterStorageKey);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(voterStorageKey, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

async function call(name, body) {
  const response = await fetch(`${api}/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Ratings API ${response.status}`);
  return response.json();
}

function normalizeRow(row) {
  return {
    gameId: String(row.game_id || ''),
    likes: Math.max(0, Number(row.likes) || 0),
    dislikes: Math.max(0, Number(row.dislikes) || 0),
    myVote: [-1, 0, 1].includes(Number(row.my_vote)) ? Number(row.my_vote) : 0,
  };
}

export async function loadGameRatings() {
  const voterId = getVoterId();
  const rows = await call('miniforge_game_rating_summary', { p_voter_id: voterId });
  return Array.isArray(rows) ? rows.map(normalizeRow).filter(row => row.gameId) : [];
}

export async function voteForGame(gameId, vote) {
  if (!/^[a-z0-9][a-z0-9-]{1,47}$/.test(gameId) || ![-1, 0, 1].includes(vote)) {
    throw new TypeError('Invalid game vote');
  }
  const rows = await call('miniforge_cast_game_vote', {
    p_game_id: gameId,
    p_voter_id: getVoterId(),
    p_vote: vote,
  });
  const row = Array.isArray(rows) ? rows[0] : rows;
  return normalizeRow(row || { game_id: gameId });
}

export function positiveRating(stats) {
  const total = Math.max(0, Number(stats?.likes) || 0) + Math.max(0, Number(stats?.dislikes) || 0);
  return total ? Math.round((Number(stats.likes) / total) * 100) : null;
}

export function sortGamesByCommunityRating(games, ratings, minimumVotes = 5, lowRatingCutoff = 30) {
  return [...games].sort((a, b) => {
    const aStats = ratings.get(a.id) || { likes: 0, dislikes: 0 };
    const bStats = ratings.get(b.id) || { likes: 0, dislikes: 0 };
    const aVotes = aStats.likes + aStats.dislikes;
    const bVotes = bStats.likes + bStats.dislikes;
    const aRating = positiveRating(aStats);
    const bRating = positiveRating(bStats);
    const aLow = aVotes >= minimumVotes && aRating < lowRatingCutoff;
    const bLow = bVotes >= minimumVotes && bRating < lowRatingCutoff;
    if (aLow !== bLow) return aLow ? 1 : -1;
    if (aLow && bLow) return bRating - aRating; // the lowest-rated game goes last
    return 0;
  });
}
