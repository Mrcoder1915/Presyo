# Presyo

Daily *palengke* prices for Filipino shoppers, by city and municipality.

Presyo shows what meat, seafood, vegetables, rice and pantry basics cost near you, combining the Department of Agriculture's published prices with reports from people at the market. It is in Tagalog and English, and built for budget Android phones and patchy data.

**Status: portfolio project.** It is not a live service. Without configuration it runs in demo mode on a snapshot of real DA prices. It has been tried on an Android emulator and phone through Expo Go, and against a Supabase project. The scheduled jobs, push notifications and installable builds are not set up. See [Known limitations](#known-limitations).

## Screenshots

| Official prices | Town without local data | Report a price (Tagalog) | Choose a town |
|:---:|:---:|:---:|:---:|
| <img src="docs/screenshots/prices.png" width="200" alt="Price list for Quezon City with official DA prices"> | <img src="docs/screenshots/reference.png" width="200" alt="Cabanatuan City with Metro Manila prices shown only as a reference"> | <img src="docs/screenshots/report.png" width="200" alt="Price report form confirming the reporter is at the market, with a photo attached"> | <img src="docs/screenshots/towns.png" width="200" alt="Region list in the town picker"> |

Taken on an Android emulator in demo mode; the report photo is the emulator's test camera.

## Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Backend setup](#backend-setup)
- [Testing](#testing)
- [Deployment](#deployment)
- [Security and privacy](#security-and-privacy)
- [Troubleshooting](#troubleshooting)
- [Known limitations](#known-limitations)
- [Contributing](#contributing)
- [Data sources and license](#data-sources-and-license)

## Features

- Finds your town by GPS, with manual selection as a fallback
- Price per unit, 7-day trend, last-updated time and source label
- Price reports with optional photo proof; a "verified" mark for reports made at the market
- Compare towns, price alerts, offline viewing and send-later reporting
- Moderation of unusual prices, and in-app account deletion

## How it works

```mermaid
flowchart LR
  DA[DA daily price PDF] --> Jobs[Scheduled jobs<br/>GitHub Actions]
  Jobs --> DB[(Supabase<br/>Postgres + PostGIS)]
  App[Mobile app] <--> DB
  People[Shoppers and vendors] --> App
  Jobs --> Push[Push alerts]
  Push --> App
```

**Which price is shown:** the selected market's, otherwise the town's, province's or region's, always labelled. DA prices currently cover Metro Manila only; elsewhere they appear only as a labelled reference.

**How reports are treated:**

| Rule | Behaviour |
|---|---|
| Verified | GPS within 200 m of the market, with accuracy of 100 m or better |
| Unusual price | More than 60% from the current price: held for a moderator |
| Daily limit | 50 reports per user |
| Offline | Queued on the phone and sent later (up to 48 hours) |
| Combining | Median of accepted reports |

More detail: [Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md) · [Wireframes](docs/WIREFRAMES.md)

## Tech stack

| Layer | Technology |
|---|---|
| App | Expo SDK 58, React Native, TypeScript, Expo Router |
| Backend | Supabase: Postgres, PostGIS, Auth (anonymous), Storage, row level security |
| Jobs | Node.js, pdfjs-dist, GitHub Actions |
| Tests | Node test runner, PGlite with PostGIS |

## Project structure

```
mobile/              Expo app
  src/app/           Screens (every file is a route)
  src/components/    Shared UI
  src/lib/           Data access, location, offline queue, translations
  assets/data/       Bundled towns, markets, items and demo prices
supabase/
  migrations/        Schema, access rules, storage rules
  seed/              1,642 towns, 1,787 markets, 42 items
jobs/                DA importer, alerts, photo cleanup, data builders
docs/                Design documents
```

## Quick start

**Requirements:** Node.js 24, and Expo Go (for SDK 58) on a phone or an Android emulator.

```sh
cd mobile
npm install
npx expo start
```

Scan the QR code with Expo Go, or press `w` for the browser. The phone must be on the same network as your computer.

With no configuration the app starts in **demo mode**: it uses a bundled snapshot of DA prices and keeps your reports on the device.

## Configuration

Copy `mobile/.env.example` to `mobile/.env.local`, then restart with `npx expo start --clear`.

| Variable | Used by | Secret? |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | App | No |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | App | No. It ships inside the app; row level security protects the data |
| `SUPABASE_URL` | Jobs | No |
| `SUPABASE_SERVICE_ROLE_KEY` | Jobs | **Yes. It bypasses every access rule** |

Never put the service role key in `mobile/`, in a file you commit, or in an issue or chat.

## Backend setup

1. **Create a Supabase project.** Choose Singapore, the closest region.
2. **Load the database** from the project root:

   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push --remote --include-seed
   ```

3. **Enable anonymous sign-ins** under Authentication → Sign In / Providers. Without this nobody can report a price.
4. **Import DA prices.** Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in your shell, then:

   ```sh
   cd jobs
   npm install
   node ingest-da.mjs --days 30   # add --dry-run to parse without saving
   ```

5. **Add a moderator.** Report a price from your phone, then run this in the SQL editor. It promotes the most recent reporter, so check that it is you.

   ```sql
   update users set role = 'moderator'
    where id = (select user_id from price_reports
                 where user_id is not null order by created_at desc limit 1);
   ```

## Testing

```sh
cd jobs   && npm test                                          # database rules, DA parser
cd mobile && npm test && npm run typecheck && npm run lint     # app logic and static checks
```

The database tests run the real migrations in an in-memory Postgres, with no default table access, matching a new Supabase project. CI runs all checks on every push and pull request (`.github/workflows/test.yml`).

## Deployment

### Daily jobs

1. Push the repository to GitHub (private is recommended).
2. Add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` under Settings → Secrets and variables → Actions.
3. Run **Daily jobs** once from the Actions tab and check the log.

It then runs at 10:00 and 17:00 Philippine time: import DA prices, send alerts, delete proof photos older than 30 days.

### Android builds

Requires a free Expo account.

```sh
cd mobile
npx eas-cli@latest init
npx eas-cli@latest env:create     # add both EXPO_PUBLIC_ values for preview and production
npx eas-cli@latest build -p android --profile preview      # installable APK
npx eas-cli@latest build -p android --profile production   # Play Store bundle
```

Push notifications also need Firebase credentials: see Expo's [push notification setup](https://docs.expo.dev/push-notifications/push-notifications-setup/).

### Release checklist

- [ ] All checks pass
- [ ] Test reports removed from the database
- [ ] Pilot town markets verified by hand
- [ ] App icon and splash screen replaced
- [ ] Privacy policy published at a public URL
- [ ] Permission to reuse DA data confirmed
- [ ] Tested on a physical Android phone, on mobile data

## Security and privacy

- Row level security is enabled on every table; people can read only their own profile, reports and alerts.
- Reports are written only through a server function that checks location, limits and price range.
- Proof photos are stored in a private bucket.
- GPS can be faked, so "verified" means the phone reported being near the market, not that the price was checked.

## Troubleshooting

| Problem | What to check |
|---|---|
| Yellow "Demo" banner | `mobile/.env.local` is missing or incomplete; restart with `--clear` |
| Cannot report a price | Anonymous sign-ins are off |
| `permission denied for table` | Migrations are not all applied: `npx supabase db push --remote` |
| Phone cannot connect | Same Wi-Fi; allow Node.js through the firewall on private networks |
| Expo Go says the version is incompatible | Install the Expo Go that matches SDK 58 from [expo.dev/go](https://expo.dev/go) |
| Port 8081 is in use | `npx expo start --port 8095` |

## Known limitations

- Only DA's Metro Manila report is imported. Regional reports need their own parsers.
- Some DA files in late November 2026 use a layout the importer rejects; nothing is saved from them.
- The market list comes from OpenStreetMap. Some entries are not wet markets, and many are missing.
- A new local price has no trend until there is a week of history.
- Accounts are anonymous; there is no Google sign-in and no crash reporting.
- Push notifications and installable builds have not been tested.

## Contributing

- Never edit a migration that has been applied; add a new one. Grant table access explicitly in it.
- Install app packages with `npx @expo/agent-cli install <package>` so versions match the Expo SDK (see [mobile/AGENTS.md](mobile/AGENTS.md)).
- Run the tests before opening a pull request.

## Data sources and license

- Markets © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL).
- Town codes and boundaries from the PSA PSGC, via [faeldon/philippines-json-maps](https://github.com/faeldon/philippines-json-maps) and [psgc.gitlab.io](https://psgc.gitlab.io/api/).
- Official prices from the Department of Agriculture. **Presyo is not an official DA product.**

The code is released under the [MIT License](LICENSE). This does not cover the market, boundary and price data above, which keep their own terms. `mobile/LICENSE` is the notice for the Expo starter template the app was created from.
