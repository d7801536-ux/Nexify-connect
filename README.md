# Nexify Connect

Nexify Connect is a responsive realtime communication platform built with:

- HTML
- CSS
- Vanilla JavaScript
- Firebase Authentication
- Firestore
- Cloudinary
- WebRTC
- Node.js + Express

## Current Product Surface

- Email/password auth
- Google sign-in
- Profile editing with username, bio, theme, and Cloudinary-backed photo upload
- Realtime direct chat
- Image and media messages with Cloudinary-hosted URLs
- Friend requests and friend list
- Group, gaming, and study rooms with optional room icons
- Voice calls and video calls with Firestore signaling
- Z Scanner style placeholder UI and scan flow
- Future-ready AI surface architecture without requiring live LLM integration
- Daily challenges and streak-oriented dashboard widgets
- Mini games
- Daily challenges and streak-oriented dashboard widgets
- Premium/support UI architecture can stay paused safely until billing is added later

## Local Run

1. Copy `.env.example` to `.env`
2. Fill in the backend values:
   - `FRONTEND_ORIGIN`
   - `ALLOWED_ORIGINS`
   - `FIREBASE_SERVICE_ACCOUNT_FILE` or `FIREBASE_SERVICE_ACCOUNT_JSON`
   - `FIREBASE_PROJECT_ID`
   - optional AI/backend route keys only if you decide to enable those routes later
3. Use Node.js 18 or newer. The Express backend uses native `fetch` for optional backend routes.
4. Install dependencies:

```bash
npm install
```

5. Start the app:

```bash
npm start
```

6. Open:

```text
http://localhost:3000
```

Do not run the app with `file://`.

## Android / Play Store Readiness Notes

- The frontend is mobile-first and uses `viewport-fit=cover` for safer Android full-screen layouts.
- The app is manifest-backed and service-worker aware, so it is PWA-friendly and easier to wrap later with Capacitor or an Android WebView shell.
- For public use, host the frontend on HTTPS. WebRTC camera, microphone, Google sign-in, and screen sharing all depend on secure context support outside localhost.
- Screen sharing is intended for supported Chromium-based browsers and compatible WebView shells. Test it on the final wrapper before Play Store submission.
- For stronger production calling reliability later, add TURN credentials through `window.__ZCHAT_RTC_CONFIG__` without changing the call architecture.

## Frontend Firebase Config

The browser app uses [firebase.js](./firebase.js) with the modular CDN SDK.

It supports either:

1. The default config currently committed in the file, or
2. A runtime override through:

```html
<script>
  window.__ZCHAT_FIREBASE_CONFIG__ = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
    appId: "YOUR_APP_ID"
  };
</script>
```

If you use the override approach, place that script before loading [script.js](./script.js).

For hosted frontends, you can also point payments and AI to a deployed backend:

```html
<script>
  window.__ZCHAT_API_BASE__ = "https://your-backend.example.com";
</script>
```

If `window.__ZCHAT_API_BASE__` is empty on a static host like GitHub Pages, backend-connected features will fail safely with a clear configuration error instead of a broken flow.

You can also keep WebRTC config modular for later TURN rollout:

```html
<script>
  window.__ZCHAT_RTC_CONFIG__ = {
    iceServers: [
      { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }
    ],
    iceCandidatePoolSize: 10,
    iceTransportPolicy: "all"
  };
</script>
```

For launch, STUN fallback is enough to begin testing on localhost and hosted HTTPS. Real TURN credentials can be added later without rewriting the call architecture.

## Cloudinary Frontend Config

The browser uploads profile photos, room icons, and chat media directly to Cloudinary with an unsigned preset.

Set this before [script.js](./script.js) loads:

```html
<script>
  window.__ZCHAT_CLOUDINARY__ = {
    cloudName: "YOUR_CLOUDINARY_CLOUD_NAME",
    uploadPreset: "YOUR_UNSIGNED_UPLOAD_PRESET",
    folder: "z-chat"
  };
</script>
```

The frontend only needs the Cloudinary cloud name and an unsigned upload preset. Do not expose your Cloudinary API secret in client code.

For Firebase Admin on the backend, prefer a local file path:

```env
FIREBASE_SERVICE_ACCOUNT_FILE=C:\path\to\firebase-adminsdk.json
```

This keeps the service account out of frontend code and out of committed source files.

## Firebase Console Setup

Enable:

- Authentication
  - Email/Password
  - Google
- Firestore

Publish:

- `firestore.rules`

Add these auth domains:

- `localhost`
- `127.0.0.1`

Recommended collections used by the app:

- `users/{userId}`
- `usernames/{username}`
- `conversations/{conversationId}`
- `conversations/{conversationId}/messages/{messageId}`
- `calls/{callId}`
- `calls/{callId}/offerCandidates/{candidateId}`
- `calls/{callId}/answerCandidates/{candidateId}`
- `friendships/{friendshipId}`
- `rooms/{roomId}`
- `rooms/{roomId}/messages/{messageId}`
- `userDailyChallenges/{challengeId}`

## Optional Backend Routes

The frontend can talk to an Express backend for optional routes and future expansion.

Current route groups in the repo:

- `POST /api/payments/create-order`
- `POST /api/payments/verify`
- `GET /api/payments/history`
- `POST /api/payments/webhook`
- `POST /api/ai/chat`

Payment and live AI flows can stay disabled safely for now.

For GitHub Pages or any static-only frontend deployment, deploy the Express backend separately and set `window.__ZCHAT_API_BASE__` to that backend origin.

## Browser Notes

- `setSinkId()` support depends on the browser
- camera/mic require localhost or HTTPS
- WebRTC calling requires two signed-in users in the same Firebase project
- Test voice/video in current Chromium, Edge, or Firefox
- For deployed environments, use HTTPS or camera/mic access will fail

## Calling Setup: Practical Stages

If you are still learning, do this in 2 simple stages.

### Stage 1: Get Calling Working First

Focus on:

- `localhost` calling on your own computer
- hosted calling on real `HTTPS`
- voice call
- video call
- accept / reject
- busy handling
- timeout
- cleanup after end / failure

At this stage, the app already has:

- STUN fallback
- Firebase Firestore signaling
- call timeout handling
- busy handling
- candidate cleanup
- device settings access from the call UI

This is enough to start testing with 2 devices.

### Stage 2: Add TURN Later

TURN is what makes production calling much more reliable on:

- mobile data
- strict Wi-Fi
- school / office / carrier NAT
- firewalled networks

When you are ready, paste runtime TURN config before `script.js` loads:

```html
<script>
  window.__ZCHAT_RTC_CONFIG__ = {
    iceServers: [
      { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
      { urls: ["turn:YOUR_TURN_HOST:3478?transport=udp"], username: "YOUR_TURN_USERNAME", credential: "YOUR_TURN_PASSWORD" },
      { urls: ["turns:YOUR_TURN_HOST:5349?transport=tcp"], username: "YOUR_TURN_USERNAME", credential: "YOUR_TURN_PASSWORD" }
    ],
    iceCandidatePoolSize: 10,
    iceTransportPolicy: "all"
  };
</script>
```

Keep the STUN entries too. Do not remove them.

## 2-Device Calling QA Checklist

Use 2 different signed-in accounts.

### Basic Setup

1. Start the app on `http://localhost:3000`
2. Open account A on one device/browser
3. Open account B on another device/browser
4. Make sure both are logged in and visible in the same Firebase project

### Voice Call

1. Open a direct chat with the other user
2. Tap `Call`
3. Confirm the incoming popup appears on device B
4. Tap `Accept`
5. Check:
   - timer starts
   - both users can hear each other
   - mute/unmute works
   - end call resets UI on both sides

### Video Call

1. Tap `Video`
2. Accept on the second device
3. Check:
   - local preview appears
   - remote video appears
   - camera toggle works
   - flip camera works on supported phones
   - end call clears the call UI fully

### Busy Handling

1. Start a call between A and B
2. While that call is active, try calling B from another account if available
3. Check:
   - the new incoming call is marked busy
   - the active call is not broken

### Timeout

1. Start a call
2. Do not accept on the other device
3. Wait for timeout
4. Check:
   - caller sees a timeout message
   - call screen closes cleanly
   - another call can be started after that

### Cleanup

After every failed or ended call, check:

- no stuck incoming popup
- no stuck call screen
- no frozen mic/camera state
- another call can be started normally
- chat UI still works

## Public Launch Hosting

### Frontend

Preferred: Firebase Hosting

This repo now includes [firebase.json](./firebase.json) so the app can be deployed as a single-page frontend with clean rewrites to [index.html](./index.html).

### Backend

Preferred: Render

This repo now includes [render.yaml](./render.yaml) for the Express API in [server.js](./server.js).

The backend should host:

- `/api/ai/*`
- `/api/payments/*`
- `/health`

### Launch Version Notes

- Voice call: enabled
- Video call: enabled
- Screen share: intentionally removed from the public launch UI for now
- TURN: ready to add later through `window.__ZCHAT_RTC_CONFIG__`

## Files

- `index.html`
- `style.css`
- `script.js`
- `firebase.js`
- `ai.js`
- `payment.js`
- `games.js`
- `server.js`
- `routes/payment.routes.js`
- `routes/ai.routes.js`
- `firestore.rules`
