# Connect MyRota to Google Sheets

The app reads shift assignments from `MyRota Data`, Support members from `MyRota Team`, Development members from `MyRota Team_DEVELOPMENT`, and the screen-share schedule from `MyRota ScreenShare`. On its first team read, the script creates `MyRota Team_DEVELOPMENT` and moves existing Development members out of `MyRota Team`; the app continues to show one combined roster. Legacy `Team`, `Rota`, and `ScreenShare` tabs are left intact. Empty rota and team tabs stay empty; on its first read, the script creates `MyRota ScreenShare` and writes the old 20-person weekday rotation there for December 1, 2026 through December 31, 2027. Existing entries in that tab are preserved.

1. Open the `MyRota Team Rota` spreadsheet and choose **Extensions > Apps Script**.
2. Replace the editor contents with `Code.gs` from this folder and save.
3. In Apps Script **Project Settings > Script Properties**, add `MYROTA_API_SECRET` with a long random value (at least 32 characters). Keep this value private.
4. Choose **Deploy > New deployment**. Set **Execute as** to your account and **Who has access** to **Anyone**, then deploy and copy the web app URL. The endpoint checks the secret on every request; the app keeps that secret on its server and requires the admin session for writes.
5. Put the URL and the same secret in the app's local `.env.local`:

   ```env
   GOOGLE_SHEETS_WEB_APP_URL=https://script.google.com/macros/s/DEPLOYMENT_ID/exec
   GOOGLE_SHEETS_API_SECRET=your-long-random-secret
   ```

6. Restart the app. The app reads the combined roster, assignments, and screen-share schedule directly from Google Sheets. Admins can add team members and edit shifts; those changes save to Sheets. The previous roster and assignment keys stored in browser local storage are no longer used.

For an existing deployment, save the new `Code.gs`, then choose **Deploy > Manage deployments > Edit**, select **New version**, and deploy. Keep the existing web app URL and script secret. The current app requires the `team-read`, `team-initialize`, `team-save`, and `clear` actions in this script, as well as support for member IDs up to 999. The `team-read` action creates the Development roster tab and migrates existing Development members once. The `read` action also initializes and returns the screen-share schedule. The `clear` action is restricted by the app's admin session and is used to remove all existing shift rows or clear selected shifts.

The Apps Script web app is publicly reachable by URL, but it returns no rota or team data without the private shared secret. Never add either environment variable with a `NEXT_PUBLIC_` prefix or commit `.env.local`.

For a hosted app, add the same two environment variables in the hosting provider before deploying.
