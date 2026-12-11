/**
 * Vitest setup, run before every test file (see `test.setupFiles` in vite.config.ts).
 *
 * Why: Node 25+ ships its own experimental `localStorage` / `sessionStorage` on
 * `globalThis`. Without `--localstorage-file` that getter returns `undefined`, and
 * because the global already exists Vitest does not replace it with jsdom's, so
 * screen tests fail with "Cannot read properties of undefined (reading 'setItem')".
 * On Node 22 the jsdom storage is already in place and nothing changes here.
 *
 * Fix: in a jsdom test file, point both globals at jsdom's own Web Storage (the real
 * browser-like implementation). Tests running in the plain Node environment are left alone.
 * Application code is not touched.
 */
type JsdomGlobal = { jsdom?: { window: Window } };

const dom = (globalThis as JsdomGlobal).jsdom;

if (dom) {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    const storage = dom.window[name];
    if (globalThis[name] !== storage) {
      Object.defineProperty(globalThis, name, { value: storage, configurable: true, writable: true });
    }
  }
}
