# Singapore cyber incident tracker

A static site listing cyber attacks and data breaches affecting organisations in Singapore, made public since 1 July 2026.

- `public/` is the whole site. `public/data/incidents.json` is the data and the only file to edit for updates.
- `scripts/validate.mjs` checks the data.

## Run it

    python -m http.server 8080 --bind 127.0.0.1 -d public
    node scripts/validate.mjs

Then open http://localhost:8080. Opening `index.html` directly will not work, because browsers block it from loading the data file.

## Rules for the data

- `category` is `breach`, `incident` (attack confirmed, data impact unknown or none), `accidental`, `claim` (hacker claim only) or `enforcement` (court case).
- Only `breach` and `incident` records without `needs_review` count in the headline numbers.
- `disclosed` is when it was first made public. Leave unknown dates and numbers as `null`; never guess.
- Never change an existing `id`. New records take the next number.
- A source's `checked` date means the page was fetched and names the organisation. `null` means the site blocks automated checks.

## Known gaps

- Kim Heng (October) and Lenskart are left out: no usable source was found.
- Standard Chartered's login problems on 28 December are left out: no cyber cause has been confirmed.
