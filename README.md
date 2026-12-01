# Urban Data Explorer

An initially empty Wuppertal map with curated catalog layers, hover previews,
touch preview/confirmation, and inspectable Python transformations. The application
runs standalone or inside the Solid Dataspace Manager. No account is required for
these public sources.

## Complete Dataspace setup

For the other applications, gateway and worker, use the [central local guide](https://github.com/hoelk-f/solid-dataspace/blob/main/LOCAL_DEVELOPMENT.md). The Explorer can also run independently as below. Its registry is intentionally Stadt Wuppertal in both modes. Local/test execution does not enable source imports.

## Run standalone

```sh
docker compose up -d --build
```

Open `http://localhost:5173/urban-data-explorer/`. The Docker image includes
the frontend and a non-root Gunicorn/Python service on port 5173. It needs outbound
HTTPS access to the public catalog cache and public Pod files. Map tiles are
requested by the browser from OpenStreetMap. It does not require a parent window,
Dataspace Manager installation, Pod credentials, or an import worker identity.

The registry is intentionally fixed to:
`https://solid-community-server.tmdt.info/semanticdatacatalog/public/stadt-wuppertal/`.
Only dataset IRIs in `transformer/selection.json` can be selected. DACE and
Timberconnect are not searched. Missing entries remain unavailable instead of
falling back to another registry or hardcoded data snapshots.

`CATALOG_CACHE_BASE` optionally changes the public cache server (default:
`https://solid-dataspace-stadt-wuppertal.tmdt.info/sync-worker/public-cache`). It
must provide the catalog and environmental-sources public-cache endpoints.
It does not change the registry. Existing measurement caches are used when
available; a read-only anonymous request to the same catalog-declared public Pod
resource is the fallback. No import, Pod write, ACL change, or dataset creation
is performed by this application.

## Interaction

- A new visit starts with the basemap and no data layers. Only metadata is loaded.
- Hover a theme, then a dataset, to preview. Click the dataset to pin it.
- Each theme has its own search across catalog labels, titles and explicit aliases.
  General descriptions are excluded, so a mention of statistical districts in another
  layer description does not produce an unrelated match.
  Search does not alter pinned layers; search terms stay with their category.
- Map contains eleven geographic reference layers; population density has its own theme.
  Buildings and addresses are loaded for the current viewport from zoom level 14.
  Large GeoJSON is streamed through Python and cached in a bounded temporary gzip cache.
  Cycle routes belong to Map; bicycle counters remain in Movement.
  The limited parcel extract is excluded from this selection. Contours use the 50 m source.
  Hiking trails use a dated public TFIS NRW GeoJSON snapshot. The Python hiking program
  clips each route to the cataloged Wuppertal boundary, preserves disconnected segments,
  and exposes route names, markings and operators. Original route geometry remains in
  the downloadable source; no automatic import or schedule is enabled.
- On touchscreens, tap a theme, tap a dataset to preview, then tap it again to pin.
- Clicking/tapping a pinned dataset removes it. The layer menu also supports
  removing individual layers or clearing the map.
- The legend reflects active layers and a current preview. Each source has a color picker
  and reset control; choices are stored only in this browser. Custom measurement colors
  retain a light-to-dark scale, and missing values stay gray. Tooltips open above the
  hovered location. Points use a separate SVG renderer above geographic areas and
  lines, so adding an area later cannot block a marker. Empty space remains interactive
  for the underlying layers. Metric and date
  controls are per layer. Empty date means the latest available source interval.
- Days are interpreted in Europe/Berlin. NO2 datasets use month or year periods.
- Missing measurements stay missing. Catalog station locations remain visible
  without readings. Partial source failures do not discard other readable files.
- The information dialog contains metadata, input files, and the Python source
  that actually executed, including helper functions, parameters and program hash.
- DE/EN follows the shared language preference. Catalog titles are source metadata.

## Python programs and synthesis

`transformer/programs/` contains the transformation families: WGS84 GeoJSON,
weather/water observations, UDSP/ioPlant, bicycle events, Sensor.Community, and
NO2 tables joined to station GeoJSON, annual statistics, and TFIS hiking routes
clipped with Shapely to the cataloged city boundary. `common.py` defines shared output and time
semantics. All return a GeoJSON FeatureCollection with per-feature values,
measurement timestamps, status and optional observation history. The service adds
source provenance and the program fingerprint.

The same Python function and parameters produce previews and pinned layers.
The browser only renders these results. No Python source supplied by a client or catalog is executed. Catalog programs remain reviewed and bundled. Own-file synthesis uses the bounded operation grammar described below.

The catalog and map read API is served under `/urban-data-explorer/api/`:

- `health`: service readiness and registry.
- `catalog`: curated datasets and available metrics; does not load measurements.
- `layers/<key>?metric=<key>&date=<YYYY-MM-DD>`: transformed data. NO2 also accepts
  `YYYY-MM` or `YYYY` according to the dataset.
- `programs/<key>`: executed Python source, helpers, parameters and SHA-256.

Only curated keys and metrics are accepted. External redirects, client-supplied
resource URLs, writes and arbitrary code execution are not supported. Resource
sizes, transformation concurrency and in-memory caches are bounded. A source
error is represented separately from missing or zero-valued measurements.

## Development and checks

Use Node 22 or 24 and Python 3.12:

```sh
npm ci
python -m venv .venv
. .venv/bin/activate
pip install -r transformer/requirements.txt
(cd transformer && gunicorn --bind 127.0.0.1:5174 --workers 1 --threads 4 service:application)
# In another terminal:
npm run dev
```

Vite proxies the Python API to port 5174. The standard Docker build packages both
parts. Public Pod data is never copied into the repository.

```sh
npm test
npm run build
(cd transformer && python -m unittest -v)
```

## Embedding

The same application URL can be loaded in the Dataspace Manager iframe. Its
existing same-origin `__SOLID_DATASPACE_AUTH__` bridge determines embed mode and
language. The embedded application omits its standalone header/footer, while the
host retains navigation, app header and version. The map itself has no sidebar.
An ordinary standalone deployment does not need that bridge.

### Population and social sources

The Stadt-Wuppertal explorer includes the catalog's WGS84 school and childcare locations alongside population density. The annual employment, commuting and school statistics are excluded from the current map selection because they contain only citywide totals. Their catalog records and source files remain untouched. The annual transformation remains available in the code for potential future views.

For future use outside the current selection, the Python `annual_statistics` program reads the original semicolon CSV files, keeps missing values and conflicting duplicate years missing, and preserves zero and negative values. It returns the source's annual labels without manufacturing measurement timestamps. Statistics details offer annual trends, a year and measure selector, employment age-group bars and an accessible values table. The last available source year is shown, including older series such as school statistics ending in 2019. Sources and executable Python, including the geographic helper, remain available in the dataset dialog.

Map tooltips show measurement curves with a numeric value axis, the metric's unit, a labeled time axis in Europe/Berlin, and the covered date range. X positions use actual timestamp distances. Offset-free source timestamps follow the Python programs' UTC convention; invalid samples and non-varying time ranges do not produce invented curves. The plotted values are individual observations, not the aggregate displayed above the chart. Click popups scroll within the map height on small screens. Category pickers use 520 px on desktop and retain their responsive mobile sizing.

The map background control offers OpenStreetMap, NRW aerial imagery (WMS NW DOP, `nw_dop_rgb`) and NRW topographic mapping (WMS NW DTK, `nw_dtk_col`). These are backgrounds independent of catalog data layers. The NRW services cover North Rhine-Westphalia; aerial imagery is a published image survey, not a live satellite feed. Selection is stored only in the browser. Measurement points with a value for the selected metric are drawn above colocated points without that metric, preserving every source feature.

Weather additionally offers the existing catalog datasets for Bundesallee and the Wupperverband stations Barmen, Beyenburg, Buchenhofen and Ronsdorfer Talsperre. All files and locations are resolved through the curated Stadt-Wuppertal catalog; no new importer is created. Rainfall uses completed 24-hour totals assigned to their interval's start day in Europe/Berlin, with repeated interval revisions counted once. Wind direction uses a circular daily mean; opposing directions with no meaningful mean remain missing. Each legend heading includes a compact color picker and reset button alongside its title and info button. The picker combines hue, saturation/brightness, hex color and visibility, from 0% (invisible) to 100% (opaque). Existing browser preferences retain their appearance: visibility is the inverse of the stored transparency, with no storage migration. Reset restores the original color and opacity; hover previews stay at 40% visibility. Invisible layers remain selected but do not capture pointer events. The popup supports touch, keyboard and English/German, and escapes the scrolling legend without clipping.

Dataset details use catalog-style cards for descriptions, provenance and linked files. The Python tab shows one source file at a time with syntax colors, line numbers and exact-code copying. Parameters and the program hash/contract remain inspectable. Both tabs support German/English, narrow screens and keyboard navigation.

## Application branding

The application is named **Urban Data Explorer** in both English and German. Its map icon appears in the standalone header, loading screen, browser tab and Dataspace navigation. The canonical links are `/urban-data-explorer/` (standalone) and `/web/urban-data-explorer` (embedded). Old `/environmental-monitoring/` and `/web/environmental-monitoring` links redirect while retaining query parameters. Existing `/environmental-monitoring/api/` callers remain supported without redirects, including import POST requests. Deployment IDs, storage preferences and service identities remain stable for compatibility. The former display name is accepted for existing access requests; new requests use the current brand.

## Own files and bounded Python synthesis

The plus button imports CSV, JSON, GeoJSON and gzip-compressed JSON (`.json.gz`) for the current browser session. There are no fixed limits on uploaded bytes, decompressed bytes or record counts. The isolated process memory and time budgets still apply. Supported structures include nested JSON record arrays, individual objects, GeoJSON features and geometries. CSV delimiters are detected by the importer; the current upload dialog has no delimiter selector. The user confirms field mappings, WGS84 coordinates, decimal notation, units and timestamp interpretation. Location can come from source coordinate fields / GeoJSON geometries or from one manually entered latitude and longitude. Manual coordinates apply to every record as a point, are range-checked, accept decimal dots or commas, and appear as constants in the executed Python plan. Existing source geometries are preserved unless the user explicitly selects manual mode. Projected coordinates, spatial joins, external URLs, periodic refresh, automatic publication and general-purpose Python generation are outside this first scope.

The browser sends an `application/octet-stream` Blob consisting of one UTF-8 JSON metadata line (`filename`, `options`) followed by the original file bytes. It does not read or Base64-encode the complete file in browser memory. Metadata is bounded to 64 KiB; the file body is not subject to a fixed size cap. The server forwards it to the isolated child in 64 KiB chunks, where UTF-8 and gzip decoding occur. The previous JSON `text` / `gzipBase64` request envelope remains accepted, without its old size cap. Corrupt/truncated gzip, invalid UTF-8 and empty files produce explicit errors. No archive contents are extracted to disk. The generated Python program takes decoded text; its input hash covers that text, not the transport.

`POST api/synthesis/inspect` enumerates coordinate-field candidates against sampled values and reports ambiguous mappings. `POST api/synthesis/generate` composes an executable Python program from a fixed grammar of parsers, path selectors, number/date conversions and GeoJSON constructors. Selected mappings and options constrain the resulting plan. This is bounded, user-guided synthesis; it does not call an LLM or synthesize arbitrary algorithms. The exact emitted Python is executed and shown in the existing Python tab, with its program hash, input text hash and output examples. Tests/examples do not constitute a correctness proof for unseen data.

Each request runs in a disposable process with 8 CPU seconds, 384 MiB address space and a 12-second wall deadline covering upload and computation. The deadline also interrupts a stalled upload. The web server buffers at most 128 MiB of serialized response data, forwards it without parsing another JSON tree, and holds the single-import slot until that response is sent or closed. These are resource budgets, not fixed input or record-count limits. Exceeding a budget returns `processing-limit`, without adding a partial map layer. Subsequent imports remain possible. Submitted source code, resource URLs and arbitrary expressions are rejected. Generated programs contain only bundled operations and literal data; they have no network/file operations. Files are sent to the app server after the processing notice, held in memory and never written to a Pod, registry, shared cache or persistent upload store. No credentials are passed to the process. APIs require the documented content type and a custom same-origin header; responses are not cached and parser errors omit source excerpts.

Every input record is accounted for. Invalid coordinates omit that feature; invalid measurements/times stay missing, never zero. The preview reports omissions and invalid values and requires explicit acceptance of an incomplete visualization. Naive timestamps need an explicit timezone selection; ambiguous DST times are rejected. Each row remains a separate feature: no implicit aggregation, deduplication or unit conversion. Up to eight own layers remain in memory until reload and appear only under **Own Data Sources** (German: **Eigene Datenquellen**) with a dedicated folder-plus icon. The category is fixed in both backend output and frontend layer construction; legacy theme parameters are accepted but never used to place own files into catalog categories. The category remains usable when the catalog is unavailable. Local content never enters browser persistence.

Catalog rows display Public/Restricted from `dcterms:accessRights`, independently of loading success. Missing or conflicting declarations show Unknown. This adds information, not an authenticated restricted-data reader.

The import, dataset information and Python dialogs share a landscape desktop layout and map styling. The import separates file selection, location and values into cards; phones use a single column with a fixed action bar. Dataset descriptions and Python sections retain their full-width stacked layout.


## Repository and deployment compatibility

The GitHub repository is [hoelk-f/urban-data-explorer](https://github.com/hoelk-f/urban-data-explorer). The matching GitLab repository is [applications/urban-data-explorer](https://git.uni-wuppertal.de/tmdt/projects/dataspaces/gesundes-tal/applications/urban-data-explorer). Older checkout directories, the npm package name, Compose service ID and existing image/config keys may still use `environmental-monitoring`; those identifiers are retained where the deployment needs compatibility. They do not select the former UI.

This README describes the source in this checkout. An older published Docker image can still contain the previous monitoring UI. Releasing the new frontend requires its matching Python service and route configuration; selecting an old `latest` image is not a substitute for that release.

The [offline converters](scripts/data_integration/README.md) are maintenance utilities. The live map executes the bundled `transformer/programs` through the Python service, rather than relying on manually generated public files.

## Private map chat

The optional map chat opens over the map in standalone and embedded mode. Enable it with
`docker compose -f docker-compose.yaml -f compose.chat.yaml up -d --build`. Set
`MAP_CHAT_ORIGIN` to the external origin used by the browser and `MAP_CHAT_WEBID` to
the single permitted Solid identity. List any additional public origins (such as the www address) in
`MAP_CHAT_ORIGIN_ALIASES`, separated by commas. Each login proof is verified against the address used by the browser. The build reuses the Solid authenticator in the
adjacent solid-dataspace-manager repository. `MAP_CHAT_ISSUER` defaults to the TMDT
Solid server. The public map can run independently with the base Compose file.

After Solid sign-in, the owner connects a personal ChatGPT account using the OpenAI
device-code flow. Model choices and reasoning levels come from Codex. Each opened
conversation runs an isolated Codex App Server and an MCP server for listing layers
and changing the current map. The chat can also search the web and GovData for public downloads, inspect CSV, JSON or GeoJSON fields, and run the Explorer’s Python synthesis service to add web layers to the current map session. Source links, mapped and skipped rows, the generated program and available attribution appear in the layer details. Public downloads and generated layers are bounded in size and time. Data with unclear geometry needs a documented WGS84 source. Typing a search request may send search terms to the search providers. Prompts, the names and display settings of available
public catalog layers, and tool results can be sent to OpenAI. Local imports, raw
measurements and Pod credentials are excluded from the map context. Conversation
history is saved as a native Codex thread in the private `urban-map-chat-history`
volume alongside the Codex sign-in for the verified Solid WebID. Refreshing the page
or signing back in with the same Solid identity reopens the conversation using the
linked account. The header lets the owner move the window on the map or choose
**Disconnect Codex** to remove the saved sign-in. The thread remains available.
After 15 minutes of inactivity the service releases the Codex process and clears
temporary map uploads and tool state. Every private chat request requires a fresh
Solid authorization proof.
