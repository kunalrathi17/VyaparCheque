# VyaparCheque Mobile (React Native / Expo)

Native Android & iOS companion app for **VyaparCheque**, sharing the integer-paise domain engine in `../shared/ledgerRules.ts` and connecting exclusively to the Vercel `/api/*` backend using `Authorization: Bearer <jwt>` tokens stored in hardware-backed storage (`expo-secure-store`).

Zero Supabase URLs, keys, or secrets are bundled into the native app.

## Prerequisites

1. **Deploy the updated Vercel API first** (from the repository root):
   Ensure your latest backend changes (`server/supabaseServer.ts`, `api/auth/refresh.ts`, Bearer JWT auth, and mobile Google OAuth handling in `api/auth/google.ts` + `api/auth/callback.ts`) are committed, pushed, and deployed on `https://vyaparcheque.vercel.app`.
2. **Environment variables (optional override):**
   Copy `.env.example` to `.env` only if pointing to a custom local or staging server:

   ```env
   EXPO_PUBLIC_API_BASE_URL=https://vyaparcheque.vercel.app
   ```

## Run Locally

```bash
cd mobile
npm install
npx expo start
```

- Press **`a`** to open on an Android Emulator (or a USB-connected Android phone with USB debugging enabled).
- Note on **Google Sign-In**: OAuth redirects to `vyaparcheque://auth/callback`, which requires either an Android/iOS **development build** (`npx expo run:android`) or a preview APK build. Email/Password login works immediately in any build, including Expo Go.

## Build Standalone Android APK

### Option A: Cloud APK via Expo EAS (no Android Studio build needed)

```bash
cd mobile
npx eas-cli login
npx eas-cli build -p android --profile preview
```

### Option B: Local Android Build (using installed Android SDK)

```bash
cd mobile
npx expo prebuild --platform android
npx expo run:android --variant release
```

## Verification Checks

```bash
cd mobile
npx tsc --noEmit
npm run lint
```
