/**
 * Etap 14, one question, one place (docs/SITE_MAP.md): the one line under a page's `h1` that says
 * what the page is for. The harness finds it by `data-page-purpose` (one per page, after the `h1`).
 */
export function PagePurpose({ children, className = 'mt-1 text-sm text-[#7A838D]' }: { children: React.ReactNode; className?: string }) {
  return <p className={className} data-page-purpose>{children}</p>
}
