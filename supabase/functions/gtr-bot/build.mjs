import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
const core = await readFile(resolve(dir, 'core.mjs'), 'utf8');
const entry = `

// Supabase Edge Function runtime configuration.
const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? 'https://cuhfnzgytndyntpbnbda.supabase.co';
const gameUrl = Deno.env.get('ROXTOWN_GAME_URL') ?? DEFAULT_GAME_URL;
const botToken = Deno.env.get('GTR_BOT_TOKEN') ?? '';
const webhookSecret = Deno.env.get('ROXTOWN_WEBHOOK_SECRET') ?? '';

Deno.serve(createHandler({ botToken, webhookSecret, gameUrl, supabaseUrl }));
`;
await writeFile(resolve(dir, 'index.ts'), `${core.trimEnd()}${entry}`, 'utf8');
console.log('Built supabase/functions/gtr-bot/index.ts from core.mjs.');
