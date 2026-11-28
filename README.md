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

See `eas.json`. Commands are in the "Build & release" section added in Step 20 below.
