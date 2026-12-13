/**
 * Backing's colours (Etap 12g, the owner's decision). Green and red mean only the two sides of a statement:
 * Trust and Against (`SIDE_COLOR` in `people-block.ts`). Backing (support and oppose on an agent's own vault)
 * is capital, not a side and not a rating, so it is drawn neutral: two greys told apart by shade and by their
 * plain labels, on dark glass with the amber hairline.
 */

/** The two parts of a backing bar or dot: support light, oppose dark. Neither is green or red. */
export const BACKING_SHADE = { support: '#C9CFD6', oppose: '#5B636C' } as const

/** A small backing label ("Support", "Oppose", "↑ 2 Support"): neutral glass, amber hairline, muted text. */
export const BACKING_CHIP = 'bg-white/[0.04] border border-[#C8963C]/20 text-[#B5BDC6]'

/** A backing amount, an icon or a line on a backing row: muted, whatever its sign. */
export const BACKING_INK = '#B5BDC6'
