import { invoke, isTauri } from '@tauri-apps/api/core'
export const native = isTauri()
export function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(Error('Tidak dapat membaca berkas.'))
    reader.onload = () => resolve(reader.result as string)
    reader.readAsDataURL(file)
  })
}
export function pick(accept = 'image/png,image/jpeg,image/webp'): Promise<File | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.onchange = () => resolve(input.files?.[0])
    input.oncancel = () => resolve(undefined)
    input.click()
  })
}
export async function load(src: string) {
  const img = new Image()
  img.src = src
  try {
    await img.decode()
  } catch {
    throw Error('Gambar gagal dibaca. Pilih PNG, JPEG atau WebP.')
  }
  if (
    img.naturalWidth * img.naturalHeight > 16_000_000 ||
    Math.max(img.naturalWidth, img.naturalHeight) > 8192
  )
    throw Error('Ukuran maksimum 16 MP dan 8192 piksel per sisi.')
  return img
}
export async function imageFile(file?: File) {
  if (!file) return
  if (
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
    file.size > 16 * 1024 * 1024
  )
    throw Error('Pilih PNG, JPEG atau WebP hingga 16 MB.')
  const src = await readFile(file)
  const image = await load(src)
  return { src, name: file.name.slice(0, 52), w: image.naturalWidth, h: image.naturalHeight }
}
export async function save(kind: 'project' | 'png', data: string) {
  if (kind === 'project' && new Blob([data]).size > 48 * 1024 * 1024)
    throw Error('Proyek melebihi 48 MB. Kurangi jumlah atau ukuran gambar.')
  if (native)
    return invoke<boolean>('save_file', {
      kind,
      data: kind === 'png' ? data.split(',')[1] : data,
    })
  const a = document.createElement('a')
  a.href =
    kind === 'png' ? data : URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  a.download = kind === 'png' ? 'Layerly-diff.png' : 'Proyek.layerly'
  a.click()
  if (kind === 'project') setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  return true
}
