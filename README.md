# LineupOS

A simple, mobile-first booking and front-desk tool for small surf schools, starting in Da Nang, Vietnam.

## What's here

| Folder | What it is | Netlify site |
| --- | --- | --- |
| `/` (root `index.html`) | Clickable prototype with sample data only; nothing is saved | sweet-tiramisu-7c5344 |
| `danang-surf-club/` | Working test site for "Da Nang Surf Club": real bookings saved, owner dashboard, school sign-up form | danang-surf-club |

## danang-surf-club

- Guest booking page: `/` (tracked links: `/?src=instagram`)
- Guest "manage my booking" page: `/b/<id>?t=<token>`
- Owner dashboard: `/owner` (passcode set in the Netlify env var `OWNER_PASSCODE`)
- School sign-up form for the BA: `/join` (Netlify Forms)
- API: `netlify/functions/api.mts`, data in Netlify Blobs
- School details (lessons, prices, times): `shared/school.mjs` (sample data for testing)

Netlify settings for this site: base directory `danang-surf-club`, no build command, publish directory `public`.
