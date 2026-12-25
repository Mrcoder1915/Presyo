# Presyo: MVP Roadmap

**Status (24 December 2026):** most of weeks 1–7 is written and tested on a computer (not yet built: Google sign-in and crash reporting). What remains is real-world work: a Supabase project, phone testing, market checks and the pilot (week 8). The plan below is kept as a checklist.

Assumes one developer, part to full time. **8 weeks to a pilot** in Nueva Ecija (Cabanatuan and San Leonardo), Android first.

| Week | Build | Done when |
|---|---|---|
| **1. Foundation** | Expo app, Supabase project, apply migration, load PSGC towns and coordinates, seed 30–40 commodities and pilot markets | A phone lists seeded commodities from Supabase |
| **2. Location and Home** | GPS permission flow, `nearby_markets`, town picker, category tabs, price rows, EN/TL toggle | Correct market auto-selected, and manual switching works with location denied |
| **3. DA ingestion** | PDF parser, alias mapping, validation, daily schedule, failure alert | 5 past reports import, and 20 random prices match the PDFs by hand |
| **4. Offline** | Price cache, last-updated banner, bundled town list, slow-network testing | App opens in airplane mode with the last prices |
| **5. Submit prices** | Anonymous auth, submit screen, geofence, photo upload, outbox | A report made offline arrives once when signal returns |
| **6. Trust and moderation** | Storage policies, held-report queue (Supabase dashboard is enough), Google sign-in link, privacy notice, account deletion | A bad report can be removed and a user banned |
| **7. Alerts and Compare** | Alert settings, daily push job, compare screen | A test price change sends exactly one notification |
| **8. Pilot** | Budget-phone testing, Sentry, Play Store testing track | Testers are using it at both markets |

## Start in Week 1, because they take calendar time

- **Email DA Region III and DA-AMAS** about local data and reuse permission.
- **Collect market coordinates** for the pilot by visiting or checking maps. I know of no ready national dataset.
- **Recruit testers.** New personal Google Play accounts need a closed test (12 testers for 14 days at the time of writing; check the current rule) before public release.
- **Recruit 5–10 regular reporters,** ideally vendors. Without them the town prices stay empty.

## Cut first if behind

Compare Towns, then photo proof, then price alerts. Keep offline caching and source labels.

## Pilot success measures (suggested)

- At least 70% of staple items have a local price from the last 7 days.
- At least 5 weekly active reporters per market.
- Fewer than 5% of reports held or rejected.

## After the MVP

More provinces, regional DA sources, reporter reputation, vendor accounts, iOS.
