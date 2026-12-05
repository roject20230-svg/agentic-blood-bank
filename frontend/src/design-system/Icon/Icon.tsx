/**
 * Icon: renders one named SVG icon in the current text color.
 *
 * Decorative by default (`aria-hidden`). Pass `label` when the icon is the only
 * content of a control, so screen readers announce it.
 */
import { cn } from "@/lib/cn";
import { ICON_PATHS, type IconName } from "./paths";

/** Icons whose meaning depends on reading direction. */
const DIRECTIONAL_ICONS: ReadonlySet<IconName> = new Set<IconName>(["arrow-right", "arrow-left"]);

export interface IconProps {
  name: IconName;
  /** Pixel size of the square icon (default 20). */
  size?: number;
  className?: string;
  /** Accessible name; omit for decorative icons. */
  label?: string;
  /**
   * Mirror horizontally in RTL. Defaults to true for directional icons (arrows),
   * because "forward" points left in Arabic; false for everything else.
   */
  flipInRtl?: boolean;
}

/** Draw an icon from the shared icon set. */
export function Icon({ name, size = 20, className, label, flipInRtl = DIRECTIONAL_ICONS.has(name) }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("shrink-0", flipInRtl && "rtl:-scale-x-100", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}
