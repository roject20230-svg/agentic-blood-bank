/**
 * LazySection: keeps a below-the-fold section out of the first paint.
 * Renders an empty placeholder (with a minimum height, so the page does not
 * jump much) until the visitor scrolls within ~600px of it; only then does the
 * React.lazy chunk download and render. Pass a component created with
 * React.lazy at module level.
 */
import { Suspense, type ComponentType, type LazyExoticComponent } from "react";
import { useNearViewport } from "./useInView";

interface LazySectionProps {
  component: LazyExoticComponent<ComponentType>;
  /** Placeholder height (Tailwind class), close to the real section's height. */
  placeholderClassName?: string;
}

export function LazySection({ component: Component, placeholderClassName = "min-h-[32rem]" }: LazySectionProps) {
  const [ref, near] = useNearViewport<HTMLDivElement>();
  const placeholder = <div aria-hidden="true" className={placeholderClassName} />;
  return (
    <div ref={ref}>
      {near ? (
        <Suspense fallback={placeholder}>
          <Component />
        </Suspense>
      ) : (
        placeholder
      )}
    </div>
  );
}
