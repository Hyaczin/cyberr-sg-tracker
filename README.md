# SG Breach Map

Cyber attacks and data breaches in Singapore, mapped and sourced. Independent project, not affiliated with CSA or any government agency.

A static site mapping and listing cyber attacks and data breaches affecting organisations in Singapore, made public since 1 July 2026.

- `public/` is the whole site: `index.html` is the map and timeline, `check.html` is the "Was I affected?" checker, `paths.html` shows how attackers got in, `lessons.html` is for businesses, `records.html` is the charts and searchable list. `public/data/incidents.json` is the data and the only file to edit for updates.
- `scripts/validate.mjs` checks the data.

## Run it

    python -m http.server 8080 --bind 127.0.0.1 -d public
    node scripts/validate.mjs
    node scripts/build.mjs

`build.mjs` creates a page for each incident in `public/incident/`. Vercel runs it on every publish.

Then open http://localhost:8080. Opening `index.html` directly will not work, because browsers block it from loading the data file.

## Rules for the data

- `category` is `breach`, `incident` (attack confirmed, data impact unknown or none), `accidental`, `claim` (hacker claim only) or `enforcement` (court case).
- Only `breach` and `incident` records without `needs_review` count in the headline numbers.
- `disclosed` is when it was first made public. Leave unknown dates and numbers as `null`; never guess.
- `location` is the organisation's published office address, not where an attack happened. Use `null` if no address is confirmed, and never map a private home.
- Never change an existing `id`. New records take the next number.
- A source's `checked` date means the page was fetched and names the organisation. `null` means the site blocks automated checks.

## Updates

A scheduled Claude task updates the data every day at 9am Singapore time, following [docs/updating.md](docs/updating.md). Nobody reviews an update before it is published. On days with nothing new to confirm, nothing changes. Updates can also be made by hand. Updates pushed to a `claude/` branch must pass `scripts/guard.mjs` and `scripts/validate.mjs` before they are published. Every change is logged in [CHANGELOG.md](CHANGELOG.md).

## Credits

Inspired by [God's Eye View](https://github.com/bilawalsidhu/gods-eye-view); no code from it is used. Map library: MapLibre GL JS (BSD-3-Clause, in `public/vendor/`). Map data: OpenFreeMap, OpenMapTiles and OpenStreetMap contributors. No API keys are needed.

## Known gaps

- Kim Heng (October) and Lenskart are left out: no usable source was found.
- Standard Chartered's login problems on 28 December are left out: no cyber cause has been confirmed.
