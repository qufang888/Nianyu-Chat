// Guide structured-content types (shared by all guideContent.<lang>.ts files).
//
// The in-app guide (GuideView) is fully i18n-ized: every language lives in its
// own data module under src/guide/. The renderer in GuideView maps these
// blocks to JSX; inline markup supports **bold** and `inline code` only.
//
// Sync convention: guideContent.zh.ts mirrors 《使用说明.md》 (root doc is the
// authoritative source). All other languages are translations of zh.

/** A list item: plain text, or text plus a one-level nested sub-list. */
export type GuideListItem = string | { text: string; sub: string[] };

/** Body block types supported by the guide renderer. */
export type GuideBlock =
  | { type: 'p'; text: string }
  | { type: 'h'; text: string } // sub-heading paragraph (bold, small top margin)
  | { type: 'ul'; items: GuideListItem[] }
  | { type: 'ol'; items: GuideListItem[] }
  | { type: 'diagnosis' }; // embedded ErrorDiagnosisGuide component

/** One guide section: stable id (used for anchors), localized title/kw/body. */
export interface GuideSectionData {
  id: string;
  title: string;
  /** Search keywords in this language (feed fuzzySearch/rankCandidates). */
  kw: string[];
  body: GuideBlock[];
}

/** Dialog chrome + sections for one language. */
export interface GuideContent {
  /** Modal title, e.g. 「念语使用指南」 / "Nianyu User Guide". */
  metaTitle: string;
  /** Search input placeholder. */
  searchPlaceholder: string;
  /** Close button label. */
  closeLabel: string;
  sections: GuideSectionData[];
}
