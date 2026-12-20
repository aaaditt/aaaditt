# The Valley: build spec (shared contract for every agent)

The repo is the GitHub profile README for `aaaditt`, branch `valley`. A generator runs data/*.json → scripts → assets/*.svg → README.md.
v2 restyles everything to match the portfolio at aaditchandra.com: a voxel/pixel valley with a cream, rust and navy palette and a day/night cycle.
The portfolio's source is at `C:\Aadit\Personal\code-ide\antigravity\aadit-portfolio` (read-only; never modify it).

## Rules every agent follows
1. **Import tokens and helpers from `scripts/valley/theme.mjs`.** Don't hard-code colours that already exist there. If you need a new token, add it to theme.mjs in an additive way and say so in your report.
2. **Render every visual asset twice** with `themed(name, T => svg)`. That writes `assets/<name>-day.svg` and `assets/<name>-night.svg`.
3. **Respect GitHub's image sandbox.** Animation is CSS `@keyframes` inside the SVG's `<style>` (preferred) or SMIL. The SVG can't use JS, external fonts, external images or hover. Embed rasters as base64 only if they're small.
   - Always include `REDUCED` (the `svg()` helper adds it).
   - Animate only `transform` and `opacity`. Put `transform-box:fill-box; transform-origin:center` on transformed elements.
4. **Layout:** design every full-width asset on a **1000px-wide** canvas; the README shows it at `width="100%"`, about 830–1000px. Body text is ≥13px, labels ≥11px. Pixel display text uses `pixelPath` / `scripts/valley/font.mjs`.
5. **Size budget:** each SVG ≤ 400 KB (hero ≤ 600 KB); each WebP/GIF ≤ 3 MB. Keep node counts down by merging same-colour rects into one `<path>`.
6. **Builders are Node ESM (`.mjs`) with no dependencies.** Run them with `node scripts/<file>.mjs`. Anything that hits the network needs a `--mock` flag that works offline.
7. **Facts:** use only facts from Atlas (`C:\Aadit\Atlas\vault\**`, `C:\Aadit\Atlas\out\profile-card.md`) or the portfolio's `src/content/*.ts`. Never invent a metric, award or placing. When a number appears in both, use the portfolio's wording.
8. **Don't edit README.md, scripts/build-readme.mjs or another agent's files.** The lead assembles the README. Report back the asset names you produced, the README snippet you recommend for your section, and any open issues.
9. **Don't push, commit, deploy or touch GitHub settings.** The lead does all of that.

## Ownership
| Owner | Files |
|---|---|
| lead | `README.md`, `scripts/build-readme.mjs`, `.github/workflows/refresh.yml`, `docs/` |
| creative | `data/site.json`, `data/projects.json`, `data/now.json`, `data/story.json` (new) |
| world | (font.mjs is done, owned by the lead; it may be extended) `scripts/valley/world.mjs` (port of the portfolio terrain), `scripts/build-valley.mjs` (hero), `scripts/build-signposts.mjs`, `scripts/build-stl.mjs`, `data/island.json` |
| cards | `scripts/build-casefiles.mjs`, `scripts/build-studio.mjs`, `scripts/build-tent.mjs` |
| workshop | `scripts/build-city.mjs`, `scripts/build-seasons.mjs`, `scripts/build-stats.mjs`, `scripts/build-pulse.mjs`, `.github/workflows/snake.yml` |
| arcade | `scripts/build-plot.mjs`, `scripts/valley-move.mjs`, `data/plot.json`, `.github/workflows/valley.yml`, `live/**` |
| media | `media/**` (gitignored: MP4s for upload), `assets/loops/*.webp`, `assets/posters/*.jpg`, `media/manifest.json` |

## Asset names (the README will reference these exactly)
- `valley-hero` (1000×560): the island rises, AADIT in pixel letters, a character with a speech bubble.
- `sign-<id>` (~190×120 each), ids: `code`, `studio`, `arcade`, `workshop`, `machine`. Linked pixel signposts.
- `case-<slug>` (1000×~300): case-file header with odometer metric tiles. Slugs: `groundtruth`, `ghost-fleet`, `baseera`, `ship-chartering`, `meccha-campus`, `demotape`.
- `assets/loops/<slug>.webp`: a 6–8s seamless loop, 960px wide, ≤3 MB.
- `studio` (1000×~420): the Design Studio strip.
- `tent` (1000×~360): credentials and leadership trail.
- `city` (1000×~460): contributions as an isometric voxel city (live data).
- `seasons` (1000×~260): the year as 12 tiles.
- `stats`, `pulse`: reskinned telemetry, themed (these replace the old untheme'd stats.svg and pulse.svg).
- `plot` (1000×~420): the community-built island plot. `block-<type>` (~150×150): block buttons for grass, water, stone, wood, lantern, flower.
- `divider`: a pixel divider, themed.
- `island.stl`: an ASCII or binary STL, ≤1 MB.
- The live endpoint serves `https://<deployment>/api/sky?theme=day|night`.

## README skeleton (the lead assembles it; it's here for context)
hero → chips → signposts → live sky card → `01 CODE LAB` (6 case files: header SVG, WebP loop, details containing the video and story) → `02 DESIGN STUDIO` → `03 THE ARCADE` (grow the valley + STL) → `04 THE WORKSHOP` (city, stats, pulse, seasons, snake) → `05 TROPHY TENT` → `06 THE MACHINE` (details + mermaid) → footer.
