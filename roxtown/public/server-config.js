// Optional shared Node authority. If set, it takes precedence over the public Realtime room.
// Leave it empty to use the shared Supabase Realtime room for static frontends or same-origin Node transport.
// These values are public connection settings only; never put bot tokens or secret API keys here.
window.CC_GAME_SERVER_URL = '';
// Optional HTTPS base for the public /city lobby endpoint; inferred from the WSS host when blank.
window.CC_GAME_SERVER_HTTP_URL = '';

// Shared public room used by GitHub Pages and other static frontend mirrors. The publishable key is
// intentionally public; the room relays browser-hosted gameplay and must never be treated as anti-cheat.
window.CC_SUPABASE_REALTIME_URL = 'https://cuhfnzgytndyntpbnbda.supabase.co';
window.CC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_e_wAa_4GG_81zYOcpGE1-A_j6iNnoKn';
window.CC_SUPABASE_ROOM_TOPIC = 'roxtown-public-city-v1';
