import { download } from '../model/storage'
export const highResolution = new WeakMap<HTMLCanvasElement, (scale: number) => () => void>()
export function composite(canvas: HTMLCanvasElement, out: HTMLCanvasElement) {
  const ctx = out.getContext('2d')!,
    w = out.width,
    h = out.height,
    box = canvas.parentElement
  const bg = ctx.createRadialGradient(w * 0.42, h * 0.52, 0, w * 0.42, h * 0.52, Math.max(w, h) * 0.75)
  bg.addColorStop(0, '#111b36')
  bg.addColorStop(0.6, '#090f20')
  bg.addColorStop(1, '#070d17')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  if (canvas.style.visibility !== 'hidden') ctx.drawImage(canvas, 0, 0, w, h)
  const layer = box?.querySelector<HTMLCanvasElement>('.annotation')
  if (layer) ctx.drawImage(layer, 0, 0, w, h)
  const caption = box?.querySelector('.caption')?.textContent
  if (caption) {
    ctx.fillStyle = '#ffebdb'
    ctx.textAlign = 'center'
    ctx.font = Math.max(14, h * 0.032) + 'px sans-serif'
    ctx.fillText(caption, w * 0.5, h * 0.84, w * 0.88)
    ctx.textAlign = 'left'
  }
}
export async function exportCanvas(canvas: HTMLCanvasElement, scale = 1) {
  const restore = scale > 1 ? highResolution.get(canvas)?.(scale) : undefined,
    out = document.createElement('canvas')
  try {
    const source =
      canvas.style.visibility === 'hidden'
        ? (canvas.parentElement?.querySelector<HTMLCanvasElement>('.annotation') ?? canvas)
        : canvas
    out.width = source.width
    out.height = source.height
    composite(canvas, out)
  } finally {
    restore?.()
  }
  await new Promise<void>((resolve) => {
    out.toBlob((b) => {
      if (b) download('chaos-lab-frame.png', b)
      resolve()
    })
  })
}
export function recordingStream(canvas: HTMLCanvasElement) {
  const out = document.createElement('canvas')
  out.width = canvas.width
  out.height = canvas.height
  let raf = 0,
    last = -Infinity
  const draw = (now: number) => {
    if (now - last >= 1000 / 30) {
      composite(canvas, out)
      last = now
    }
    raf = requestAnimationFrame(draw)
  }
  draw(performance.now())
  const stream = out.captureStream(30)
  return {
    stream,
    release: () => {
      cancelAnimationFrame(raf)
      stream.getTracks().forEach((t) => t.stop())
    },
  }
}
