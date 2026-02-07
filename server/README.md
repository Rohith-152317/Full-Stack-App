# HealthCare Prototype Server

Run this prototype locally:

1. Open a terminal in `d:/HTML/app/server`
2. Run `npm install`
3. Run `npm start`
4. Open http://localhost:3000 in your browser (the server will serve the frontend in the parent directory)

Notes:
- This is a lightweight in-memory prototype for demo and testing only.
- Socket.io is used to stream vehicle location updates for emergencies.
- For real production, replace in-memory stores with a DB, add auth verification, and secure tokens.

## New prototype endpoints for mobile features

- `POST /contact-requests` — submit a user's problem (body: { issue, description, userId?, contact? })
- `GET /contact-requests` — list prototype contact requests (debug)
- `POST /call-requests` — register a call request (body: { doctorId, userId? }) — returns doctor phone if available
- `GET /call-requests` — list call requests (debug)

Notes:
- Doctors now include a `phone` field in the in-memory `doctors` list; the client uses it to initiate `tel:` calls or to register a call request.
- These endpoints are in-memory and intended for the prototype only; they do not persist across server restarts.

## APK download (Android sideloading)

A prototype download page is available at `http://localhost:3000/download`. Place a signed APK at `server/downloads/HealthCarePlus.apk` to allow users to download it directly. Example route: `GET /downloads/HealthCarePlus.apk`.

**Important**: Host APKs over HTTPS in production and use a signed release APK. iOS users must use TestFlight or App Store distribution.