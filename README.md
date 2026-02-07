# HealthCare Plus - Prototype

This repository contains a simple frontend (HTML/CSS/JS) and a mock Express backend with Socket.io to demonstrate emergency dispatch and doctor discovery flows.

To run locally:

1. Open terminal in `d:/HTML/app/server`
2. `npm install`
3. `npm start`
4. Visit `http://localhost:3000`

Features implemented in prototype:
- Sign Up / Login (basic, in-memory)
- Emergency flow: dispatch vehicle, simulate driver location via WebSocket
- Search doctors and view profiles
- Book appointments and simulate payments
- Feedback endpoint

Next steps I can take: add OpenAPI YAML, export a Postman collection, or add more UI screens/wireframes. Which would you like next?

---

## Mobile (Android) — Capacitor

This project is scaffolded for Android using Capacitor.

Quick setup:

1. From the project root run:

```
npm install
npm run build
npx cap copy
npx cap open android
```

2. Android Studio will open — use it to run on an emulator or a device, and to build an APK/AAB.

Notes:

- You need Android Studio and Android SDK installed on your machine.
- The app expects the backend to be reachable at runtime. If your API is hosted elsewhere, update the `API_BASE` constant at the top of `script.js` to your server base URL (for example `https://api.example.com`).
- New endpoints added: `POST /contact-requests` (submit a user problem so a doctor can contact them) and `POST /call-requests` (prototype endpoint that returns doctor phone and records call attempts).
- To re-sync web assets after changes, run `npm run build && npx cap copy`.

If you want iOS support or to bundle the backend inside the app, tell me and I will add the steps.