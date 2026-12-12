// Model referensi TypeScript untuk aturan interaksi. Satuan kotak mengikuti pemanggil.
// Urutan array selalu dari depan ke belakang. Memilih layer tidak mengubah urutan.
export type Rect = { x: number; y: number; w: number; h: number }
export type Layer = Rect & {
  id: string
  through: boolean
  locked: boolean
  visible: boolean
  opacity: number
}
export function contains(r: Rect, x: number, y: number) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h
}
export function hit(stack: readonly Layer[], x: number, y: number) {
  return stack.find((l) => l.visible && !l.through && contains(l, x, y))?.id ?? null
}
export function reorder<T extends Layer>(stack: readonly T[], id: string, step: -1 | 1): T[] {
  const q = [...stack],
    i = q.findIndex((l) => l.id === id)
  if (i >= 0 && i + step >= 0 && i + step < q.length) {
    ;[q[i], q[i + step]] = [q[i + step], q[i]]
  }
  return q
}
export function drag(stack: readonly Layer[], id: string, dx: number, dy: number) {
  return stack.map((l) =>
    l.id === id && l.visible && !l.locked && !l.through ? { ...l, x: l.x + dx, y: l.y + dy } : l,
  )
}
type Frame = { w: number; h: number; rgba: Uint8Array }
// Dua gambar yang sudah diratakan pada latar yang sama, sRGB, RGBA8.
// Keluaran mask per piksel: 0 tetap, 1 perubahan di dalam izin, 2 perlu tinjau.
export function compare(a: Frame, b: Frame, allowed: Rect, threshold = 16) {
  const { w, h } = a
  if (
    !Number.isSafeInteger(w * h) ||
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 1 ||
    h < 1 ||
    w !== b.w ||
    h !== b.h ||
    a.rgba.length !== w * h * 4 ||
    b.rgba.length !== w * h * 4
  )
    throw Error('Ukuran tidak cocok')
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 255)
    throw Error('Ambang salah')
  if (
    ![allowed.x, allowed.y, allowed.w, allowed.h].every(Number.isInteger) ||
    allowed.x < 0 ||
    allowed.y < 0 ||
    allowed.w < 0 ||
    allowed.h < 0 ||
    allowed.x + allowed.w > w ||
    allowed.y + allowed.h > h
  )
    throw Error('Area izin tidak valid')
  const mask = new Uint8Array(w * h)
  let inside = 0,
    outside = 0
  for (let i = 0; i < mask.length; i++) {
    const p = i * 4
    if (a.rgba[p + 3] !== 255 || b.rgba[p + 3] !== 255)
      throw Error('Ratakan latar terlebih dahulu')
    const delta = Math.max(
      Math.abs(a.rgba[p] - b.rgba[p]),
      Math.abs(a.rgba[p + 1] - b.rgba[p + 1]),
      Math.abs(a.rgba[p + 2] - b.rgba[p + 2]),
    )
    if (delta <= threshold) continue
    if (contains(allowed, i % w, Math.floor(i / w))) {
      mask[i] = 1
      inside++
    } else {
      mask[i] = 2
      outside++
    }
  }
  return { mask, inside, outside }
}
