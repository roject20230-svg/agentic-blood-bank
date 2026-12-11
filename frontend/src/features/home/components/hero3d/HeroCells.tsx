/**
 * Hero visual (S-01): the static cell image appears instantly (it is the LCP
 * candidate), then on capable devices the 3D scene (CellsScene) loads after first paint
 * and cross-fades in. Rendering pauses when the hero is off screen or the tab
 * is hidden. Phones / low-end / reduced motion keep the image with a slow float.
 */
import { useEffect, useRef, useState, type ComponentType, type RefObject } from "react";
import { images } from "@/assets/images";
import { Picture } from "@/design-system";
import { cn } from "@/lib/cn";
import { afterFirstPaint, canRender3D } from "./capability";
import type { CellsSceneProps } from "./CellsScene";

/** Whether `ref` is on screen (IntersectionObserver). */
function useInView(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)));
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return inView;
}

/** Whether the tab is visible (Page Visibility API). */
function usePageVisible(): boolean {
  // No `document` in the build-time prerender (src/prerender.tsx): assume visible, like a fresh tab.
  const [visible, setVisible] = useState(() => typeof document === "undefined" || document.visibilityState === "visible");
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

export function HeroCells({ alt }: { alt: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const pageVisible = usePageVisible();
  const [Scene, setScene] = useState<ComponentType<CellsSceneProps> | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!canRender3D()) return undefined;
    let cancelled = false;
    const cancel = afterFirstPaint(() => {
      void import("./CellsScene").then((module) => {
        if (!cancelled) setScene(() => module.default);
      });
    });
    return () => {
      cancelled = true;
      cancel();
    };
  }, []);

  return (
    <div ref={ref} data-active={inView && pageVisible} className="relative flex h-full w-full items-center justify-center">
      <div className={cn("transition-opacity duration-700 ease-out", ready && "opacity-0")} style={{ ["--float-duration" as string]: "14s" }}>
        <Picture
          image={images.cellCluster}
          alt={alt}
          sizes="(min-width: 640px) 291px, 240px"
          priority
          className={cn("w-60 drop-shadow-2xl sm:w-[291px]", !Scene && "animate-float")}
          wrapperClassName="contents"
        />
      </div>
      {/* Soft round mask: cells drifting in or out fade at the edges instead of being cut. */}
      {Scene && (
        <div
          aria-hidden="true"
          className={cn(
            "absolute -inset-[12%] transition-opacity duration-700 ease-out [mask-image:radial-gradient(closest-side,black_68%,transparent)]",
            ready ? "opacity-100" : "opacity-0",
          )}
        >
          <Scene active={inView && pageVisible} onReady={() => setReady(true)} />
        </div>
      )}
    </div>
  );
}
