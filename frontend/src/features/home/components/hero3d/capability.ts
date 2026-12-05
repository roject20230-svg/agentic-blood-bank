/**
 * When to use the WebGL hero, and when to load it.
 * The 3D scene is a nice-to-have: phones, low-memory devices, browsers without
 * WebGL and people who ask for reduced motion keep the static image (gently
 * floating with CSS) so the page stays fast and calm.
 */

/** True when this device should render the 3D cells. */
export function canRender3D(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (window.matchMedia("(max-width: 767px)").matches) return false; // phones
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (memory !== undefined && memory <= 4) return false; // low-end devices
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** The first signs that a visitor is using the page. */
const INTENT_EVENTS = ["pointermove", "pointerdown", "scroll", "keydown", "touchstart"] as const;
/** If nobody interacts, start anyway after this long (the page is quiet by then). */
const FALLBACK_MS = 6000;

/**
 * Run `task` once, well after first paint: after the page has loaded, at the
 * visitor's first interaction (mouse move, scroll, touch, key) or after
 * FALLBACK_MS, whichever comes first, and then only when the main thread is idle.
 * Starting WebGL (parsing three.js, compiling shaders) is a long task; waiting
 * for intent keeps it away from the page's first, busiest seconds. The static
 * image is already on screen, so nothing is waiting for it.
 */
export function afterFirstPaint(task: () => void): () => void {
  let done = false;
  let idleId: number | undefined;
  let timer: number | undefined;
  const removeIntent = () => INTENT_EVENTS.forEach((name) => window.removeEventListener(name, start));
  function start() {
    if (done) return;
    done = true;
    removeIntent();
    window.clearTimeout(timer);
    if (typeof window.requestIdleCallback === "function") idleId = window.requestIdleCallback(task, { timeout: 2000 });
    else timer = window.setTimeout(task, 200); // Safari has no requestIdleCallback
  }
  const arm = () => {
    INTENT_EVENTS.forEach((name) => window.addEventListener(name, start, { once: true, passive: true }));
    timer = window.setTimeout(start, FALLBACK_MS);
  };
  if (document.readyState === "complete") arm();
  else window.addEventListener("load", arm, { once: true });
  return () => {
    done = true;
    window.removeEventListener("load", arm);
    removeIntent();
    if (idleId !== undefined) window.cancelIdleCallback(idleId);
    window.clearTimeout(timer);
  };
}
