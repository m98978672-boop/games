import { RealtimeClient } from '@supabase/realtime-js';

// The publishable key and endpoint are supplied by server-config.js. This bundle contains only
// Supabase's Realtime WebSocket client; credentials are never embedded into the generated asset.
window.CC_REALTIME_SDK = Object.freeze({ RealtimeClient });
