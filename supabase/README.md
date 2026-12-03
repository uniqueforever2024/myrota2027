# Supabase data storage

The app uses Supabase as its only live data store. Its API routes read and write `team_members`, `rota_assignments`, `screen_share_assignments`, and `rota_settings`. They do not call Google Sheets.

`sheet_source_rows` preserves the original imported rows as an archive. Each row stores the original tab name, row number, and cell values as JSON. The app does not read or update this table during normal use, so it remains a snapshot of the imported spreadsheet.

The import is complete. The archive contains 1,354 source rows, alongside 21 members, 1,045 rota assignments, 284 screen-share entries, and one settings row.

Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `.env.local` for local development and in the hosting provider's server environment for a deployed site. Keep the secret key server-side; never use a `NEXT_PUBLIC_` prefix.
