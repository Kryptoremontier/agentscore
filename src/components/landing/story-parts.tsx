/**
 * The landing's shared parts (Etap 8b): the mono eyebrow with its small accent square, the accent
 * block for a headline's one key word, and the section frame. Server components — no JavaScript.
 *
 * Our type and colours (Etap 6b): Inter Tight at its heaviest for the uppercase display, JetBrains
 * Mono for eyebrows, the amber accent. Uppercase is CSS, so the words stay words for a screen reader.
 */

/** "■ HOW IT WORKS" — mono, uppercase, the square in the accent. */
export function StoryEyebrow({ section, children }: { section?: { label: string }; children?: React.ReactNode }) {
  return (
    <p className="eyebrow inline-flex items-center gap-2 text-[#B5BDC6]" data-testid="story-eyebrow">
      <span aria-hidden className="inline-block w-2 h-2 bg-accent flex-shrink-0" />
      {section ? section.label : children}
    </p>
  )
}

/**
 * The one key word of a headline on a solid accent block (once per section at most).
 *
 * The block is as tall as the capitals with a little air, never the font's whole box: an inline background is the font's
 * ascent plus descent (1.21 em in Inter Tight), and with a line height of 0.95 it lay over the line above it (Etap 19 A).
 * Inter Tight's baseline is 0.97 em under the top of that box and a capital is 0.73 em tall, so the block runs
 * from 0.16 em to 1.05 em: 0.89 em, less than a line.
 */
const ACCENT_FILL = { background: 'linear-gradient(to bottom, transparent 0.16em, rgb(var(--accent)) 0.16em, rgb(var(--accent)) 1.05em, transparent 1.05em)' }

export function AccentBlock({ children }: { children: React.ReactNode }) {
  return (
    <span style={ACCENT_FILL} className="text-[#0B0C0F] px-[0.14em] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]" data-testid="accent-block">
      {children}
    </span>
  )
}

/** The display headline: Inter Tight, heaviest weight, uppercase, tight. */
export const DISPLAY = 'font-display font-black uppercase tracking-[-0.035em] leading-[0.95] text-white [text-wrap:balance]'

/**
 * A section: its eyebrow, its heading, its content. `id` is the anchor and the harness's handle.
 * `inside`: it stands in another page's column (/how, /docs), so it brings no width, no ground and smaller type.
 */
export function StorySection({ id, section, heading, children, className = '', inside = false }: {
  id: string
  section: { label: string }
  inside?: boolean
  heading?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  if (inside) {
    return (
      <section id={id} data-section={id} className="scroll-mt-24">
        <StoryEyebrow section={section} />
        {heading && <h2 className={`mt-3 text-2xl sm:text-3xl ${DISPLAY}`}>{heading}</h2>}
        <div className="mt-6">{children}</div>
      </section>
    )
  }
  return (
    <section id={id} data-section={id} className={`relative scroll-mt-20 py-16 sm:py-24 ${className}`}>
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <StoryEyebrow section={section} />
        {heading && <h2 className={`mt-4 text-3xl sm:text-5xl ${DISPLAY}`}>{heading}</h2>}
        <div className="mt-8 sm:mt-12">{children}</div>
      </div>
    </section>
  )
}

/** Our dark glass — never an off-white card. */
export const GLASS = 'rounded-2xl border border-white/10 bg-[#111318]/85 backdrop-blur-md'
