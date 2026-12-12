import { compare, type Rect } from './layerly'

type Data = { a: Uint8Array; b: Uint8Array; w: number; h: number; rect: Rect; t: number }
self.onmessage = ({ data }: MessageEvent<Data>) => {
  try {
    const { w, h, a, b, rect, t } = data
    const { inside, outside, mask } = compare({ w, h, rgba: a }, { w, h, rgba: b }, rect, t)
    for (let i = 0; i < mask.length; i++) {
      const k = i * 4
      const v = Math.round((b[k] + 2 * b[k + 1] + b[k + 2]) * 0.065)
      if (mask[i] === 1) {
        b[k] = 201
        b[k + 1] = 255
        b[k + 2] = 100
      } else if (mask[i] === 2) {
        b[k] = 255
        b[k + 1] = 107
        b[k + 2] = 91
      } else {
        b[k] = v + 17
        b[k + 1] = v + 17
        b[k + 2] = v + 30
      }
    }
    self.postMessage({ inside, outside, w, h, pixels: b.buffer }, { transfer: [b.buffer] })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
