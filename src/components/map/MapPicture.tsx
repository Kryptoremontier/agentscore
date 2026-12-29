'use client'

/**
 * The map's picture on the page (Etap 16): lib/map-scene.ts on a canvas. It is hidden from screen
 * readers: the list under it says everything it shows, and works with a keyboard.
 */

import { useEffect, useRef } from 'react'
import { createScene, type Scene, type SceneData } from '@/lib/map-scene'

export function MapPicture({ data, onPick, onFirstFrame, className = 'relative min-h-[250px]' }: { data: SceneData; onPick: (id: string) => void; onFirstFrame?: () => void; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<Scene | null>(null)
  const latest = useRef({ data, onPick, onFirstFrame })
  latest.current = { data, onPick, onFirstFrame }

  useEffect(() => {
    let cancelled = false
    const el = canvas.current
    if (!el) return
    const s = createScene(el, (id) => latest.current.onPick(id), () => latest.current.onFirstFrame?.())
    scene.current = s
    s.set(latest.current.data)
    // The names are measured in Inter: placed again once it is there.
    document.fonts?.ready.then(() => { if (!cancelled) s.set({ ...latest.current.data, tools: [...latest.current.data.tools] }) }).catch(() => {})
    const watcher = new ResizeObserver(() => s.resize())
    if (el.parentElement) watcher.observe(el.parentElement)
    // The harness reads where a node stands, and whether anything is being drawn.
    ;(el as HTMLCanvasElement & { mapLook?: Scene['look'] }).mapLook = s.look
    return () => { cancelled = true; watcher.disconnect(); s.destroy(); scene.current = null }
  }, [])

  useEffect(() => { scene.current?.set(data) }, [data])

  return (
    <div className={className} data-testid="map-picture" data-view={data.view} data-drawn={data.tools.length} data-warned={data.tools.filter((t) => t.warned).length}>
      <canvas ref={canvas} aria-hidden className="block w-full" style={{ touchAction: 'pan-x pan-y pinch-zoom' }} />
    </div>
  )
}
