## Weather map and history

The **Weather** type combines fixed, public catalog sources: two private weather
stations, Sensor.Community Wuppertal, and DWD Wuppertal-Buchenhofen daily climate
observations. The former simulated weather stations and generators are removed.
Source URLs and official DWD coordinates are in `src/config/weatherSources.ts`.
The hourly refresh discovers current files through the public Pod containers:
Sensor.Community `measurements/` and DWD's
`daily-climate/wuppertal-buchenhofen-nordrhein-westfalen-05717/`.
DWD selection uses the latest measurement end date in the CSV filename, never
container order or modification time; its rolling daily series is loaded in full.
Sensor.Community starts with the latest snapshot and loads only the selected
interval plus the preceding 11 intervals for popup history (four concurrent
requests, 384 cached snapshots). Scrubbing cancels obsolete requests. Failed archive requests are visible and retryable; incomplete
Sensor.Community intervals are excluded from averages. Actual measurement
timestamps determine values, and missing intervals are never forward-filled.
The server import controls freshness; refreshing the app does not create new
measurements or fall back silently to the former July snapshots.

The map menu button toggles the left sidebar; Escape closes it. On narrow screens
it starts closed and opens over the map. Date and metric selections persist.
Type/value selection sits at the bottom left of the map. The time slider,
date picker and latest-data navigation are together in the left sidebar. Both the
slider and date picker select one Berlin calendar day; the weather view is fixed
to daily means, including DWD observations. Markers and district means use the same interval, missing values
stay missing, and zero is valid. Previously discovered stations remain visible as
gray markers during loading, failed requests and days without measurements; their
missing values never contribute to district means. Each station contributes one interval mean per
metric, regardless of its reporting frequency. District assignment uses the
published point inside the existing district polygons. Approximate public sensor
positions are labeled; private station coordinates remain configured locations.
Only stations inside the Wuppertal district polygons appear on the map or contribute
to the weather timeline, station counts and district means. The DWD Gevelsberg
source is excluded.

Only explicitly sea-level-referenced pressure enters the pressure map and district
means. Pa is converted to hPa. Other reported pressures remain available in the
station popup. Historical and incomplete data, unavailable sources and empty
intervals are visible. No interpolation or forward-filling is performed.

The adapter, time-bin, zero/missing-value, pressure-reference and spatial
aggregation regression checks run with `npm test`.

# Environmental Monitoring

## Shared City Tours donations

All deployed views load `/sync-worker/environmental/scenario/shared` from the
single shared Solid Data Connection Sync Worker. The current `dataspaceId` is
not a filter for this feed. It contains only donations approved for public
display under the new request contract; old scoped approvals are not upgraded.
The existing initial-load gate and hourly refresh interval remain unchanged.
Donated routes are shown under **Movement**.

On `localhost`, `127.0.0.1`, or `[::1]`, the default feed is
`https://solid-dataspace-test.tmdt.info/sync-worker/environmental/scenario/shared`.
That deployed domain proxies the same central worker as the other four domains,
so local development does not need its own donation database or Pod credentials.
Deploy the updated worker before testing the shared feed locally.

To use a different worker, set `VITE_TOUR_SCENARIO_URL` before starting/building
Vite, for example `https://your-worker.example/environmental/scenario/shared`.
A relative override deliberately uses a local same-origin proxy instead.
Old canonical `/environmental/scenario` overrides are upgraded to `/shared`,
and obsolete `dataspaceId` query parameters are removed. There is no fallback
to old scoped data if the new endpoint is unavailable.

## React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

## Solid Sync gzip weather history

The garden station prefers `weatherstation_garden.json.gz`. On HTTP 404 only, it
falls back to the configured legacy `.json` URL during migration. Other failures,
including corrupt gzip, are surfaced as unavailable data rather than silently
showing the stale legacy history. The station's coordinates and mapper are unchanged.

The reader accepts stored gzip via `DecompressionStream` and already-decoded JSON
from the public cache, detecting gzip bytes to avoid double decompression. Expanded
JSON is limited to 128 MiB. Deploy the updated cache worker and Monitoring before
Solid Sync 0.6.0. The add-on then imports the valid legacy history into one gzip file.
Run `npm test` and `npm run build` to verify the reader and existing UI.
