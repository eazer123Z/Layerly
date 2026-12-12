import { useRef, type PointerEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Image,
  Layers3,
  LockKeyhole,
  LockKeyholeOpen,
  MousePointer2,
  Palette,
  Plus,
  Redo2,
  StickyNote,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react'
import { Content } from './Pin'
import { clamp, colors, fit, type Item } from './project'
import { reorder } from './layerly'
import { imageFile, pick } from './files'

type Props = {
  items: Item[]
  selected: string
  select: (id: string) => void
  replace: (items: Item[], group?: string) => void
  add: (kind: Item['kind'], f?: File) => void
  error: (e: unknown) => void
  height: number
  undo?: () => void
  redo?: () => void
}
const icons = { note: StickyNote, palette: Palette, image: Image }
export function Arrange({
  items,
  selected,
  select,
  replace,
  add,
  error,
  height,
  undo,
  redo,
}: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const index = items.findIndex((it) => it.id === selected)
  const active = items[index]
  function change(patch: Partial<Item>, group?: string, id = selected) {
    replace(
      items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
      group ? group + id : undefined,
    )
  }
  function start(e: PointerEvent<HTMLElement>, it: Item, resize = false) {
    if (e.button !== 0) return
    e.stopPropagation()
    select(it.id)
    if (it.locked) return
    const scale = 1280 / stage.current!.getBoundingClientRect().width
    const { clientX: x0, clientY: y0 } = e
    const group = 'move' + e.timeStamp
    const move = (ev: globalThis.PointerEvent) => {
      const dx = (ev.clientX - x0) * scale,
        dy = (ev.clientY - y0) * scale
      if (resize) {
        const w = clamp(it.w + dx, 114, 1280 - it.x)
        const h = clamp(
          it.kind === 'image' && !ev.shiftKey ? (w * it.h) / it.w : it.h + dy,
          68,
          height - it.y,
        )
        change(
          {
            w:
              it.kind === 'image' && !ev.shiftKey
                ? clamp((h * it.w) / it.h, 114, 1280 - it.x)
                : w,
            h,
          },
          group,
          it.id,
        )
      } else change(fit({ ...it, x: it.x + dx, y: it.y + dy }, height), group, it.id)
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  async function swap() {
    try {
      const next = await imageFile(await pick())
      if (next)
        change(
          fit(
            { ...active, src: next.src, name: next.name, h: (active.w * next.h) / next.w },
            height,
          ),
        )
    } catch (e) {
      error(e)
    }
  }
  return (
    <main>
      <div className="work">
        <div className="bar">
          <button onClick={() => add('image')}>
            <Image />
            Gambar
          </button>
          <button onClick={() => add('note')}>
            <StickyNote />
            Catatan
          </button>
          <button onClick={() => add('palette')}>
            <Palette />
            Palet
          </button>
          <div className="flex" />
          <button className="ico" title="Urungkan (Ctrl+Z)" disabled={!undo} onClick={undo}>
            <Undo2 />
          </button>
          <button className="ico" title="Ulangi (Ctrl+Y)" disabled={!redo} onClick={redo}>
            <Redo2 />
          </button>
        </div>
        <div
          className="desk dots"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            if (e.dataTransfer.files[0]) add('image', e.dataTransfer.files[0])
          }}
        >
          <div
            className="stage"
            ref={stage}
            style={{
              width: 'min(94cqw, ' + (92 * 1280) / height + 'cqh)',
              aspectRatio: '1280/' + height,
            }}
          >
            {items.every((it) => !it.visible) && (
              <button className="empty" onClick={() => add('image')}>
                <Plus />
                Tambahkan gambar atau tempel dengan Ctrl+V
              </button>
            )}
            {items.map(
              (it, i) =>
                it.visible && (
                  <div
                    key={it.id}
                    className={
                      'item ' +
                      (it.id === selected ? 'chosen ' : '') +
                      (it.locked ? 'locked' : '')
                    }
                    onPointerDown={(e) => start(e, it)}
                    style={{
                      left: it.x / 12.8 + '%',
                      top: (it.y / height) * 100 + '%',
                      width: it.w / 12.8 + '%',
                      height: (it.h / height) * 100 + '%',
                      zIndex: items.length - i,
                    }}
                  >
                    <div className="surface" style={{ opacity: it.opacity }}>
                      <Content it={it} />
                    </div>
                    {it.id === selected && !it.locked && (
                      <>
                        <i />
                        <i />
                        <i />
                        <i onPointerDown={(e) => start(e, it, true)} />
                      </>
                    )}
                  </div>
                ),
            )}
          </div>
        </div>
      </div>
      <aside>
        <section className="section">
          <h2>
            <Layers3 />
            Urutan layer <small>{items.length}/10</small>
          </h2>
          <div className="list">
            {items.map((it) => {
              const Icon = icons[it.kind]
              return (
                <div
                  key={it.id}
                  className={
                    'row ' + (it.id === selected ? 'sel ' : '') + (it.visible ? '' : 'muted')
                  }
                >
                  <button className="label" onClick={() => select(it.id)}>
                    <Icon />
                    <span>{it.name || 'Tanpa nama'}</span>
                  </button>
                  {it.through && <MousePointer2 size={13} />}
                  <button
                    className="ico"
                    title={it.locked ? 'Buka kunci' : 'Kunci posisi'}
                    aria-pressed={it.locked}
                    onClick={() => change({ locked: !it.locked }, undefined, it.id)}
                  >
                    {it.locked ? <LockKeyhole /> : <LockKeyholeOpen />}
                  </button>
                  <button
                    className="ico"
                    title={it.visible ? 'Sembunyikan' : 'Tampilkan'}
                    onClick={() => change({ visible: !it.visible }, undefined, it.id)}
                  >
                    {it.visible ? <Eye /> : <EyeOff />}
                  </button>
                </div>
              )
            })}
          </div>
          {active ? (
            <div className="actions">
              <button disabled={!index} onClick={() => replace(reorder(items, selected, -1))}>
                <ArrowUp />
                Naik
              </button>
              <button
                disabled={index === items.length - 1}
                onClick={() => replace(reorder(items, selected, 1))}
              >
                <ArrowDown />
                Turun
              </button>
              <button
                className="ico danger"
                title="Hapus layer"
                onClick={() => replace(items.filter((it) => it.id !== selected))}
              >
                <Trash2 />
              </button>
            </div>
          ) : (
            <p className="hint">Pilih Gambar, Catatan, atau Palet untuk mulai menyusun.</p>
          )}
        </section>
        {active && (
          <>
            <section className="section">
              <label className="value">
                Opasitas <b>{Math.round(active.opacity * 100)}%</b>
              </label>
              <input
                type="range"
                aria-label="Opasitas"
                min="10"
                max="100"
                value={Math.round(active.opacity * 100)}
                onChange={(e) => change({ opacity: +e.target.value / 100 }, 'opacity')}
              />
              <button
                className="switch"
                role="switch"
                aria-checked={active.through}
                onClick={() => change({ through: !active.through })}
              >
                <MousePointer2 />
                Klik tembus
                <span />
              </button>
              <p className="hint">
                Saat disematkan, klik diteruskan ke aplikasi di bawah layer ini.
              </p>
            </section>
            <section className="section details">
              <label>
                Nama layer
                <input
                  maxLength={52}
                  value={active.name}
                  onChange={(e) => change({ name: e.target.value }, 'name')}
                />
              </label>
              {active.kind === 'note' && (
                <>
                  <textarea
                    placeholder="Tulis catatan…"
                    aria-label="Isi catatan"
                    value={active.text}
                    maxLength={1200}
                    onChange={(e) => change({ text: e.target.value }, 'text')}
                  />
                  <div className="colors">
                    {colors.map((color) => (
                      <button
                        key={color}
                        style={{ background: color }}
                        title={color}
                        aria-label={'Warna ' + color}
                        aria-pressed={active.color === color}
                        onClick={() => change({ color })}
                      >
                        {active.color === color && <Check />}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {active.kind === 'palette' && (
                <div className="swatches">
                  {active.colors.map((v, i) => (
                    <label key={i}>
                      <input
                        type="color"
                        aria-label={'Warna ' + (i + 1)}
                        value={v}
                        onChange={(e) =>
                          change(
                            {
                              colors: active.colors.map((c, j) =>
                                j === i ? e.target.value.toUpperCase() : c,
                              ),
                            },
                            'color' + i,
                          )
                        }
                      />
                      {v}
                    </label>
                  ))}
                </div>
              )}
              {active.kind === 'image' && (
                <button className="outline" onClick={swap}>
                  <Upload />
                  Ganti gambar
                </button>
              )}
            </section>
          </>
        )}
      </aside>
    </main>
  )
}
