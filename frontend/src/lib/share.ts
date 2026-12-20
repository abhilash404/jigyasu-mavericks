import { toBlob } from 'html-to-image'

export type CardFormat = 'portrait' | 'square'
export const CARD_SIZE: Record<CardFormat, { w: number; h: number }> = {
  portrait: { w: 1080, h: 1350 },
  square: { w: 1080, h: 1080 },
}

/** Renders a card element to a PNG at its real size (1080 wide). */
export async function renderCard(node: HTMLElement, format: CardFormat): Promise<Blob> {
  const { w, h } = CARD_SIZE[format]
  await document.fonts.ready
  const opts = { width: w, height: h, pixelRatio: 1, cacheBust: true, style: { transform: 'none' } }
  // the first pass warms up image and font loading; the second is the real one
  await toBlob(node, opts).catch(() => null)
  const blob = await toBlob(node, opts)
  if (!blob) throw new Error('Could not make the image')
  return blob
}

/**
 * Opens the phone's share sheet (WhatsApp etc.) with the image.
 * Falls back to downloading it where sharing files isn't supported.
 */
export async function shareImage(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  downloadBlob(blob, filename)
  return 'downloaded'
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'card'
}
