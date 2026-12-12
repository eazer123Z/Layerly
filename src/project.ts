import type { Layer } from './layerly.ts'

export type Item = Layer & {
  kind: 'note' | 'image' | 'palette'
  name: string
  color: string
  text: string
  src: string
  colors: string[]
}
export type Project = { version: 1; name: string; items: Item[] }
export const colors = ['#E6FB91', '#FFE395', '#FFB8A8', '#B4DFFF', '#CFC4FF', '#FFFFFF']
export const base: Item = {
  id: 'note',
  kind: 'note',
  name: 'Catatan',
  color: colors[0],
  text: '',
  src: '',
  colors: ['#241B46', '#7053F1', '#ACA1FF', '#D2FA72'],
  x: 420,
  y: 180,
  w: 380,
  h: 235,
  opacity: 1,
  visible: true,
  locked: false,
  through: false,
}
export const sample: Project = {
  version: 1,
  name: 'Poster Orbit',
  items: [
    {
      ...base,
      x: 628,
      y: 112,
      w: 398,
      h: 247,
      name: 'Revisi 02',
      text: 'Ganti warna judul ke hijau. Tanggal tetap 18 Mei.',
    },
    {
      ...base,
      id: 'palette',
      kind: 'palette',
      name: 'Palet Orbit',
      x: 726,
      y: 426,
      w: 375,
      h: 155,
    },
    {
      ...base,
      id: 'image',
      kind: 'image',
      name: 'Poster acara',
      src: '/after.svg',
      x: 196,
      y: 45,
      w: 503,
      h: 604,
    },
  ],
}
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))
export function fit(it: Item, height: number): Item {
  const scale = Math.min(1, 1280 / it.w, height / it.h)
  const w = Math.max(114, it.w * scale),
    h = Math.max(68, it.h * scale)
  return { ...it, w, h, x: clamp(it.x, 0, 1280 - w), y: clamp(it.y, 0, height - h) }
}
export function parseProject(data: string): Project {
  const doc = JSON.parse(data)
  function check(assertion: unknown) {
    if (!assertion) throw Error('Isi proyek tidak valid untuk Layerly 0.1.')
  }
  check(
    doc?.version === 1 &&
      Array.isArray(doc.items) &&
      doc.items.length <= 10 &&
      typeof doc.name === 'string' &&
      doc.name.length <= 60,
  )
  const ids = new Set()
  const color = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
  const items = doc.items.map((it: Item) => {
    check(
      it &&
        ['note', 'palette', 'image'].includes(it.kind) &&
        typeof it.id === 'string' &&
        /^[\w-]{1,64}$/.test(it.id) &&
        !ids.has(it.id),
    )
    ids.add(it.id)
    check(
      [it.x, it.y, it.w, it.h, it.opacity].every(Number.isFinite) &&
        it.w > 0 &&
        it.h > 0 &&
        it.opacity >= 0.1 &&
        it.opacity <= 1,
    )
    check([it.locked, it.through, it.visible].every((v) => typeof v === 'boolean'))
    check(
      typeof it.text === 'string' &&
        it.text.length <= 1200 &&
        typeof it.name === 'string' &&
        it.name.length <= 52,
    )
    check(
      color(it.color) &&
        Array.isArray(it.colors) &&
        it.colors.length === 4 &&
        it.colors.every(color),
    )
    check(
      typeof it.src === 'string' &&
        (it.kind !== 'image'
          ? it.src === ''
          : it.src === '/after.svg' ||
            /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(it.src)),
    )
    return Object.fromEntries(Object.keys(base).map((k) => [k, it[k as keyof Item]])) as Item
  })
  return { version: 1, name: doc.name, items }
}
