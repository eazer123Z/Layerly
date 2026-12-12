import { useEffect, useState, useRef, type PointerEvent } from 'react'
import {
  ArrowLeftRight,
  Blend,
  Download,
  ImagePlus,
  RotateCcw,
  Scan,
  SplitSquareHorizontal,
  X,
} from 'lucide-react'
import { load, imageFile, pick, save } from './files'
import type { Rect } from './layerly'
import { clamp } from './project'
type Source = { name: string; src: string; w: number; h: number }
const a: Source = { name: 'Orbit · Awal', src: '/before.svg', w: 720, h: 864 }
const b: Source = { name: 'Orbit · Revisi', src: '/after.svg', w: 720, h: 864 }
const allowed = { x: 20, y: 73, w: 555, h: 182 }
const empty = { x: 0, y: 0, w: 0, h: 0 }
const number = (n: number) => n.toLocaleString('id-ID')

function pixels(img: HTMLImageElement) {
  const c = document.createElement('canvas')
  const { naturalWidth: w, naturalHeight: h } = img
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0)
  return new Uint8Array(ctx.getImageData(0, 0, w, h).data.buffer)
}

export function Compare({ notify, active }: { notify: (e: unknown) => void; active: boolean }) {
  const [pair, setPair] = useState([a, b])
  const [first, last] = pair
  const [rect, area] = useState(allowed)
  const [mask, setMask] = useState<Rect | null>(null)
  const [t, threshold] = useState(16)
  const [divider, slide] = useState(51)
  const [diff, mode] = useState(false)
  const [drawing, draw] = useState(false)
  const [stats, result] = useState<{ inside: number; outside: number } | null>(null)
  const [issue, fail] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const { w, h } = first
  const aligned = w === last.w && h === last.h
  useEffect(() => {
    result(null)
    fail('')
    if (!active || !aligned) return
    let canceled = false
    let worker: Worker | undefined
    const timer = setTimeout(async () => {
      try {
        const images = await Promise.all(pair.map((p) => load(p.src)))
        if (canceled) return
        worker = new Worker(new URL('./diff.worker.ts', import.meta.url), { type: 'module' })
        worker.onerror = () => fail('Proses perbandingan gagal. Coba gambar yang lebih kecil.')
        worker.onmessage = ({ data }) => {
          if (canceled || !canvas.current) return
          if (data.error) {
            fail(data.error)
            return
          }
          const c = canvas.current
          c.width = w
          c.height = h
          c.getContext('2d')!.putImageData(
            new ImageData(new Uint8ClampedArray(data.pixels), w, h),
            0,
            0,
          )
          result({ inside: data.inside, outside: data.outside })
          worker?.terminate()
        }
        const [a, b] = images.map(pixels)
        worker.postMessage({ a, b, w, h, rect, t }, [a.buffer, b.buffer])
      } catch (e) {
        if (!canceled) fail(String(e))
      }
    }, 120)
    return () => {
      canceled = true
      clearTimeout(timer)
      worker?.terminate()
    }
  }, [active, pair, rect, t])
  async function choose(i: number) {
    try {
      const next = await imageFile(await pick())
      if (!next) return
      if (pair.some((p) => p.src.startsWith('/')) || next.w !== w || next.h !== h) area(empty)
      setPair(pair.map((p, j) => (i === j ? next : p)))
      draw(false)
      mode(false)
    } catch (e) {
      notify(e)
    }
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !aligned || (diff && !drawing)) return
    const panel = e.currentTarget
    const box = panel.getBoundingClientRect()
    const at = (ev: { clientX: number; clientY: number }) => ({
      x: Math.round(clamp((ev.clientX - box.left) / box.width, 0, 1) * w),
      y: Math.round(clamp((ev.clientY - box.top) / box.height, 0, 1) * h),
    })
    const origin = at(e)
    const locate = (p: { x: number; y: number }) => ({
      x: Math.min(p.x, origin.x),
      y: Math.min(p.y, origin.y),
      w: Math.abs(p.x - origin.x),
      h: Math.abs(p.y - origin.y),
    })
    const move = (ev: globalThis.PointerEvent) => {
      const p = at(ev)
      if (drawing) setMask(locate(p))
      else slide((p.x / w) * 100)
    }
    const done = (ev: globalThis.PointerEvent) => {
      if (drawing) {
        const region = locate(at(ev))
        if (region.w && region.h) area(region)
        setMask(null)
        draw(false)
      }
      panel.onpointermove = panel.onpointerup = panel.onpointercancel = null
    }
    panel.setPointerCapture(e.pointerId)
    panel.onpointermove = move
    panel.onpointerup = panel.onpointercancel = done
    if (!drawing) slide((origin.x / w) * 100)
  }
  const r = mask ?? rect
  async function exportDiff() {
    try {
      if (await save('png', canvas.current!.toDataURL())) notify('Peta perubahan disimpan.')
    } catch (e) {
      notify(e)
    }
  }
  return (
    <main hidden={!active} className="compare">
      <div className="work">
        <div className="bar">
          <button className={!diff ? 'on' : ''} onClick={() => mode(false)}>
            <SplitSquareHorizontal />
            Geser
          </button>
          <button disabled={!aligned} className={diff ? 'on' : ''} onClick={() => mode(true)}>
            <Blend />
            Peta perubahan
          </button>
          <div className="flex" />
          <button
            className="ico"
            title="Muat ulang contoh"
            onClick={() => {
              setPair([a, b])
              area(allowed)
              slide(51)
              mode(false)
              draw(false)
              threshold(16)
            }}
          >
            <RotateCcw />
          </button>
        </div>
        <div className="desk dots">
          {aligned ? (
            <div
              className={'viewer ' + (drawing ? 'draw' : diff ? 'map' : '')}
              onPointerDown={start}
              style={{ width: 'min(90cqw,' + (90 * w) / h + 'cqh)', aspectRatio: w + '/' + h }}
            >
              {!diff && (
                <>
                  <img draggable={false} src={last.src} alt="Revisi" />
                  <img
                    draggable={false}
                    src={first.src}
                    alt="Awal"
                    style={{ clipPath: 'inset(0 ' + (100 - divider) + '% 0 0)' }}
                  />
                </>
              )}
              <canvas ref={canvas} hidden={!diff || !stats} />
              {!!r.w && !!r.h && (
                <div
                  className="region"
                  style={{
                    left: (r.x / w) * 100 + '%',
                    top: (r.y / h) * 100 + '%',
                    width: (r.w / w) * 100 + '%',
                    height: (r.h / h) * 100 + '%',
                  }}
                />
              )}
              {!diff && !drawing && (
                <div className="divider" style={{ left: divider + '%' }}>
                  <span>
                    <ArrowLeftRight />
                  </span>
                </div>
              )}
              {diff && !stats && <div className="processing">{issue || 'Menghitung…'}</div>}
            </div>
          ) : (
            <div className="mismatch">
              <Scan />
              <h3>Ukuran gambar berbeda</h3>Samakan ukuran kedua gambar agar piksel sejajar.
            </div>
          )}
        </div>
        {!diff && aligned && (
          <div className="scrub">
            Awal
            <input
              type="range"
              min={0}
              max={100}
              aria-label="Pembagi"
              value={divider}
              onChange={(e) => slide(+e.target.value)}
            />
            Revisi
          </div>
        )}
      </div>
      <aside>
        <section className="section">
          <h2>Gambar pembanding</h2>
          {pair.map((p, i) => (
            <button
              className="file"
              key={i}
              onClick={() => choose(i)}
              title={i ? 'Pilih revisi' : 'Pilih gambar awal'}
            >
              <img src={p.src} alt="" />
              <span>
                <strong>
                  {i ? 'B' : 'A'} · {p.name}
                </strong>
                <small>
                  {p.w} × {p.h} px
                </small>
              </span>
              <ImagePlus />
            </button>
          ))}
        </section>
        <section className="section">
          <h2>Area revisi</h2>
          <p className="hint">
            Tandai bagian yang boleh berubah. Perubahan di luar kotak perlu dicek.
          </p>
          <div className="actions">
            <button disabled={!aligned} aria-pressed={drawing} onClick={() => draw(!drawing)}>
              <Scan />
              {drawing ? 'Batalkan' : 'Tandai area'}
            </button>
            <button
              className="ico"
              disabled={!rect.w}
              onClick={() => {
                area(empty)
                draw(false)
              }}
              title="Hapus area"
            >
              <X />
            </button>
          </div>
          {drawing && <p className="instruction">Tarik kotak di atas gambar.</p>}
          <label className="value">
            Toleransi warna<b>{t}</b>
          </label>
          <input
            type="range"
            aria-label="Toleransi"
            min={0}
            max={255}
            value={t}
            onChange={(e) => threshold(+e.target.value)}
          />
        </section>
        <section className="section">
          <h2>
            Piksel berubah
            <small>
              {stats ? (((stats.outside + stats.inside) * 100) / (w * h)).toFixed(2) + '%' : '—'}
            </small>
          </h2>
          {issue && <p role="alert">{issue}</p>}
          <div className="metric">
            <i />
            Di dalam area<b>{stats ? number(stats.inside) : '—'}</b>
          </div>
          <div className="metric">
            <i />
            Di luar area<b>{stats ? number(stats.outside) : '—'}</b>
          </div>
          <button className="primary full" onClick={exportDiff} disabled={!stats}>
            <Download />
            Ekspor peta PNG
          </button>
        </section>
      </aside>
    </main>
  )
}
