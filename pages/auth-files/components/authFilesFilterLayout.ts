/**
 * Layout tokens for the auth-files filter row.
 *
 * They live here rather than inside AuthFilesFilesTab.tsx because that file is
 * already past the repository's size ratchet: the tab may only shrink, and
 * keeping presentation constants next to the component pushed it back over.
 */

export const FILTER_LABEL_CLASS =
  "truncate text-xs font-medium text-slate-600 dark:text-white/65";

export const FILTER_FIELD_CLASS = "min-w-0 space-y-2";

// Column count has to track the number of fields actually rendered. A fixed
// five-column track left an empty trailing cell whenever the tag filter was
// absent, so the filter row stopped short while the action row below still ran
// to the right edge — the two never lined up. Search keeps the last track in
// both shapes so the row always ends flush.
export const FILTER_GRID_BASE =
  "grid min-w-0 grid-cols-1 items-end gap-x-5 gap-y-3 sm:grid-cols-2";

export const FILTER_GRID_WITH_TAGS =
  "xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(18rem,1.5fr)]";

export const FILTER_GRID_WITHOUT_TAGS =
  "xl:grid-cols-[repeat(3,minmax(0,1fr))_minmax(18rem,1.5fr)]";