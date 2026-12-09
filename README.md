# PUNNA: RISE OF EMPIRES — Login UI (0.1)

A responsive React + TypeScript + Vite + Tailwind CSS login/registration interface.

## Requirements
- Node.js 20.19+ or 22.12+
- npm

## Run locally
```bash
npm install
npm run dev
```
Open the local URL printed by Vite (usually http://localhost:5173).

## Production build
```bash
npm run build
npm run preview
```

## Deploy
This is a Vite static frontend. In EthioDeploy, connect this GitHub repository and configure:
- Build command: `npm run build`
- Publish/output directory: `dist`
- Node version: 20.19+ or 22.12+

If the platform asks for a start command for a static site, use its static-site deployment option rather than running a development server.

## Current scope
The login/register screens, password visibility, remember-me checkbox, responsive layout and demo form feedback are implemented.

**Authentication is not connected yet.** The form currently validates input in the browser and displays a demo message. Do not use real passwords with this demo. A secure account service, database, email verification, password hashing and session handling must be added before public launch.

## Background image
The cinematic background uses a remote Unsplash image URL in `src/styles.css`. Replace it with a licensed project-owned image in `public/` before commercial release if desired.
