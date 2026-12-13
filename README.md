# PUNNA: RISE OF EMPIRES — Version 0.6

Version 0.6 builds on the exact v0.5 archive after replacing `src/App.tsx` with the standalone `App.tsx` supplied by the project owner.

## Included in v0.6

- Retains Google and Facebook Firebase popup sign-in and PUNNA ID account flows from v0.5.
- Player profile with server-persisted display name and selectable emblem avatar, Player ID, join date and account type.
- Empire Dashboard with current economy, population, territory and building overview.
- Shared world directory and map markers loaded from PostgreSQL-backed empire records (refreshes on login and game actions; not real-time push synchronization).
- Empire creation with name, emblem and government; one empire per player.
- Persistent food, wood, stone and gold balances.
- Server-side timed resource production, capped at 24 hours between harvests.
- Four buildable economic structures: farm, lumbermill, quarry and market. Costs and production bonuses are validated on the server.
- Territory expansion with server-side resource costs and population increase.
- Three daily quests (harvest, build, expand), with server-side completion checks and once-per-day reward claims.
- Alliance creation, browsing, joining and member leaving. One alliance per player; leaders cannot leave in this release.
- All game state and rewards are stored in PostgreSQL, not browser localStorage.

## Important implementation boundaries

- The world map is shared through server data but does not use live WebSocket updates; clients refresh the map when entering/reloading the world or after an action.
- Territory is represented by a server-persisted count per empire and a map marker. Tile-by-tile conquest, combat, diplomacy chat, alliance leadership transfer, army systems, replays and PvP ranking are not part of v0.6.
- Daily quests use the database server's `CURRENT_DATE` boundary.
- A successful local TypeScript/JS syntax check is not a substitute for a full dependency-backed production build or live PostgreSQL/Firebase/Twilio integration test.

## Required hosting setup

This project is a full-stack Node.js web service, not a static-only Vite site. Deploy it with:

- Build command: `npm install && npm run build`
- Start command: `npm start`
- Node.js 20.19+ or 22.12+
- Persistent PostgreSQL database with `DATABASE_URL`

The service must run `server/index.js` so `/api/*` routes, sessions, migrations and persistent game systems are available. A Vite `preview` process or static hosting alone cannot run the Express/PostgreSQL backend.

Configure the existing environment variables from `.env.example` in the hosting dashboard. In particular:

- `DATABASE_URL` (required)
- `FIREBASE_SERVICE_ACCOUNT_JSON` (required for server-side Google/Facebook token verification)
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` (frontend Firebase config)
- Twilio Verify variables for real PUNNA ID phone OTP registration and password reset
- `NODE_ENV=production`; set `DATABASE_SSL=true` only if required by the database provider

Never commit `.env`, service-account JSON, database credentials, Twilio secrets or other private keys to GitHub.

## Database migration

On server startup, `migrate()` creates the v0.5 account/empire tables plus the v0.6 game-state, events, quest-claim and alliance tables. It also adds the `avatar_emoji` profile column safely for existing databases. Existing v0.5 empire records receive their default v0.6 resource state on their first authenticated game-state request.

## Local development

1. `npm install`
2. Configure `.env` using `.env.example`.
3. Start the API: `npm start`
4. In another terminal start Vite: `npm run dev`

Vite proxies `/api` to `http://localhost:3000` during development.
