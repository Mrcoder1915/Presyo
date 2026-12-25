# Presyo: Wireframes

All prices below are made up to show layout.

## Design rules

- White background, near-black text, one green accent. High contrast for bright daylight.
- Prices 22 sp bold; item names 16 sp; nothing under 12 sp.
- Touch targets at least 48 dp. One-handed use: main actions at the bottom.
- Trend uses **arrow, amount and colour**, never colour alone. For shoppers ↑ is red (bad) and ↓ is green (good).
- Saved prices appear immediately; a small spinner only on first load.

## Home

```
┌──────────────────────────────────────┐
│ 📍 Cabanatuan, Nueva Ecija ▾   EN|TL │  town picker, language
│ 🏪 Cabanatuan Public Market ▾        │  nearest market
│ ⓘ Offline · saved today 7:10 AM      │  only when offline
├──────────────────────────────────────┤
│ [Meat] Seafood  Veg  Rice  Pantry  → │  scrollable tabs
├──────────────────────────────────────┤
│ Pork Belly                    ₱380/kg│
│ Liempo                       ↑ ₱10   │
│ ✔ Community Verified · 4 reports     │
│ This market · Today 7:05 AM          │
├──────────────────────────────────────┤
│ Pork Shoulder                 ₱330/kg│
│ Kasim                        — stable│
│ 🏛 Official DA                        │
│ Central Luzon average · Dec 23       │  wider area is spelled out
├──────────────────────────────────────┤
│ Beef Brisket                      —  │
│ Punta y Pecho                        │
│ No price yet.   [ Be the first ]     │
├──────────────────────────────────────┤
│      [ ＋ I-report ang presyo ]      │  fixed button
├──────────────────────────────────────┤
│   Prices    Compare    Alerts    Me  │
└──────────────────────────────────────┘
```

- Tapping a row opens details: 7-day history, each source side by side, and "Set alert".
- A trend is hidden, not shown as stable, when there is no price from a week earlier.
- Badges: `✔ Community Verified` (reported near the market), `🏛 Official DA`, `○ Unverified`.
- If location is denied or fails, open the town picker (Region → Province → Town, with search). Never block the app.
- Ask for location after a one-line explanation, not on a blank first screen.

## Submit Price

```
┌──────────────────────────────────────┐
│ ←  Report a price / I-report         │
├──────────────────────────────────────┤
│ Market                               │
│ [ Cabanatuan Public Market        ▾] │
│ ✔ You're here (35 m). Verified.      │  or: "You're 2 km away. Sent as
├──────────────────────────────────────┤       unverified."
│ Item                                 │
│ [ 🔍 Liempo / Pork Belly          ▾] │  recent items first
│                                      │
│ Price per kg                         │
│ ┌──────────────────────────────────┐ │
│ │ ₱  380                           │ │  numeric keypad
│ └──────────────────────────────────┘ │
│ Last seen here: ₱370                 │
│                                      │
│ Proof (optional)                     │
│ [ 📷 Photo of price tag or receipt ] │
│ Cover names and card numbers.        │
├──────────────────────────────────────┤
│        [ SUBMIT / IPASA ]            │
└──────────────────────────────────────┘
```

After submitting:

| Case | Message |
|---|---|
| Accepted | "Salamat! Your price is now showing." with **Report another** (keeps the market) |
| Held | "This is far from recent prices. We'll check it before showing it." |
| Offline | "Saved. Will send when you have signal." Location and time are captured now; reports older than 48 hours are refused. |

## Compare Towns

Two columns, your market and another nearby one, with the difference per item. Compare only rows where both prices are local (market or town). Two towns showing the same regional average is not a comparison, so show "No local price" instead.
