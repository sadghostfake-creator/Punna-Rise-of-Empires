## v0.7 — Empire Creation & Customization

- Added an in-game Vietnamese / English language switch.
- Expanded the empire founding window for desktop and mobile layouts.
- Added a custom flag editor with three silhouettes, a symbol library, preset colors, and custom color pickers.
- Added detail panels for all six government systems, including descriptions, benefits, privileges, and trade-offs.
- Stores custom flag designs in the existing empire emblem field; the server migrates that field to PostgreSQL `TEXT` while preserving existing emoji emblems.
- Existing Firebase authentication, sessions, world, alliance, quest, and resource APIs are retained.

# PUNNA: RISE OF EMPIRES — Shared World & Empire Systems (0.6.1)

Version 0.6 extends the authenticated v0.5 foundation with a persistent shared world, empire economy, territory progression, alliances and daily quests. Existing Google, Facebook and PUNNA ID authentication flows are retained.

## Included

- React + TypeScript + Vite login interface retained from 0.2.
- Express API served from the same web process and origin as the built frontend.
- PostgreSQL schema is initialized automatically on server startup.
- PUNNA ID registration with username, phone, password, and real Twilio Verify SMS OTP.
- Password hashing with bcryptjs (12 rounds); passwords are never stored in plaintext.
- PUNNA ID login using username + password.
- Phone-verified password reset using Twilio Verify.
- Random server-side session tokens stored only as SHA-256 hashes in PostgreSQL.
- HttpOnly, SameSite=Lax session cookie; 30-day session expiry.
- Rate limits on authentication and SMS requests.
- Google/Facebook Firebase popup login followed by server-side Firebase ID-token verification.
- Player identity profile endpoint and logout endpoint.
- Explicitly link Google/Facebook to the currently authenticated PUNNA profile after a fresh provider sign-in.
- Social accounts are not automatically merged based on matching email addresses.
- `/api/health` endpoint for service/database health checks.
- PostgreSQL-backed empire profile: empire name, emblem, government and creation date.
- Authenticated `GET /api/game/empire` and `POST /api/game/empire` routes.
- One empire per player account; duplicate empire names are rejected case-insensitively.
- Empire setup is no longer stored in browser `localStorage`; it is fetched from and saved to PostgreSQL.


## v0.6 gameplay systems

- Empire command centre with player profile and live world statistics.
- Shared world map populated from all player empires stored in PostgreSQL. Each empire receives a persistent world coordinate at creation.
- Server-side empire territory level and population. Territory upgrades consume stored resources and are processed transactionally.
- Persistent food, wood, stone and gold balances with passive hourly production, including while the player is offline.
- Daily quests stored per player and date; eligible rewards are claimed once and credited on the server.
- Alliance creation and joining by invite code; one alliance membership per player.
- Automatic database migrations create the v0.6 tables and columns on server startup.

The world map uses a stylized map illustration with live server-backed empire markers. It is not yet a fully zoomable geographic simulation or a real-time movement/warfare system.

## Requirements

- Node.js 20.19+ or 22.12+
- PostgreSQL database
- Twilio Verify service for real SMS OTP
- Firebase project + Firebase Admin service-account credentials for Google/Facebook login

## Local development

1. Install dependencies:

```bash
npm install
```

2. Copy `.env.example` to `.env` and fill in the server credentials and four `VITE_FIREBASE_*` web config values. Vite reads the `VITE_*` values from `.env`, while the API server loads the same `.env` file through dotenv.

3. Start the API server in one terminal:

```bash
npm start
```

4. Start Vite in another terminal:

```bash
npm run dev
```

Vite proxies `/api` requests to `http://localhost:3000`.

## Environment variables

### Required for PUNNA ID + SMS

- `DATABASE_URL`: PostgreSQL connection string.
- `TWILIO_ACCOUNT_SID`: Twilio account SID.
- `TWILIO_AUTH_TOKEN`: Twilio auth token. Keep this server-side only.
- `TWILIO_VERIFY_SERVICE_SID`: Twilio Verify service SID.

Phone numbers must be entered in E.164 international format, for example `+84901234567`.

### Required for Google/Facebook server verification

- `FIREBASE_SERVICE_ACCOUNT_JSON`: complete Firebase Admin service-account JSON as a single-line JSON string. This is a private server secret; never put it in a `VITE_*` variable or commit it to GitHub.
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`: Firebase Web App configuration. These are frontend config values, not Admin credentials.

Enable Google and Facebook in Firebase Authentication. Facebook additionally requires a Meta app and its App ID/Secret configured in Firebase. Add the deployed domain to Firebase Authentication's authorized domains.

### Optional

- `DATABASE_SSL=true` only if required by the PostgreSQL provider.
- `NODE_ENV=production` enables secure cookies.
- `PORT` is supplied by the hosting platform; defaults to 3000 locally.

## API routes

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | API/database health |
| POST | `/api/auth/punna/register/request-otp` | Request real SMS OTP |
| POST | `/api/auth/punna/register/verify-otp` | Verify OTP and create account |
| POST | `/api/auth/punna/login` | PUNNA ID login |
| POST | `/api/auth/punna/password/request-reset-otp` | Request password-recovery SMS |
| POST | `/api/auth/punna/password/confirm-reset` | Verify OTP and reset password |
| POST | `/api/auth/social/firebase` | Verify Firebase ID token and sign in/create social profile |
| POST | `/api/auth/social/link` | Explicitly link Google/Facebook to the current signed-in profile |
| GET | `/api/auth/me` | Read current signed-in profile |
| POST | `/api/auth/logout` | Revoke current session |

## EthioDeploy deployment

Deploy as a **Web Service**, not a static site. The Express process serves both the frontend and `/api/*` routes. Do not use `npm run preview` as the production start command: Vite Preview does not start the Express API, so API requests may receive the frontend HTML and trigger JSON parsing errors such as `Unexpected token '<'`.

- Repository branch: `main`
- Build command: `npm install && npm run build`
- Start command: `npm start` (required; runs `node server/index.js`)
- The service listens on the platform-provided `PORT`.

Add the server environment variables in the service's environment settings. Provision a PostgreSQL database separately and set `DATABASE_URL`. Do not place Twilio credentials or Firebase Admin private credentials in source code or `VITE_*` variables.

If the current EthioDeploy service cannot provide a persistent Node.js Web Service or PostgreSQL connectivity, the backend must be hosted on a compatible Node host and the frontend/API routing adjusted. A Vite preview/static deployment alone cannot run this backend.

## Important account-linking note

Google/Facebook sign-in creates or retrieves a PUNNA player profile using the verified Firebase UID. It deliberately does not merge accounts merely because email addresses match. Explicitly linking a previously created PUNNA ID to a social profile is not exposed in this release; it needs a dedicated two-account verification flow before any account data can be merged.

## Not yet included

- Linking PUNNA ID credentials to a social-only profile and merging two pre-existing profiles.
- Player empire data, world map, multiplayer gameplay.
- Production security review, monitoring, backups, and SMS abuse/fraud controls beyond basic rate limits.

## Build

```bash
npm run build
```

## Version 0.6.1 — Login handoff and API response handling

- After authentication, the landing screen remains visible and the sign-in panel becomes a verified player account card.
- The account card shows the player name, PUNNA Player ID, username and verification status.
- The **BẮT ĐẦU** button is the explicit action that enters the shared world.
- Social login now checks the response content type and reports a clear deployment/API message if HTML is returned instead of JSON.
- Production must run the Express server using `npm start`; `npm run preview` is not a backend server.

## Version 0.4 — World entry and player screens (updated in 0.5)

After a successful PUNNA ID / Google / Facebook authentication, the app now routes to an authenticated game shell instead of leaving the player on the login card. The shell includes:

- A stylized world-map preview as the first screen after sign-in.
- A first-time empire setup dialog for empire name, emblem and government type.
- Separate navigation for World Map, My Empire and Player Profile.
- A player profile view with account identity and basic account status.
- A sign-out action from the authenticated shell.

### Important implementation boundary

The map is currently a front-end visual preview, not a live multiplayer map. Empire setup is now stored in PostgreSQL and tied to the authenticated player account. On login, the app retrieves the saved empire from the server; a new player is prompted to create one, and a returning player sees the saved name, emblem and government. This does not yet allocate a real server-side territory, synchronize a live world map, or enforce the three-day protection rule. The map remains a visual preview and population/building/territory values remain placeholders.


## Version 0.5 — Persistent player and empire data

### What is persistent

- PUNNA ID account: username, verified phone number, bcrypt password hash and account creation date in PostgreSQL.
- Social account identity: verified Firebase UID and provider mapping in PostgreSQL.
- Login session: server-side hashed session token in PostgreSQL; browser receives only an HttpOnly cookie.
- Player empire: one empire per account, including name, emblem and government, in PostgreSQL.

### New API routes

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/game/empire` | Retrieve the signed-in player's saved empire |
| POST | `/api/game/empire` | Create and persist the player's empire |

### Important setup before real registration

The app does not include a bundled database or SMS service. Before real users can register, configure a persistent PostgreSQL database and set `DATABASE_URL` in the EthioDeploy service environment. For PUNNA ID registration, also configure all three Twilio Verify variables. For Google/Facebook, configure Firebase Web App values and the Firebase Admin service account JSON. Never commit `.env` or private provider credentials to GitHub.

The current world map is still a preview; this release does not claim to implement shared multiplayer territories, real-time map synchronization, or the three-day spawn shield.
\n\n## Version 0.7.5 — Stable restoration\n- Restored the pre-0.7.2 application foundation (0.7.1).\n- Reapplied the agreed expanded heraldic flag designer from 0.7.2.\n- Kept Firebase authentication and PostgreSQL persistence configuration.\n- Computes deterministic world coordinates in JavaScript to avoid PostgreSQL bind-parameter type inference conflicts.\n- Adds interaction-layer safety rules for the empire setup dialog.\n

## 0.7.6 — Founder dialog interaction fix
- Rendered the empire founding dialog through a React portal directly under `document.body`, escaping ancestor stacking contexts and clipping.
- Raised the dialog above page layers and explicitly restored pointer/focus behavior for inputs and controls.
- Kept empire creation, flag design state, government selection, authentication, and server/database logic unchanged.


## 0.7.7 — Flag validation fix
- Synchronized server-side flag validation with the six shapes, ten patterns, and 24 heraldic symbols exposed by the flag designer.
- Kept the existing interaction fix, empire creation flow, authentication, and database schema unchanged.


## Version 0.8.0 — Living Empire & Construction

- Adds persistent empire buildings and construction jobs in PostgreSQL without resetting existing user, empire, resource, or alliance data.
- Adds a single active construction queue per empire; resource costs are deducted when a job starts and completion is resolved against server time, including while the player is offline.
- Construction durations and resource costs scale with target building level. Forge level 1 takes two real-world hours.
- Adds an accelerated world clock (4 in-game hours per real-world hour).
- Reworks the shared world map with antique cartography styling and adds a detailed local territory scene with animated settlement details.
- Existing authentication, flag design, resources, alliances, quests, and territory upgrades are retained.
