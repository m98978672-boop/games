import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { positiveRating, sortGamesByCommunityRating } from '../game-ratings.js';

const games = [{ id: 'featured' }, { id: 'weak' }, { id: 'excellent' }, { id: 'unrated' }];
const ratings = new Map([
  ['weak', { likes: 1, dislikes: 9 }],
  ['excellent', { likes: 10, dislikes: 0 }],
  ['unrated', { likes: 0, dislikes: 0 }],
]);
assert.equal(positiveRating({ likes: 9, dislikes: 1 }), 90);
assert.equal(positiveRating({ likes: 0, dislikes: 0 }), null);
assert.deepEqual(sortGamesByCommunityRating(games, ratings).map(game => game.id), ['featured', 'excellent', 'unrated', 'weak'], 'only well-sampled low ratings sink to the bottom; established order of other games is stable');
assert.deepEqual(sortGamesByCommunityRating(games, new Map([['weak', { likes: 0, dislikes: 2 }]])).map(game => game.id), games.map(game => game.id), 'fewer than five ratings cannot bury a game');
assert.deepEqual(sortGamesByCommunityRating(games, new Map([
  ['weak', { likes: 0, dislikes: 8 }],
  ['excellent', { likes: 0, dislikes: 10 }],
])).slice(-2).map(game => game.id), ['weak', 'excellent'], 'the worst-rated game is last among low-rated games');

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/migrations/20261211105328_miniforge_game_ratings.sql', import.meta.url), 'utf8');
const ratingFix = await readFile(new URL('../supabase/migrations/20261211105829_miniforge_game_ratings.sql', import.meta.url), 'utf8');
for (const id of ['gameModal', 'gameModalAuthors', 'gameRatingPercent', 'gameRatingCount', 'gameLikes', 'gameDislikes']) assert.ok(html.includes(`id="${id}"`), `game detail menu includes ${id}`);
assert.equal((html.match(/data-vote=/g) || []).length, 2, 'game menu has like and dislike buttons');
assert.match(app, /function verifyLaunchPage/, 'broken or unreachable launch pages are excluded before cards are rendered');
assert.match(app, /state\.games = catalog\.filter\(\(_, index\) => availability\[index\]\)/);
assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
assert.match(migration, /miniforge_game_rating_summary/);
assert.match(migration, /miniforge_cast_game_vote/);
assert.match(migration, /PRIMARY KEY \(game_id, voter_id\)/, 'each browser voter can change or remove one vote per game');
assert.match(ratingFix, /ON CONFLICT ON CONSTRAINT miniforge_game_votes_pkey/, 'vote changes use a non-ambiguous upsert target');
console.log('MiniForge game menu, launch health gate and community rating/ranking passed.');
