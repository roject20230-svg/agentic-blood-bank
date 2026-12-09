/**
 * Shape of a responsive raster image in the generated manifest (images.ts).
 * `width`/`height` are the intrinsic size of the largest version: <Picture>
 * uses them for the aspect ratio so the page never jumps while images load.
 */
export interface ImageSource {
  src: string;
  /** Pixel width of this file (for srcset "320w"). */
  width: number;
}

export interface ResponsiveImage {
  width: number;
  height: number;
  avif: readonly ImageSource[];
  webp: readonly ImageSource[];
  png: readonly ImageSource[];
}
