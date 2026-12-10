# PUNNA: RISE OF EMPIRES — Login Gateway (0.2)

A cinematic React + TypeScript + Vite login gateway for PUNNA: RISE OF EMPIRES.

## What changed in 0.2

- Replaced the always-visible email/password form with three sign-in choices: Google, Facebook, and PUNNA ID.
- Google and Facebook buttons are wired to Firebase Authentication popup sign-in.
- PUNNA ID opens a modal with username/password sign-in.
- Added a PUNNA ID registration flow: chosen username, required phone number, password, confirmation, and six-digit OTP verification.
- Removed the "coming soon" feature showcase from the entry screen.
- Added responsive layout, modal states, validation, loading states, and clear API error feedback.

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

On Windows PowerShell, copy the example file with:

```powershell
Copy-Item .env.example .env.local
```

Open the local URL printed by Vite (usually http://localhost:5173).

## Build

```bash
npm run build
npm run preview
```

## Google and Facebook OAuth setup

The frontend uses Firebase Authentication. To enable the two social providers:

1. Create a Firebase project and add a Web App.
2. Enable Google in Firebase Authentication > Sign-in method.
3. Add Facebook as a sign-in provider and enter the Facebook App ID and App Secret from Meta for Developers in Firebase Console.
4. Add the deployed domain to Firebase Authentication > Settings > Authorized domains.
5. Copy the Firebase Web App values into `.env.local` using `.env.example` as the template.
6. Enable the Facebook OAuth redirect URI shown by Firebase in the Meta app configuration.

Only the Firebase web configuration belongs in the frontend. Never put a Facebook App Secret, service-account key, database password, or other server secret in `VITE_*` variables.

## PUNNA ID API contract

PUNNA ID is designed to use the game's own backend. This repository currently contains the frontend only; the following server endpoints must be implemented before PUNNA ID registration, login, or OTP can work:

- `POST /api/auth/punna/login` — JSON `{ "username": "...", "password": "..." }`
- `POST /api/auth/punna/register/request-otp` — JSON `{ "username": "...", "phone": "...", "password": "..." }`
- `POST /api/auth/punna/register/verify-otp` — JSON `{ "username": "...", "phone": "...", "password": "...", "otp": "123456" }`

Each endpoint should return JSON with an optional `message`. The server must hash passwords with a modern password-hashing algorithm, store OTP hashes rather than plaintext codes, expire OTPs, rate-limit requests, verify phone ownership, use secure HTTP-only session cookies, and protect against username/phone enumeration. Do not store passwords or OTPs in browser storage.

The phone verification service may incur SMS charges. Choose and configure an SMS provider on the server before enabling public registration.

## EthioDeploy

For the current Vite frontend deployment:

- Build command: `npm run build`
- Output directory: `dist`
- Add the four Firebase `VITE_FIREBASE_*` values as deployment environment variables to enable social login.
- The PUNNA ID API routes require a backend service and routing/proxy configuration. A static Vite deployment alone does not provide those endpoints.

## Current implementation status

| Feature | Status |
|---|---|
| Three-provider entry screen | Implemented |
| PUNNA ID login/register/OTP UI | Implemented |
| Frontend validation and loading/error states | Implemented |
| Google/Facebook Firebase OAuth wiring | Implemented; requires Firebase and Meta configuration |
| PUNNA ID server, database, password hashing, SMS OTP | Not included; backend must be built and configured |
| Unified player profile and world entry | Not included yet |

The UI does not pretend that a missing backend has authenticated an account. If the required service is not configured, it displays the connection/configuration error.
