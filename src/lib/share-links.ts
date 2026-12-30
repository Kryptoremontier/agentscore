/**
 * Links that open another app's own "new post" with a text and a link in it. Plain addresses the person
 * presses: no script, no pixel, nothing is asked of these hosts before that. Pure.
 */

/** X's post intent, as /check has used it since Etap 7. */
export const xPostHref = (text: string, url: string): string => `https://x.com/intent/post?${new URLSearchParams({ text, url })}`

/**
 * Telegram's documented share link: `https://t.me/share/url?url={url}&text={text}`, both URL-encoded
 * (core.telegram.org/widgets/share, "Custom buttons", and core.telegram.org/api/links; read 2026-12-30).
 * Telegram asks which chat, and lets the person change the text before it is sent.
 */
export const telegramHref = (text: string, url: string): string => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
