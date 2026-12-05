/** Shape of the privacy policy text (one file per language). */
export interface PolicySection {
  /** Anchor id, the same in both languages so links survive the language switch. */
  id: string;
  title: string;
  paragraphs: readonly string[];
  bullets?: readonly string[];
}

export interface PolicyContent {
  /** ISO date of the last change. */
  updated: string;
  sections: readonly PolicySection[];
}
