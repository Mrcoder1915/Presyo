# Presyo: Architecture and Tech Stack

## The constraint that shapes the design

DA data will **not** give you a price for every town.

- The national [Daily Price Index](https://www.da.gov.ph/price-monitoring/) is headed **National Capital Region**, "selected wet markets". I checked the 22 December 2026 PDF.
- Some regional DA offices publish their own reports, such as [Caraga's per-market sheets](https://caraga.da.gov.ph/wp-content/uploads/PriceMonitoring/FY2025/SanFrancisco/July/San-Francisco-Public-Market-July_23.pdf). Coverage and format vary.
- I found no Bantay Presyo report for Cabanatuan or San Leonardo, and no documented API. That is from web searches, not proof that none exists. Ask DA Region III.

So on launch day most towns have no local price. The app therefore:

1. Shows the **most local price available**: this market → this town → province → region. Many towns have no mapped market; they work at town level, and reports there are never marked verified.
2. **Always labels where the number came from** ("Central Luzon average", not just "₱380").
3. Shows "No price yet. Be the first." when there is nothing. Metro Manila prices are never passed off as provincial ones.
4. Treats community reports as the main product and DA as the reference line.

Grow town by town. "Every town in the Philippines" works as a directory from day one, but useful prices need contributors in each place.

## Stack

| Layer | Choice | Why |
|---|---|---|
| App | React Native with **Expo SDK 58**, TypeScript, Expo Router | One codebase, cloud builds, over-the-air JS fixes. [SDK 59](https://expo.dev/changelog/sdk-59-beta.md) is still beta. |
| Offline | AsyncStorage | Saved prices shown first, plus an outbox for unsent reports |
| Text | A small typed dictionary; commodity names from the database (`name_en`, `name_tl`) | New items need no app release |
| Location | `expo-location`, foreground only | No background tracking, no extra store review |
| Town lookup | PostGIS plus a bundled town list | No paid geocoding API, and the dropdown works offline |
| Backend | Supabase: Postgres, PostGIS, Auth, Storage, Edge Functions | One service; row-level security replaces a custom API server |
| Sign-in | Anonymous on first launch, optional Google link | Reading needs no account. SMS OTP costs money per message. |
| DA ingestion | Node/TypeScript script on a GitHub Actions daily schedule | PDF parsing is easier to run and debug outside Edge Functions |
| Push | Expo Push Notifications (FCM on Android) | No charge at this scale |
| Errors (not added yet) | Sentry free tier | Crashes from devices you do not own |

No maps SDK in the MVP. A "Directions" button opens the phone's map app.

## Data flow

```
DA PDFs ──(scheduled job: download, parse, validate)─┐
                                                  ├─> price_reports ─> daily_prices ─> get_prices()
App ── submit_price_report() (geofence, limits) ──┘                                          │
                                                                                  cache on the phone
```

## DA ingestion

1. Read the price-monitoring page and find PDFs not yet ingested. File names vary (`Daily-Price-Index-…`, `…-DPI-AFC.pdf`, `Revised-…`), so follow links and never build URLs from dates.
2. Extract the table **by cell position**. Plain text extraction of the 22 December report shifted prices away from their commodity names, so a line-by-line parser would assign wrong prices.
3. Map row labels to commodities through `commodity_aliases`. DA splits items by local/imported and fresh/frozen; start with **local** rows.
4. Reject the whole file if too few rows match or any price is outside the commodity's bounds. Alert yourself, and keep yesterday's data.
5. Upsert, then call `refresh_daily_prices(date)`. Re-running is safe.

[OrcaDS/tawad](https://github.com/OrcaDS/tawad) is a third-party, MIT-licensed pipeline that already parses DA's Metro Manila PDFs. It is worth reading before writing your parser.

**Reuse rights:** Philippine government works carry no copyright, but RA 8293 §176 requires agency approval to exploit them for profit. Write to DA before you add ads or a paid tier.

## Trust and abuse

| Risk | Control |
|---|---|
| Reporting from elsewhere | Server computes distance; GPS accuracy must be 100 m or better |
| Faked GPS | Not fully preventable. The median of several reports limits the effect. |
| Typos and price manipulation | Hard min/max per item; prices ±60% from the local reference are held |
| Spam | One report per person, item, market and day; 50 reports a day |
| Fresh anonymous accounts | Add device attestation or require Google sign-in to report if abused |

"Verified" means **the reporter was near the market**, not that the price was audited. Say so in the app. A vendor can report their own inflated price from inside the geofence, so show the report count beside the badge.

The outlier rule can also hold a real spike, for example after a typhoon. Review the held queue daily.

## Privacy (Data Privacy Act, RA 10173)

- Coordinates are sent to check the geofence, and only the distance is stored.
- Photos go to a private bucket, in a folder named after the user ID. Re-encode on the phone to strip EXIF and resize to about 1024 px.
- Receipts can show names or card digits. Ask users to crop, do not show photos publicly, and delete them after 30 days.
- Ship a privacy notice and in-app account deletion before release.

## Performance budget

- One `get_prices` call per screen, aiming for under 15 KB compressed.
- Show the cached list immediately, then refresh.
- No images in the price list; bundled icons only.
- Aim for an APK download under 30 MB and test on a 2–3 GB RAM Android phone.

## Cost

| Item | Development and pilot | Public launch |
|---|---|---|
| Supabase | $0 (500 MB database, 5 GB egress) | $25/month (Pro) |
| GitHub Actions, Expo builds, Sentry | $0 on free tiers | $0 until you exceed them |
| Google Play account | $25 one-time | — |
| Apple Developer (only if shipping iOS) | — | $99/year |

Free Supabase projects [pause after a week of inactivity](https://supabase.com/pricing) and lack Pro's automated backups, so move to Pro before real users depend on it. Photos are what will grow fastest. Launch Android first.

## Known limits

- Alerts compare with a price about a week old from the same source and area. A brand-new local price has nothing to compare with, so it does not trigger one.
- Offline town detection uses the nearest market or town centre and can be wrong near borders. With signal, town boundaries are used.
