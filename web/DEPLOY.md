# Cloudflare Pages

1. Create a Pages project named `citadel-web` and a KV namespace for relay messages.
2. Bind that namespace in Pages **Settings > Functions > KV namespace bindings** as `RELAY_ROOMS`.
3. Keep the binding name exact; messages expire after one hour and contain ciphertext only.
4. From `web/`, build the static Next.js export with `npm run build` (output: `out/`).
5. Authenticate once with `npx wrangler login`.
6. Deploy the site and `functions/` handlers with `npx wrangler pages deploy out --project-name citadel-web`.
