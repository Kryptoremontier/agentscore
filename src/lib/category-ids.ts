/**
 * The twelve category ids (Etap 14c), on their own so that the seed list (lib/seed-items.ts) can name
 * its own label for each seed (Etap 14d) without importing the category's reader or its rule.
 * Names only: no words, no rule, no I/O. The order and the rule live in lib/item-category.ts.
 */
export type CategoryId =
  | 'coding' | 'data' | 'web' | 'search' | 'files' | 'communication'
  | 'productivity' | 'payments' | 'crypto' | 'cloud' | 'security' | 'media'
