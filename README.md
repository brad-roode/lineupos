# LineupOS

A simple, mobile-first booking and front-desk tool for small surf schools, starting in Da Nang, Vietnam.

## What's here

| Folder | What it is | Netlify site |
| --- | --- | --- |
| `/` (root `index.html`) | Clickable prototype with sample data only; nothing is saved | sweet-tiramisu-7c5344 |
| `danang-surf-club/` | The LineupOS app for every pilot school: bookings, owner dashboards, school sign-up form | lineupos (https://lineupos.netlify.app) |

## danang-surf-club (the LineupOS app: every school on one site)

The folder keeps its old name so Netlify's settings don't need changing, but it now holds every pilot school.

- Guest booking page: `/<school>` (tracked links: `/<school>?src=instagram`)
- Guest "manage my booking" page: `/<school>/b/<id>?t=<token>`
- Owner dashboard: `/<school>/owner`
- Old addresses (`/`, `/owner`, `/b/...`) send people to Da Nang Surf Club
- School sign-up form for the BA: `/join` (Netlify Forms)
- API: `netlify/functions/api.mts`, data in Netlify Blobs (one store per school)

### Schools

Live addresses: `https://lineupos.netlify.app/<school>` (the Netlify project was renamed from danang-surf-club on 8 Dec 2026; the old address no longer works).

| School | Address | Details file | Owner passcode env var |
| --- | --- | --- | --- |
| Da Nang Surf Club (sample) | `/danang-surf-club` | `shared/school.mjs` | `OWNER_PASSCODE` |
| Surf School for Faff Lords (test) | `/faff-lords` | `shared/schools/faff-lords.mjs` | `OWNER_PASSCODE_FAFF_LORDS` |

### Adding a school

1. Copy `shared/schools/faff-lords.mjs` to `shared/schools/<id>.mjs` and fill it in from the sign-up form. Give it its own `id`, `store` and `passcodeEnv`.
2. List it in `shared/schools.mjs`.
3. Add its passcode env var in Netlify.
4. Add its look (optional): `brand` colours (main, highlight, text, background as HEX codes), plus `logo` and `cover` image paths. Put the image files in `public/schools/<id>/`. Leave any of these out and the school keeps the standard LineupOS look.
5. Set `ownerEmail`: guest emails show the school's name as the sender and replies go to this address. Each school handles its own guests.
6. Set `test: false` only when it is ready for real guests.

