import test from 'node:test'
import assert from 'node:assert/strict'
import { sample, parseProject, fit, base } from '../src/project.ts'
import { compare } from '../src/layerly.ts'

const roundtrip = (doc) => parseProject(JSON.stringify(doc))
test('seluruh atribut layer tersimpan', () => {
  assert.deepEqual(roundtrip(sample), sample)
  const doc = {
    ...sample,
    items: [{ ...base, through: true, locked: true, visible: false, opacity: 0.23, text: 'uji' }],
  }
  assert.deepEqual(roundtrip(doc), doc)
})
test('tolak gambar jarak jauh, SVG bebas, dan data yang tidak dikenal', () => {
  for (const src of [
    'https://example.com/x',
    'file:///test',
    'data:image/svg+xml;base64,A',
    'javascript:test',
    '../relative.png',
  ]) {
    assert.throws(() => roundtrip({ ...sample, items: [{ ...base, kind: 'image', src }] }))
  }
})
test('periksa batas jumlah, identitas, warna dan opasitas', () => {
  for (const items of [
    [base, base],
    [{ ...base, color: 'invalid' }],
    [{ ...base, opacity: 0.09 }],
    Array.from({ length: 11 }, (_, n) => ({ ...base, id: String(n) })),
  ]) {
    assert.throws(() => roundtrip({ ...sample, items }))
  }
})
test('pindahkan layer dari monitor yang dilepas ke layar utama', () => {
  const it = fit({ ...base, x: 3520, y: -52, w: 2000, h: 800 }, 650)
  assert.ok(it.x >= 0 && it.y >= 0 && it.x + it.w <= 1280 && it.y + it.h <= 650)
})
test('gunakan selisih maksimum RGB dan abaikan perubahan tepat di ambang', () => {
  const a = { w: 2, h: 1, rgba: Uint8Array.from([0, 0, 0, 255, 0, 0, 0, 255]) }
  const b = { ...a, rgba: Uint8Array.from([0, 16, 0, 255, 0, 0, 17, 255]) }
  assert.equal(compare(a, b, { x: 0, y: 0, w: 0, h: 0 }, 16).outside, 1)
  assert.throws(() => compare(a, b, { x: 0, y: 0, w: 2, h: 1 }, -1))
})
