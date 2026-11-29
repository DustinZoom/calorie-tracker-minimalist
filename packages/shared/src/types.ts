/** Fields every synced item has. */
export interface SyncFields {
  /** UUID made on the device, so items created offline already have an ID. */
  id: string;
  /** UTC time of the last change, e.g. "2026-11-29T03:15:00.000Z". */
  updatedAt: string;
  /** UTC time it was deleted, or null if it still exists (soft delete). */
  deletedAt: string | null;
}

export interface Macros {
  calories: number;
  /** Grams. */
  protein: number;
  /** Grams. */
  carbs: number;
  /** Grams. */
  fat: number;
}

export interface Category extends SyncFields {
  name: string;
}

/** A saved food. Macros are per serving. */
export interface PresetFood extends SyncFields, Macros {
  name: string;
  /** null means uncategorized. */
  categoryId: string | null;
}

/**
 * A food logged on a day. Macros are per serving, so totals multiply by quantity.
 * They are copied in when logged, so editing a preset never changes past days.
 */
export interface Entry extends SyncFields, Macros {
  name: string;
  quantity: number;
  /** null means uncategorized. */
  categoryId: string | null;
  /** Local calendar day it counts towards, "YYYY-MM-DD". */
  date: string;
  /** UTC time it was logged, used to show the time of day. */
  loggedAt: string;
}

/** Daily targets. A day uses the latest goal whose effectiveFrom is on or before it. */
export interface Goal extends SyncFields, Macros {
  /** Local calendar day, "YYYY-MM-DD". */
  effectiveFrom: string;
}
