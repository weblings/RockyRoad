# Engine — dev environment and debugging setup

Id: lesson-engine-dev-environment

Windows/dev-server/debugging technique, independent of any particular screen or API. See
[`INDEX.md`](INDEX.md) for the full engine map.

---

## XRProto: `/@fs/` cross-drive paths fail on Windows
Tags: vite, windows, fs, cross-drive, fetch
Applies-when: fetching files via /@fs/ or serving songs from another drive

**Symptom:** `fetch('/@fs/C:/...')` returns HTTP 200 with `text/html` (Vite's SPA fallback) instead of the actual file. The JSON parse fails with `Unexpected token '<'`.

**Root cause:** Vite's `/@fs/` handler breaks when the project is on one drive (e.g. `D:`) and the target file is on a different drive (e.g. `C:`). Path resolution strips the leading `/` and gets confused across drive letters. Adding the path to `server.fs.allow` does not fix it.

**Fix:** Copy test song files into `XRProto/public/songs/<song-name>/` and use a plain `/songs/<song-name>/` URL. No `/@fs/` needed.

**When `/@fs/` is appropriate:** Referencing files outside the project root on the **same drive** — e.g. the DLC song library on `D:` from a project also on `D:`. Once the full song library browser is wired up, songs will be read from their real location; that path should stay on the same drive or be served through a dedicated mechanism.

---

## IWSDK device mode: IWER "Enter XR" button is absent
Tags: iwsdk, iwer, device-mode, launch-xr
Applies-when: running npm run dev:device and there's no Enter XR button

**Symptom:** Running `npm run dev:device` (real hardware mode) — no "Enter XR" button appears in the browser.

**Root cause:** `--mode device` skips the `iwsdkDev` Vite plugin entirely, so IWER's overlay isn't injected.

**Fix:** Add a `V` keydown handler calling `world.launchXR()` as a keyboard shortcut for device mode. Already wired in `XRProto/src/index.ts`.

---

## Debugging JS console from Quest Browser on PC
Tags: quest, debugging, console, adb, chrome-inspect
Applies-when: needing console output from the app on a Quest headset

**Problem:** `console.log` output from a WebXR app running in Meta Quest Browser is not accessible — no DevTools on-device and the Quest can't inspect itself.

**Preferred solution — in-scene debug console:** flip `DEBUG_CONSOLE_ENABLED` to `true` near the
top of `src/xr/index.ts`. This monkey-patches `console.log`/`warn`/`error` and
`window.onerror`/`unhandledrejection` to also draw each line onto a `CanvasTexture` plane in the
scene, readable directly in-headset. No USB/ADB, no external dependency, works every time. Flip it
back to `false` when done — it's off by default.

**Alternative — chrome://inspect, often unreliable:** connect the Quest via USB with ADB enabled
(Settings → Developer Mode), then:

```powershell
# 1. Forward the Chrome DevTools port
& "<path-to-adb>" forward tcp:9222 localabstract:chrome_devtools_remote

# 2. Open in Chrome on PC
chrome://inspect
```

The app tab appears in the list. Click **inspect** for full DevTools — console, network,
breakpoints. Has repeatedly proven unreliable in this project (hence the in-scene console above
being built and preferred) — try it only if the in-scene console itself isn't an option.

**ADB path on this machine (Andrew's PC):**
`C:\Program Files\Unity\Hub\Editor\6000.0.30f1\Editor\Data\PlaybackEngines\AndroidPlayer\SDK\platform-tools\adb.exe`

**Note:** `adb logcat -s chromium` shows XR session lifecycle events but NOT `console.log` output from JS.

---

## Console errors need special-casing for `Error` objects, or the real reason gets swallowed
Tags: logging, errors, json-stringify, console
Applies-when: writing custom console mirroring or logging code

**Symptom:** The `CanvasTexture` fallback console above showed `[PanelUISystem] Error loading panel for entity 9: {}` — the actual error message was gone, just empty braces.

**Root cause:** `console.error('...', someError)` passes the `Error` object as a second arg.
`JSON.stringify(error)` on a plain `Error` produces `"{}"` — `message`/`stack` aren't enumerable
own properties, so they're dropped.

**Fix:** Any custom console-mirroring/logging code needs an explicit case for `instanceof Error`
(e.g. `` `${err.name}: ${err.message}` ``) before falling back to `JSON.stringify`.

---

## `verbatimModuleSyntax` requires `import type` for every type-only import
Tags: typescript, imports, verbatimModuleSyntax
Applies-when: a TS1484 type-only import error

**Symptom:** `error TS1484: 'AssetManifest' is a type and must be imported using a type-only import when 'verbatimModuleSyntax' is enabled.`

**Root cause:** `verbatimModuleSyntax` requires that any symbol used only as a type in the current file be imported with `import type` or `import { type X }`. Importing it as a value triggers an error even if it happens to be erased at runtime.

**Fix:** Use `import { type AssetManifest, ... }` (inline `type` keyword per symbol) or `import type { ... }` for the whole import. Watch for this any time you import an interface or type alias from a module that also exports values.

---

## `_` prefix does not suppress `noUnusedLocals` for private class members
Tags: typescript, noUnusedLocals, private-members
Applies-when: a TS6133 unused-member error on a private field or method

**Symptom:** `error TS6133: '_connectOpen' is declared but its value is never read.` — renaming a private field or method to `_foo` still triggers the error.

**Root cause:** TypeScript's `noUnusedLocals` only treats the underscore prefix as a suppression signal for **function parameters** (e.g. `(_unused: string) => {}`). For private class fields and private methods, the prefix is ignored — they must actually be used or deleted.

**Fix:** Delete dormant private members rather than trying to suppress the warning. If the code is worth keeping for future use, move it to a comment or a separate utility file that isn't compiled into the project.

---

## Vite two-entry build: both HTML files must be in `rollupOptions.input`
Tags: vite, rollup, entry-points, html
Applies-when: adding or serving a second HTML entry point

**Symptom:** Navigating to `xr.html` returns Vite's SPA fallback (200 with `text/html` index.html content) instead of the XR page.

**Root cause:** Vite only serves pages listed in `rollupOptions.input` as distinct entry points. An HTML file in the project root is not automatically served as a page.

**Fix:**
```ts
rollupOptions: {
    input: {
        desktop: "desktop.html",
        xr:      "xr.html",
    },
},
```
Script tags inside each HTML must use absolute paths from project root: `src="/src/xr/index.ts"`, not relative.

---

## Bare port 8081 returns nothing without an `index.html`
Tags: vite, index-html, entry-points, dev-server
Applies-when: the dev server's root URL shows a blank 404

**Symptom:** Navigating to `https://localhost:8081` shows a blank 404. Users expect the app to open.

**Root cause:** Two entry points (`desktop.html`, `xr.html`) but no root `index.html`. Vite doesn't auto-redirect bare `/` requests to a named entry.

**Fix:** Add a minimal `index.html` at the project root with `<meta http-equiv="refresh" content="0;url=desktop.html" />`.

---

## Vite proxy makes the song server plain HTTP (no TLS needed in dev)
Tags: vite, proxy, song-server, tls, cors
Applies-when: connecting the app to the local song server in dev

**Pattern:** Add to `vite.config.ts`:
```ts
proxy: {
    '/remote-songs': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/remote-songs/, ''),
    },
}
```
The browser (including Quest via Quest Link) hits `https://localhost:8081/remote-songs/manifest.json`. Vite proxies it to the plain HTTP song server. The song server needs no TLS cert and no CORS headers in this mode (same-origin from the browser's perspective). Enter `http://localhost:8081/remote-songs` as the Library URL in the app.

---

## Import paths: no `.js` extensions, `../shared/` prefix for cross-mode imports
Tags: imports, vite, module-resolution, shared
Applies-when: a module-not-found error, or porting code with .js import extensions

**Symptom:** Module not found errors at dev-server startup.

**Root cause:** Porting code that used `.js` extensions on imports (Node16 ESM style) into a Vite project — Vite's bundler resolves `.ts` files directly, so `.js` suffixes on cross-file imports are not needed and cause resolution failures when the file is `.ts`.

**Fix:** Remove all `.js` extensions from imports. Mode-local imports stay `./Foo`, shared imports become `../shared/Foo`.

---

## `base: "./"` doesn't rewrite hardcoded absolute-root paths in runtime strings
Tags: vite, base-url, github-pages, deploy, paths
Applies-when: deploying under a subpath or adding a hardcoded absolute path in runtime code

**Symptom:** Deployed to GitHub Pages under `/RockyRoad/` (a project subpath, not domain root) — album art, the UI atlas texture, uikit panel configs, and several icons all silently 404'd, even though `vite.config.ts` already has `base: "./"`.

**Root cause:** `base` only rewrites asset references Vite's own HTML/module-graph processing actually sees — `<script src>`, `<link href>`, imported assets. It has no way to find (and can't rewrite) a plain string like `'/UISheet0.png'` or `'/ui/library.json'` sitting in a `.ts` file, used later at runtime via `fetch()`/`.src =`/a component's `config:` prop. Those resolve against whatever origin the page is served from, ignoring `base` entirely.

**Fix:** Any such hardcoded absolute-root path needs manual prefixing: `` `${import.meta.env.BASE_URL}UISheet0.png` `` instead of `'/UISheet0.png'`. Found ~15 call sites across `desktop/main.ts`, `xr/index.ts`, `desktop/SongLibraryScreen.ts`, `desktop/Dropdown.ts`, and `shared/SongSource.ts`'s `BakedSource` — grep the whole `src/` tree for `'/[A-Za-z]` when setting up a non-root deployment target, not just the files you expect to be affected.

---

## Quest Link runs the desktop browser, so headset-specific behavior needs standalone Quest Browser
Tags: quest, quest-link, standalone, microphone, dev-server
Applies-when: testing mic, permissions or other device behavior on a real headset

**Symptom:** Under Quest Link, the page runs in desktop Chrome on the PC, so the mic, device list and permission prompts are the PC's, not the headset's.

**Fix:** Run `npm run dev:device` (no IWER emulator) and open `https://<PC-LAN-IP>:8081/xr.html` in the standalone Quest Browser on the same wifi. Proceed past the mkcert certificate warning and allow port 8081 through the Windows firewall if needed.

---

## The dev server can receive headset logs and raw audio over the same LAN origin
Tags: quest, debugging, vite-plugin, logging, audio-capture
Applies-when: a headset-only problem needs more data than a person can read off the screen

**Symptom:** Reading values off the in-headset console and retyping them does not scale to per-frame detector output or raw audio.

**Fix:** `tools/debugLogPlugin.ts` adds `POST /__debug/log` (JSON lines to `.debug/<session>.jsonl`) and `POST /__debug/audio` (Int16 PCM saved as a playable `.wav`). `shared/DebugLog.ts` batches lines once a second and is a no-op outside `import.meta.env.DEV` and for any feature not listed in its `DEBUG_FEATURES` constant (empty by default, so add e.g. `'tuner'` or `'tuner-frames'` while investigating). The tuner logs every frame and records up to 90 s of raw mic per visit. Give each capture a unique name, or a later upload overwrites it. Replay `.wav` files offline against detector variants instead of going back into the headset.

---

## Dev-only toggles go in env vars and a git-ignored .env.local, not consts edited and reverted
Tags: vite, env, debug, dev-toggle, headset
Applies-when: adding a temporary debug flag or test fixture that has to reach a headset

A const flag needs editing and reverting around every commit, and a URL param is awkward to type in a
headset browser. `VITE_DEBUG` (comma list of features in `DebugLog.ts`) and `VITE_FAKE_SONGS=N` read from
`import.meta.env`, so a git-ignored `.env.local` (restart the dev server) reaches every client, and
`?debug=` / `?fakeSongs=` override per page. Keep each behind `import.meta.env.DEV` and grep `dist/` after a
build to confirm none of it ships. See `Setup.md`.

---

## `erasableSyntaxOnly` rejects constructor parameter properties
Tags: typescript, tsconfig, erasableSyntaxOnly, constructor
Applies-when: writing `constructor(private x: T)` in a new class

`tsc` fails with TS1294 on `private`/`readonly` parameter properties because the project enables `erasableSyntaxOnly`.

**How to apply:** declare the fields on the class and assign them in the constructor body, as the existing screens do.

---

## Drive the dev server with Playwright over https and patch fixtures at the route
Tags: playwright, vite, mkcert, measurement, fake-songs
Applies-when: measuring or screenshotting a built desktop screen in a real browser

The dev server serves https (mkcert), so use `ignoreHTTPSErrors` and Playwright's `channel: 'chrome'`. Fake mic needs
`--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`, and a `navigator.permissions.query` init script fakes
prompt or denied. `VITE_FAKE_SONGS` parts carry no `tuningOffsets`, so guitar Setup and Tune stay hidden. Rewrite the served
`src/shared/SongSource.ts` with `page.route` instead of editing it. The `/manifest.json` 500 in the console is the missing song server.

---

## `npm test` runs `tsx --test`, and vitest fails every suite here
Tags: tests, tsx, vitest, node-test
Applies-when: running or adding tests in `tests/`

Tests use `node:test` through `tsx --test tests/*.test.ts`. Running `vitest` reports every file as a failed suite with "no tests",
from either drive-letter case, so the failure says nothing about the code.

**How to apply:** run `npm test`. Use vitest only if a package adds it, and check `package.json` scripts first.

---

## The dev MCP tools expect Vite on port 5199, not the project's 8081
Tags: iwsdk, mcp, vite, port, emulator
Applies-when: using `browser_screenshot`, `xr_*` or `ecs_*` tools to check a panel in the dev emulator

With `npx vite` serving on 8081, every `mcp__iwsdk-dev-mcp__*` call failed with "Failed to connect to Vite dev server on port 5199", so the XR Setup fit line could not be measured. The headless browser and the MCP websocket did connect, only the tool-side port differed.

**How to apply:** before promising an emulator measurement, run one screenshot call. If it reports 5199, fix the MCP port or use a Playwright script (see the Playwright entry above) instead of retrying.

---

## An agent session cannot enter the emulator's XR session
Tags: iwsdk, mcp, emulator, xr-session, enter-vr
Applies-when: planning to screenshot an XR panel (Setup, Song, tuner) in the dev emulator from an agent session

On port 8081 `browser_screenshot` and `browser_reload_page` worked and showed the desktop library, but `xr_accept_session` failed with "No session has been offered". Entering VR needs the page's Enter VR click or the V key, and no MCP tool sends either, so no XR panel could be reached or measured.

**How to apply:** before promising a fit measurement, check whether a click or key tool exists. If not, ask the user to enter VR and open the panel, or drive the page with a Playwright script that clicks Enter VR.

---

## `tsc` and `npm test` never touch `.uikitml`, so a bad panel edit passes both
Tags: uikitml, vite, compile, verification, outDir
Applies-when: editing `ui/*.uikitml` when the emulator is unavailable

`npx tsc --noEmit` and `npm test` passed after a `setup.uikitml` edit while saying nothing about the markup. The panels compile only inside the Vite plugin, which logs "N compiled, M failed" and writes `public/ui/*.json` (gitignored).

**How to apply:** run `npx vite build --outDir <scratch dir>` and read the "compiled, failed" line, then grep the new `public/ui/<name>.json` for bare `"padding"`, `"margin"` and `"gap"`. This proves the file compiles, not that it fits or renders.

