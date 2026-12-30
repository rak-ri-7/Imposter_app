// src/shared/config/live.ts
// Where the live game server (live-worker/) runs. It's deployed with
// `npx wrangler deploy` from the live-worker folder; the address is your
// Cloudflare workers.dev subdomain, the same one the voice server uses.
export const LIVE_URL = "wss://wgawpt-live.lumirakgames.workers.dev";
