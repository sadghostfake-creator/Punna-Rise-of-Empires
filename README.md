# PUNNA: RISE OF EMPIRES — Account Gateway (0.3)

Version 0.3 adds the first real account backend to the 0.2 cinematic login gateway.

## Included in 0.3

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

Deploy as a **Web Service**, not a static site:

- Repository branch: `main`
- Build command: `npm install && npm run build`
- Start command: `npm start`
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
