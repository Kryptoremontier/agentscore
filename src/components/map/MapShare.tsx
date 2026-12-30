'use client'

/**
 * "Share" under the map's picture (2026-12-30). On a phone the system's own share sheet, with the tall
 * picture, one sentence and the link; it holds every app the person has. Where the browser takes no
 * picture: the sentence and the link. On a computer, and on a phone with no sheet, a small menu of plain
 * links and copies: no script and no pixel of anybody's, and nothing is asked of X or Telegram before the
 * person presses. The sentence is a fact of this map (lib/map-post.ts) and the person's to change.
 *
 * Counted: which way was pressed, a number and a day (lib/map-asks.ts). Not which map, not who.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Copy, Download, ExternalLink, Share2, X } from 'lucide-react'
import { CopyButton } from '@/components/shared/CopyButton'
import { tellShared } from '@/lib/map-client'
import type { MapPost } from '@/lib/map-post'
import { telegramHref, xPostHref } from '@/lib/share-links'
import { MAP_POST } from '@/lib/people-copy'

/** How long the picture is waited for after the press: a browser opens its sheet only soon after a tap. */
const PICTURE_WAIT_MS = 3_000
/** The button is in sight this long before a phone fetches the picture for its sheet. */
const SETTLED_MS = 700

const isPhone = () => window.matchMedia('(pointer: coarse)').matches && typeof navigator.share === 'function'
/** Does this browser's sheet take a picture at all? */
const takesPictures = () => {
  try { return typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([new Uint8Array(1)], 'map.png', { type: 'image/png' })] }) } catch { return false }
}
const pictureOf = (post: MapPost): Promise<File | null> => fetch(post.tall)
  .then(async (res) => (res.ok && res.headers.get('content-type') === 'image/png' ? new File([await res.blob()], post.file, { type: 'image/png' }) : null))
  .catch(() => null)

export function MapShare({ post, label = MAP_POST.button, children, testId = 'map-share-open' }: {
  post: MapPost
  label?: string
  /** What stands on the button's left: the question under the picture. */
  children?: ReactNode
  testId?: string
}) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<'idle' | 'drawing' | 'ready'>('idle')
  const [text, setText] = useState(post.text)
  const [changed, setChanged] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const picture = useRef<{ of: string; file: Promise<File | null>; done: File | null | undefined } | null>(null)
  // The people on the map may be read again while this is open: the sentence follows, unless the person has changed it.
  useEffect(() => { if (!changed) setText(post.text) }, [post.text, changed])
  useEffect(() => { setOpen(false); setChanged(false); setState('idle') }, [post.url])

  /** The picture of this map as it is now, asked for once. */
  const key = `${post.tall} ${post.text}`
  const load = () => {
    if (picture.current?.of !== key) {
      const mine = { of: key, file: pictureOf(post), done: undefined as File | null | undefined }
      void mine.file.then((f) => { mine.done = f })
      picture.current = mine
    }
    return picture.current
  }
  useEffect(() => {
    const el = button.current
    if (!el || !isPhone() || !takesPictures()) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const seen = new IntersectionObserver(([e]) => { clearTimeout(timer); if (e.isIntersecting) timer = setTimeout(load, SETTLED_MS) })
    seen.observe(el)
    return () => { seen.disconnect(); clearTimeout(timer) }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `load` is this key's
  }, [key])

  const sheet = async () => {
    let file: File | null = null
    if (takesPictures()) {
      const it = load()
      if (it.done === undefined) {
        setState('drawing')
        file = await Promise.race([it.file, new Promise<null>((r) => setTimeout(() => r(null), PICTURE_WAIT_MS))])
      } else file = it.done
    }
    // With a picture the link goes into the text: a second item in the sheet would be a second message in some apps.
    const withPicture: ShareData | null = file ? { files: [file], text: `${post.text}\n${post.url}` } : null
    try {
      await navigator.share(withPicture && navigator.canShare(withPicture) ? withPicture : { text: post.text, url: post.url })
      setState('idle')
    } catch (err) {
      const why = err instanceof Error ? err.name : ''
      // The person closed the sheet; or the picture took so long that the browser wants another tap; or there is no sheet after all.
      if (why === 'AbortError') setState('idle')
      else if (why === 'NotAllowedError' && state !== 'ready') setState('ready')
      else { setState('idle'); setOpen(true) }
    }
  }
  const press = () => {
    if (state === 'drawing') return
    if (!isPhone()) { setOpen((o) => !o); return }
    if (state === 'idle') tellShared('sheet') // the second tap of one share is not a second share
    void sheet()
  }
  useEffect(() => {
    if (!open) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    menu.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'instant' : 'smooth' })
  }, [open])
  const close = () => { setOpen(false); button.current?.focus({ preventScroll: true }) }

  const row = 'btn-secondary h-11 w-full justify-start gap-2 whitespace-nowrap px-2.5 text-left text-[13px] sm:gap-2.5 sm:px-3.5 sm:text-sm'
  return (
    <div data-testid="map-share">
      <div className={children ? 'flex items-start justify-between gap-3' : 'flex justify-center'}>
        {children && <div className="min-w-0 flex-1">{children}</div>}
        <button
          ref={button} type="button" onClick={press} aria-expanded={open} aria-busy={state === 'drawing'} data-testid={testId}
          className="btn-secondary h-11 flex-shrink-0 gap-2 px-4"
        >
          <Share2 aria-hidden className="h-4 w-4" />
          <span aria-live="polite">{state === 'drawing' ? MAP_POST.drawing : state === 'ready' ? MAP_POST.ready : label}</span>
        </button>
      </div>
      {open && (
        <div
          ref={menu} role="group" aria-label={label} data-testid="map-share-menu"
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}
          className="mt-3 max-w-md scroll-mb-[calc(var(--bottom-nav-height)+12px)] scroll-mt-20 rounded-2xl border border-[#C8963C]/25 bg-[#111318] p-3.5 text-left"
        >
          <div className="flex items-start justify-between gap-2">
            <label htmlFor={`${testId}-text`} className="text-sm text-[#B5BDC6]"><span className="sr-only">{MAP_POST.textLabel}. </span>{MAP_POST.text}</label>
            <button type="button" onClick={close} aria-label={MAP_POST.close} className="-mr-2 -mt-2 flex h-11 w-11 flex-shrink-0 items-center justify-center text-[#7A838D] hover:text-white"><X aria-hidden className="h-4 w-4" /></button>
          </div>
          <textarea
            id={`${testId}-text`} value={text} onChange={(e) => { setText(e.target.value); setChanged(true) }} rows={3} data-testid="map-share-words"
            className="block w-full resize-none rounded-sm border border-white/15 bg-[#0D0F13] p-2.5 text-base leading-snug text-white focus:border-accent/70 focus:outline-none"
          />
          <p className="mt-1.5 text-xs text-[#7A838D] break-all" data-testid="map-share-url">{post.url}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href={xPostHref(text, post.url)} target="_blank" rel="noopener noreferrer" onClick={() => tellShared('x')} className={row} data-testid="map-share-x"><ExternalLink aria-hidden className="h-4 w-4 flex-shrink-0" />{MAP_POST.x}</a>
            <a href={telegramHref(text, post.url)} target="_blank" rel="noopener noreferrer" onClick={() => tellShared('telegram')} className={row} data-testid="map-share-telegram"><ExternalLink aria-hidden className="h-4 w-4 flex-shrink-0" />{MAP_POST.telegram}</a>
            <CopyButton text={`${text}\n${post.url}`} label={MAP_POST.discord} copied={MAP_POST.copied} refused={MAP_POST.copyRefused} onPress={() => tellShared('discord')} icon={<Copy aria-hidden className="h-4 w-4 flex-shrink-0" />} className={row} testId="map-share-discord" />
            <CopyButton text={post.url} label={MAP_POST.link} copied={MAP_POST.copied} refused={MAP_POST.copyRefused} onPress={() => tellShared('link')} icon={<Copy aria-hidden className="h-4 w-4 flex-shrink-0" />} className={row} testId="map-share-copy-link" />
            <SavePicture post={post} className={`${row} col-span-2`} />
          </div>
        </div>
      )}
    </div>
  )
}

/** The picture as a file: the tall one on a phone, the wide one on a computer. */
function SavePicture({ post, className }: { post: MapPost; className: string }) {
  const [tall, setTall] = useState(false)
  useEffect(() => { setTall(window.matchMedia('(pointer: coarse)').matches) }, [])
  return <a href={tall ? post.tall : post.wide} download={post.file} onClick={() => tellShared('picture')} className={className} data-testid="map-share-picture"><Download aria-hidden className="h-4 w-4 flex-shrink-0" />{MAP_POST.picture}</a>
}
