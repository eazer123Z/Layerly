import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { ArrowUpRight, GripVertical, Pin, Scaling } from 'lucide-react'
import type { Item } from './project'
import { load } from './files'

export function Content({ it, copy }: { it: Item; copy?: (s: string) => void }) {
  if (it.kind === 'image')
    return <img className="art" draggable={false} src={it.src} alt={it.name} />
  if (it.kind === 'note')
    return (
      <div className="post" style={{ background: it.color }}>
        <div>
          <span>{it.name}</span>
          <Pin />
        </div>
        <p>{it.text || 'Tulis catatan…'}</p>
      </div>
    )
  return (
    <div className="pal">
      <div>
        <b>{it.name}</b>
        <GripVertical />
      </div>
      <section>
        {it.colors.map((v, i) =>
          copy ? (
            <button
              key={i}
              style={{ background: v }}
              title={'Salin ' + v}
              aria-label={'Salin ' + v}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => copy(v)}
            />
          ) : (
            <i key={i} style={{ background: v }} />
          ),
        )}
      </section>
    </div>
  )
}

export function DesktopPin() {
  const [it, set] = useState<Item>()
  const [copied, show] = useState('')
  const win = getCurrentWindow()
  useEffect(() => {
    invoke<Item>('pin_content')
      .then(async (item) => {
        if (item.kind === 'image') await load(item.src)
        set(item)
      })
      .catch(() => invoke('edit'))
  }, [])
  useEffect(() => {
    if (it) requestAnimationFrame(() => void invoke('rendered'))
  }, [it])
  if (!it) return null
  return (
    <div
      className={'floating ' + (it.locked ? 'locked' : '')}
      style={{ opacity: it.opacity }}
      onPointerDown={(e) => {
        if (!it.locked && e.button === 0) void win.startDragging()
      }}
    >
      <Content
        it={it}
        copy={(v) => {
          invoke('copy_swatch', { color: v })
            .then(() => show('Tersalin ' + v))
            .catch(() => show(v))
          setTimeout(() => show(''), 1800)
        }}
      />
      {copied && <span className="copied">{copied}</span>}
      <button
        className="back"
        title="Buka panel"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => invoke('edit')}
      >
        <ArrowUpRight />
      </button>
      {!it.locked && (
        <button
          className="resize"
          aria-label="Ubah ukuran"
          onPointerDown={(e) => {
            e.stopPropagation()
            void win.startResizeDragging('SouthEast')
          }}
        >
          <Scaling />
        </button>
      )}
    </div>
  )
}
