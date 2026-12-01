# Connect MyRota to Google Sheets

The app stores shift assignments in a dedicated `MyRota Data` tab. Existing `Team`, `Rota`, and `ScreenShare` tabs are left intact. The existing demo rows in `Rota` are not imported automatically; the first admin session seeds `MyRota Data` from the app's current demo rota.

1. Open the `MyRota Team Rota` spreadsheet and choose **Extensions → Apps Script**.
2. Replace the editor contents with `Code.gs` from this folder and save.
3. In Apps Script **Project Settings → Script Properties**, add `MYROTA_API_SECRET` with a long random value (at least 32 characters). Keep this value private.
4. Choose **Deploy → New deployment → Web app**. Set **Execute as** to your account and **Who has access** to **Anyone**, then deploy and copy the web app URL. The endpoint checks the secret on every request; the app keeps that secret on its server and requires the admin session for writes.
5. Put the URL and the same secret in the app's local `.env.local`:

   ```env
   GOOGLE_SHEETS_WEB_APP_URL=https://script.google.com/macros/s/DEPLOYMENT_ID/exec
   GOOGLE_SHEETS_API_SECRET=your-long-random-secret
   ```

6. Restart the app. Sign in to Admin once; if `MyRota Data` is empty, the app seeds it with the currently displayed demo rota. Later admin shift changes write through to that tab. Reloading the app reads the latest sheet values.

If you update `Code.gs` for an existing deployment, save the file, then choose **Deploy â†’ Manage deployments â†’ Edit**, select **New version**, and deploy. The existing web app URL and script secret can stay the same. The admin **Copy last month** button requires the latest `Code.gs` because it uses the bulk `batch` action.

The Apps Script web app is publicly reachable by URL, but it returns no rota data without the private shared secret. Never add either environment variable with a `NEXT_PUBLIC_` prefix or commit `.env.local`.

For a hosted app, add the same two environment variables in the hosting provider before deploying.
