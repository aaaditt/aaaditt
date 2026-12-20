# valley-live: the live sky strip

One serverless function that draws a 1000×180 SVG: the valley's skyline under the real sky over Dubai at this moment. The sun and moon sit at their real azimuth and altitude, the moon shows its real phase, and stars come out after dusk. The strip also shows Dubai local time, the `building` line from `data/now.json`, and the latest public push.

```
GET /api/sky?theme=day|night     # panel colours for GitHub light / dark; default follows the real sun
          &at=2026-12-20T13:05Z  # optional: render a different moment (testing)
          &mock=1                # optional: skip the network (testing)
```

- It always answers `200 image/svg+xml` with `Cache-Control: no-cache, no-store, max-age=0, must-revalidate`.
- Each network call has a 3s timeout and a fallback. Results are reused for 2 minutes in a warm instance. If rendering throws, the response is a plain fallback sky.
- Query values are never echoed into the SVG.
- No framework and no dependencies. Node 18+ ESM; the sun and moon maths are in `lib/astro.js`.

## Deploy (Vercel, zero-config)

1. In Vercel, choose New Project, import `aaaditt/aaaditt` and set **Root Directory** to `live`. Leave the framework preset at "Other" and leave the build command empty.
2. Optional: add a `GITHUB_TOKEN` environment variable. Use a fine-grained token with no scopes, which works for public events. Unauthenticated calls to the GitHub API are capped at 60 an hour per IP, and Vercel IPs are shared. Without a token the push line falls back to "quiet for now" when the API is rate-limited.
3. Deploy, then open `https://<deployment>/api/sky?theme=night`.
4. Set the repo variable `LIVE_URL=https://<deployment>` (Settings → Secrets and variables → Actions → Variables) so `build-readme.mjs` adds the section.

README usage:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://<deployment>/api/sky?theme=night">
  <img alt="Live sky over Dubai" src="https://<deployment>/api/sky?theme=day" width="100%">
</picture>
```

## Local

```
node dev.mjs                 # http://localhost:3939/api/sky?theme=night&at=2026-12-20T14:00:00Z
node dev.mjs --snap ./snaps  # one SVG per phase of a day (dawn … night), offline
```

`lib/pixel.js` is a copy of `scripts/valley/font.mjs`, because the Vercel project can't import files from outside `live/`.
