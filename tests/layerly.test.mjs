import test from 'node:test'
import assert from 'node:assert/strict'
import { compare, drag, reorder, hit } from '../src/layerly.ts'
const a = {
  id: 'a',
  x: 10,
  y: 10,
  w: 10,
  h: 10,
  through: false,
  locked: false,
  visible: true,
  opacity: 1,
}
const b = { ...a, id: 'b' }
test('urutan depan dan batas kanan', () => {
  assert.equal(hit([a, b], 12, 12), 'a')
  assert.equal(hit([a, b], 20, 12), null)
})
test('tersembunyi meneruskan klik', () =>
  assert.equal(hit([{ ...a, visible: false }, b], 12, 12), 'b'))
test('klik tembus tanpa menghilangkan layer', () =>
  assert.equal(hit([{ ...a, through: true }, b], 12, 12), 'b'))
test('kunci posisi tetap menerima klik', () => {
  let l = { ...a, locked: true }
  assert.equal(hit([l, b], 12, 12), 'a')
  assert.equal(drag([l], l.id, 5, 5)[0].x, 10)
})
test('perpindahan', () => assert.equal(drag([a], a.id, 4, 1)[0].x, 14))
test('opasitas terpisah dari input', () =>
  assert.equal(hit([{ ...a, opacity: 0.1 }, b], 12, 12), 'a'))
test('urutan tidak melewati batas dan input tidak berubah', () => {
  let q = [a, b]
  assert.equal(reorder(q, 'a', 1)[0].id, 'b')
  assert.deepEqual(reorder(q, 'a', -1), [a, b])
  assert.deepEqual(q, [a, b])
})
const r = { x: 0, y: 0, w: 1, h: 1 },
  img = (p, q) => ({ w: 2, h: 1, rgba: new Uint8Array([p, 0, 0, 255, q, 0, 0, 255]) })
test('pisahkan perbedaan dalam dan luar izin', () =>
  assert.deepEqual([...compare(img(0, 0), img(100, 100), r).mask], [1, 2]))
test('selisih kecil diabaikan', () => assert.equal(compare(img(0, 0), img(0, 16), r).outside, 0))
test('dimensi salah dihentikan', () =>
  assert.throws(() => compare(img(0, 0), { ...img(1, 1), w: 1 }, r)))
test('wilayah izin di luar gambar ditolak', () =>
  assert.throws(() => compare(img(0, 0), img(0, 0), { ...r, x: 2 })))
