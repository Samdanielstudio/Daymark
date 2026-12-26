# Daymark

A private, offline personal manager. No account and no server: data lives in your browser (IndexedDB).

## Run it
- **Computer, quickest:** double-click `dist/daymark.html`.
- **Phone, installable and offline:** upload the *contents* of `dist/web/` to any HTTPS static host
  (Netlify Drop, Cloudflare Pages, GitHub Pages). Open the address, then
  iPhone: Safari > Share > Add to Home Screen. Android: Chrome > menu > Install app.
- **Local server:** `npm run serve`, then open http://localhost:8080

Each address (and each file location) has its own separate data. To move data, use
Settings & backup > Export on the old one and Import on the new one.

**Excel:** Monthly archive > Download saves one month as an `.xlsx` file. It is a report; use the JSON backup to restore data.

## Limits
- No sync between devices. Clearing browser data deletes your records, so export backups regularly.
- Notifications only arrive while the app is open or in the background. For alerts when it is closed,
  export the `.ics` file and import it into your calendar.
- Repeating items are saved up to the end of next month; later months are shown as a preview until then.

## Change it
`npm install && npm run build` (Node 20+).

- `src/core/` data model, recurrence, storage, backup. No UI.
- `src/ui/` shared components and forms.
- `src/pages/` one file per module. To add a module, create a page and add a line to `MODULES` in `src/App.tsx`.

Changing the data model: raise `SCHEMA_VERSION` in `core/types.ts` and add a step in `migrations` in `core/backup.ts`.
Data already in the browser also needs an upgrade step in `core/db.ts`. Never delete existing stores.
