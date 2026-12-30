# live-worker — the live game server for the new Court of Thieves

One small "room" per group on Cloudflare Durable Objects. It holds every
pawn's true position, runs the clock 20 times a second, and sends each phone
only what that player can see. Works on Cloudflare's free Workers plan
(roughly a few hours of play a day); the $5/month paid plan lifts that.

## Deploy (first time)

From this folder, on the same Cloudflare account as `voice-worker`:

    npm install
    npx wrangler deploy

It prints the address, which should be
`https://wgawpt-live.lumirakgames.workers.dev`. The app already points there
(`src/shared/config/live.ts`). No secrets are needed: sign-ins are checked
against Google's public keys, like the voice server.

## Test locally

    npm run dev                       # local server that also accepts test phones
    node test/run.mjs                 # 6 test phones (one on a bad line) + 6 bots
    cd .. && npx tsx tests/cot-live-net.ts   # the app's prediction against it

`ALLOW_GUESTS` must stay "0" in wrangler.toml; `npm run dev` turns it on for
local testing only.
