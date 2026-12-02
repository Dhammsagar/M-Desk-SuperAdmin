# M-DESK Admin (Super Admin mobile app)

React Native app for the M-DESK Super Admin: company dashboard, Command Centre, Exceptions & Alerts, Users & Permissions,
Workflows & Approvals, Documents, Audit Logs and System Settings. It runs against the same backend (`M-Desk_be`) as the web, with
the same rules. The phone never decides access.

- Expo SDK 58, React Native 0.88 (New Architecture), TypeScript strict, Expo Router (`src/app`).
- Development build, not Expo Go: the app uses native modules (secure store, biometrics, FCM push, screen-capture block).
- Designs: `docs/MDESK_Super_Admin_Mobile_App_Screen_Designs.pdf` (86 screens, A-01 … K-04).
- Backend contract: [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md). Screen status: [`docs/SCREEN_CHECKLIST.md`](docs/SCREEN_CHECKLIST.md).

## Requirements

- Node.js 20+ and npm
- Android Studio (SDK + an emulator) or an Android phone with USB debugging, for `expo run:android`
- The backend running with the mobile auth change (branch `feature/mobile-bearer-auth` of `M-Desk_be`: bearer tokens and `/api/devices`)

## Setup

```bash
npm install
cp .env.example .env        # then set EXPO_PUBLIC_API_BASE_URL to the backend (LAN IP from a phone)
```

| Variable | Meaning |
|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | Backend origin, e.g. `http://192.168.1.10:4000` (no `/api`). Release builds need `https://`. |
| `EXPO_PUBLIC_WEB_BASE_URL` | Web app origin; department workspaces open there in the in-app browser. |
| `EXPO_PUBLIC_APPROVAL_BIOMETRIC_ABOVE` | ₹ amount from which an approval asks for fingerprint/face again (OD-02). |
| `EXPO_PUBLIC_EMPLOYEE_APP_PACKAGE` | Android package of the M-DESK Employee app (A-09). |

`EXPO_PUBLIC_*` values are compiled into the app. Never put secrets in them.

## Run

```bash
npm run android      # build + install the development build on an emulator / USB phone (first time, and after native changes)
npm start            # start Metro for an installed development build
npm run typecheck    # tsc --noEmit
npm run lint         # expo lint (ESLint + Prettier)
npm test             # Jest + Testing Library (API mocked with MSW)
npm run doctor       # expo-doctor
```

Push notifications need `google-services.json` from the Firebase project in the repo root (gitignored) and
`FCM_SERVICE_ACCOUNT_JSON` on the backend. Without them everything else works and push is simply off.

Builds for phones (APK / AAB) are described in [Build & release](#build--release).

## Project layout

```
src/app/            Expo Router routes (thin files that render a feature screen)
  (auth)/           A · sign-in, OTP, forgot/reset password, role gate, signed out
  (app)/(tabs)/     Home · Reports · Alerts · Users · More
  (app)/…           every other screen (B-05 … K-04), pushed on the root stack
src/features/<group>/  screens and screen-specific parts, one folder per design group
src/api/            axios client, interceptors, typed + zod-validated module functions
src/components/     design-system components (p.04)
src/hooks/ src/store/ src/theme/ src/utils/ src/types/
```

Developer screen with every component: open `mdeskadmin://dev/components` in a development build.

## Security rules (design p.28)

Role gate from the server shell only; FLAG_SECURE app-wide; app lock with biometrics, asked again before destructive actions;
no offline copy of data (React Query cache is in memory only and wiped on sign-out/401); token only in SecureStore;
generic push text; L4 files viewed in-app and never saved; exports through the share sheet.

## Build & release

Version 1.0.0, Android `versionCode` 1 (`app.json`). Package `com.manikstu.mdesk.admin`. Icons and splash are rendered
from the M-DESK emblem (`assets/`); replace them with the official artwork when the brand files are available.

Build profiles (`eas.json`):

| Profile | Output | Server | Notes |
|---|---|---|---|
| `development` | APK with the dev client | LAN `http://` allowed | for `npm start` / live reload |
| `preview` | installable APK | LAN `http://` allowed | internal testing on phones |
| `release-apk` | **signed APK to share** | **HTTPS only**, production server | same settings as `production`, as an installable APK |
| `production` | AAB for Google Play | **HTTPS only** (cleartext blocked, app refuses http) | optional certificate pins: `MDESK_PIN_HOST`, `MDESK_CERT_PINS` |

Production server addresses (in `eas.json`, profile `production`, inherited by `release-apk`):

| Variable | Value |
|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | `https://mdesk-backend.onrender.com` (Render, `M-Desk_be/render.yaml`) |
| `EXPO_PUBLIC_WEB_BASE_URL` | `https://mdeskfe.vercel.app` (web app; reset-password links open here or in the app) |
| `EXPO_PUBLIC_SERVER_SLEEPS` | `true`: the Render free plan sleeps after ~15 idle minutes and takes up to a minute to wake. After 10 quiet minutes the app first waits (up to 75 s) for `GET /api/health`, so the first sign-in of the day doesn't time out. Set `false` on an always-on server. |

The installed app never uses `localhost` or a LAN address: `development`/`preview` builds are for a PC on the same Wi-Fi,
`release-apk`/`production` builds talk only to the HTTPS server above.

**The production backend must run the mobile auth change** (branch `feature/mobile-bearer-auth` of `M-Desk_be`, merged and
deployed to Render). Until then the release app reaches the server (a wrong password gets "Invalid email or password")
but a correct sign-in shows "This server doesn't support the mobile app yet", because the server doesn't issue
bearer tokens yet.

### Signed release APK (to share)

```bash
npx eas-cli@latest build --platform android --profile release-apk
```

EAS signs the APK with the project's release keystore, which is stored on Expo's servers (`npx eas-cli@latest credentials`
shows it and can download a backup). No keystore or password is in this repository; keep it that way (`*.jks`,
`*.keystore`, `credentials.json` are gitignored). Every update must be signed with the same key, or phones refuse to
update over the installed app.

For a new version, raise `version` and `android.versionCode` in `app.json` before building.

### Installing the APK on a phone

1. Open the download link on the Android phone and download `M-DESK-Admin-<version>.apk`.
2. Tap the file. If Android asks, allow **Install unknown apps** for the browser or Files app (Settings → Apps → Special
   app access → Install unknown apps), then go back and tap **Install**.
3. Xiaomi/Redmi (MIUI/HyperOS): if the install is blocked, turn off "MIUI optimization" checks for unknown sources or use
   Settings → Privacy protection → Special permissions → Install unknown apps.
4. Open **M-DESK Admin** and sign in with a **Super Admin** account. Other roles see "This app is for Super Admin" (by design).

### Troubleshooting

| Symptom | Cause / fix |
|---|---|
| "App not installed" | An older build signed with another key is installed: uninstall it first. |
| First sign-in spins for up to a minute | The Render server was asleep; it answers once awake. |
| "The server took too long to answer" | Server still waking or down: check `https://mdesk-backend.onrender.com/api/health` in a browser. |
| "This server doesn't support the mobile app yet" after a correct password | The backend doesn't have the mobile auth change deployed yet (see above). |
| Screenshots are black | Intended: release builds block screen capture (FLAG_SECURE). |
| No push notifications | The build had no `google-services.json`, or the backend has no `FCM_SERVICE_ACCOUNT_JSON`. |

Push (FCM): put the Firebase project's `google-services.json` in the repo root (gitignored), or for EAS upload it as a file
environment variable named `GOOGLE_SERVICES_JSON`. The backend needs `FCM_SERVICE_ACCOUNT_JSON`.

Android App Links: the reset link `https://<EXPO_PUBLIC_WEB_BASE_URL host>/login/reset-password?token=…` (host taken from
`EXPO_PUBLIC_WEB_BASE_URL` by `app.config.js`) opens the app once the web server
serves `/.well-known/assetlinks.json` with this package name and the signing certificate's SHA-256
(`eas credentials` shows it).

### Preview APK on your phone (EAS cloud build)

```bash
npm install
npx eas-cli@latest login                      # Expo account
npx eas-cli@latest init                       # first time only: links the project (writes the EAS project id)
npx eas-cli@latest build --platform android --profile preview
```

When the build finishes, EAS prints a link and a QR code. Open it on the phone, download the `.apk`, allow
"Install unknown apps" for the browser when Android asks, and install. Or, with the phone connected by USB:

```bash
adb install path/to/downloaded.apk
```

### Preview APK built on this PC (no EAS)

Needs Android Studio (SDK + JDK 17).

```bash
npm install
npx expo prebuild --platform android --clean
cd android
./gradlew assembleRelease                     # Windows: gradlew.bat assembleRelease
adb install app/build/outputs/apk/release/app-release.apk
```

The local release APK is signed with the debug key (fine for testing; Play needs the EAS or your own release key).

### Production (Google Play)

```bash
npx eas-cli@latest build --platform android --profile production   # .aab
npx eas-cli@latest submit --platform android --profile production  # optional: upload to Play
```
