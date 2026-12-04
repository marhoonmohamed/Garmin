# Lift Log

A personal lifting app: a web app on the iPhone home screen plus a Connect IQ app on a Garmin Venu 4 (45 mm). Data lives in Firebase (free Spark plan).

**Status: Phase 0, the link test.** The goal is to prove one thing: a set ticked on the real Venu 4 lands in Firestore and shows up in the web app.

```
web/        iPhone web app (Vite + TypeScript + Firebase JS SDK)
watch/      Venu 4 app (Monkey C, Connect IQ)
firebase/   Firestore security rules
```

## 1. Firebase project (once, about 10 minutes)

1. Go to <https://console.firebase.google.com>, click **Create a project**, and turn Google Analytics off. Stay on the free Spark plan.
2. **Build > Authentication > Get started**, then enable **Email/Password**.
3. **Build > Firestore Database > Create database**, choose **production mode** and a nearby region.
4. **Project settings (gear) > General > Your apps > Web (`</>`)**. Register an app called `lift-log`. Keep the config values it shows: `apiKey`, `authDomain`, `projectId`, `appId`.

## 2. Web app

You need Node.js 20 or newer (`brew install node`).

```sh
cd web
cp .env.example .env        # paste the four values from step 1.4
npm install
npm run dev                 # open the printed localhost URL on your Mac
```

Deploy it so the iPhone can open it, and publish the security rules:

```sh
npm install -g firebase-tools
firebase login
cd ..                        # repo root
firebase use --add           # pick your project
npm --prefix web run build
firebase deploy --only hosting,firestore:rules
```

1. Open the `https://<project>.web.app` link in **Safari on the iPhone**, tap **Share > Add to Home Screen**.
2. Open it from the home screen and tap **Create my account**.
3. Lock sign-ups so nobody else can create an account: Firebase console > **Authentication > Settings > User actions**, untick **Enable create (sign-up)**.

## 3. Watch app

1. Install [VS Code](https://code.visualstudio.com) and the **Monkey C** extension by Garmin.
2. Install the [Connect IQ SDK Manager](https://developer.garmin.com/connect-iq/sdk/), sign in with a free Garmin developer account, download the latest SDK and the **Venu 4 45mm** device.
3. In VS Code, run **Monkey C: Generate a Developer Key** (once).
4. Copy `watch/source/Config.mc.example` to `watch/source/Config.mc` and paste the same `apiKey` and `projectId`.
5. Open the `watch` folder in VS Code and run **Monkey C: Run App** to try it in the simulator first. The simulator uses your Mac's internet.
6. To install on the watch: **Monkey C: Build for Device**, choose Venu 4 45mm, and you get a `.prg` file. Connect the watch by USB, open it with [OpenMTP](https://openmtp.ganeshrvel.com) on the Mac, and copy the `.prg` into `GARMIN/APPS`. Unplug; the app appears as **Lift Log**.

If the build says the product `venu445mm` is unknown, open `watch/manifest.xml` and pick the Venu 4 45mm id from the SDK Manager's device list.

## 4. The Phase 0 test

1. Web app: tap **Show pairing code**.
2. Watch: open Lift Log, tap the screen, enter the 6 digits, confirm. It should say **Paired**.
3. Watch: tap the screen. A set of 80 kg × 6 tagged **watch** should appear in the web app within seconds.
4. Offline check: turn off Bluetooth on the iPhone, tap twice on the watch (it says *kept on watch*), turn Bluetooth back on, reopen the app on the watch. Both sets should arrive.

Long-press the lower button (menu) on the watch to unpair.

Report back what the watch shows at each step, especially any number in brackets (an HTTP or Connect IQ error code).

## How the watch signs in

The web app writes a pairing code document to `pairing/{code}` holding your Firebase refresh token, valid 10 minutes. The watch reads it once, swaps the refresh token for short-lived ID tokens at `securetoken.googleapis.com`, deletes the code, and then writes to `users/{uid}/...` through the Firestore REST API. Requests travel through Garmin Connect Mobile on the phone. Security rules allow only your signed-in user to read or write your data.
