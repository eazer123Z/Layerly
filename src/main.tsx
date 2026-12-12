import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import {
  CircleHelp,
  FilePlus2,
  FolderOpen,
  Layers,
  Monitor,
  Pin,
  Save,
  SplitSquareHorizontal,
  X,
} from 'lucide-react'
import { base, fit, sample, parseProject, type Item, type Project } from './project'
import { imageFile, native, pick, save, load } from './files'
import { DesktopPin } from './Pin'
import { Compare } from './Compare'
import { Arrange } from './Arrange'
import '@fontsource-variable/space-grotesk'
import './style.css'

type ScreenInfo = { h: number; shortcut: boolean; smoke: boolean }
type Bounds = { id: string; x: number; y: number; w: number; h: number }
const initial = { h: 700, shortcut: true, smoke: false }
const wait = (delay: number) => new Promise((resolve) => setTimeout(resolve, delay))
async function smokeTest() {
  let ok = false
  try {
    await invoke('present', {
      pins: sample.items.map((it, i) => ({ ...it, through: i === 1, locked: i === 0 })),
    })
    for (let i = 0; i < 25 && !ok; i++) {
      await wait(450)
      ok = await invoke('check_pins')
    }
  } finally {
    await invoke('finish_check', { ok })
  }
}
function App() {
  const [doc, update] = useState<Project>(sample)
  const [selected, select] = useState('note')
  const [compare, mode] = useState(false)
  const [help, showHelp] = useState(false)
  const [pending, confirm] = useState<Project>()
  const [busy, lock] = useState(false)
  const [toast, tell] = useState('')
  const [saved, lastSaved] = useState<Project>(sample)
  const [screen, view] = useState<ScreenInfo>(initial)
  const past = useRef<Project[]>([]),
    future = useRef<Project[]>([])
  const group = useRef(''),
    timer = useRef(0)
  const items = doc.items
  const current = items.some((it) => it.id === selected) ? selected : items[0]?.id
  const active = items.filter((it) => it.visible)
  const height = screen.h
  const shortcut = screen.shortcut ? 'Ctrl + Alt + L' : 'Ikon tray Layerly'
  function notify(e: unknown) {
    tell(e instanceof Error ? e.message : String(e))
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => tell(''), 3800)
  }
  function change(next: Project, key = '') {
    const now = performance.now()
    if (!key || group.current !== key || now - last.current > 900) {
      past.current = [...past.current.slice(-18), doc]
    }
    last.current = now
    group.current = key
    future.current = []
    update(next)
  }
  const last = useRef(0)
  function replace(items: Item[], key?: string) {
    change({ ...doc, items }, key)
  }
  function history(back: boolean) {
    const next = (back ? past : future).current.pop()
    if (!next) return
    ;(back ? future : past).current.push(doc)
    group.current = ''
    update(next)
  }
  async function add(kind: Item['kind'], input?: File) {
    if (items.length >= 10) {
      notify('Maksimum 10 layer per proyek.')
      return
    }
    const item: Item = {
      ...base,
      kind,
      id: crypto.randomUUID(),
      x: 390 + items.length * 14,
      y: 168 + items.length * 14,
    }
    if (kind === 'palette') {
      item.name = 'Palet baru'
      item.h = 158
    }
    if (kind === 'note') {
      item.name = 'Catatan baru'
      item.text = ''
    }
    if (kind === 'image') {
      try {
        const image = await imageFile(input ?? (await pick()))
        if (!image) return
        const ratio = Math.min(600 / image.w, (height * 0.8) / image.h)
        Object.assign(item, {
          name: image.name,
          src: image.src,
          w: image.w * ratio,
          h: image.h * ratio,
          x: (1280 - image.w * ratio) / 2,
          y: (height - image.h * ratio) / 2,
        })
      } catch (e) {
        notify(e)
        return
      }
    }
    replace([fit(item, height), ...items])
    select(item.id)
  }
  async function saveProject() {
    try {
      if (await save('project', JSON.stringify(doc))) {
        lastSaved(doc)
        notify('Proyek tersimpan.')
      }
    } catch (e) {
      notify(e)
    }
  }
  function switchDoc(p: Project) {
    past.current = []
    future.current = []
    group.current = ''
    update(p)
    lastSaved(p)
    select(p.items[0]?.id)
    confirm(undefined)
  }
  async function open(blank = false) {
    try {
      let p: Project = { version: 1, name: 'Proyek baru', items: [] }
      if (!blank) {
        const file = await pick('.layerly')
        if (!file) return
        if (file.size > 48 * 1024 * 1024) throw Error('Maksimum 48 MB.')
        p = parseProject(await file.text())
        for (const item of p.items) if (item.kind === 'image') await load(item.src)
        p.items = p.items.map((it) => fit(it, height))
      }
      if (saved !== doc) confirm(p)
      else switchDoc(p)
    } catch (e) {
      notify(e)
    }
  }
  useEffect(() => {
    if (native) void invoke('mark_dirty', { dirty: doc !== saved })
  }, [doc === saved])
  async function pin() {
    if (!native) {
      notify('Sematkan ke desktop tersedia di aplikasi Windows.')
      return
    }
    if (new Blob([JSON.stringify(active)]).size > 48 * 1024 * 1024) {
      notify('Ukuran layer aktif melebihi 48 MB. Sembunyikan beberapa gambar.')
      return
    }
    lock(true)
    try {
      await invoke('present', { pins: active })
    } catch (e) {
      notify(e)
    } finally {
      lock(false)
    }
  }
  useEffect(() => {
    if (!native) return
    const off = listen<Bounds[]>('restored', async (ev) => {
      const s = await invoke<ScreenInfo>('screen')
      view(s)
      update((old) => ({
        ...old,
        items: old.items.map((item) =>
          fit({ ...item, ...ev.payload.find((p) => p.id === item.id) }, s.h),
        ),
      }))
      past.current = []
      future.current = []
      notify('Posisi desktop sudah diterapkan ke panel.')
    })
    invoke<ScreenInfo>('screen')
      .then((s) => {
        view(s)
        const first = { ...sample, items: sample.items.map((it) => fit(it, s.h)) }
        update(first)
        lastSaved(first)
        if (s.smoke) void smokeTest()
      })
      .catch(notify)
    return () => {
      void off.then((f) => f())
    }
  }, [])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        showHelp(false)
        confirm(undefined)
      }
      if (help || pending || busy || compare) return
      const editing =
        e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
      const k = e.key.toLowerCase()
      if (e.ctrlKey) {
        if (k === 's') {
          e.preventDefault()
          void saveProject()
        }
        if (k === 'o') {
          e.preventDefault()
          void open()
        }
        if (!editing && (k === 'z' || k === 'y')) {
          e.preventDefault()
          history(k === 'z' && !e.shiftKey)
        }
      }
      if (!editing && e.key === 'Delete' && current)
        replace(items.filter((it) => it.id !== current))
    }
    function paste(e: ClipboardEvent) {
      const f = e.clipboardData?.files[0]
      if (f && !help && !pending && !compare && !busy) {
        e.preventDefault()
        void add('image', f)
      }
    }
    window.addEventListener('paste', paste)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('paste', paste)
      window.removeEventListener('keydown', key)
    }
  })
  return (
    <div className="app">
      <header>
        <div className="brand">
          <img src="/layerly.svg" alt="" />
          Layerly
        </div>
        <nav>
          <button className={!compare ? 'selected' : ''} onClick={() => mode(false)}>
            <Layers />
            Susun
          </button>
          <button className={compare ? 'selected' : ''} onClick={() => mode(true)}>
            <SplitSquareHorizontal />
            Bandingkan
          </button>
        </nav>
        <div className="top">
          <button className="ico" title="Panduan" onClick={() => showHelp(true)}>
            <CircleHelp />
          </button>
          {!compare && (
            <button className="primary" disabled={busy || !active.length} onClick={pin}>
              <Pin />
              {busy ? 'Menyiapkan…' : 'Sematkan'}
            </button>
          )}
        </div>
      </header>
      {!compare && (
        <div className="project">
          <input
            aria-label="Nama proyek"
            maxLength={60}
            value={doc.name}
            placeholder="Nama proyek"
            onChange={(e) => change({ ...doc, name: e.target.value }, 'project')}
          />
          {doc !== saved && <i aria-label="Belum disimpan" title="Belum disimpan" />}
          <div className="flex" />
          <button className="ico" title="Proyek baru" onClick={() => open(true)}>
            <FilePlus2 />
          </button>
          <button className="ico" title="Buka proyek (Ctrl+O)" onClick={() => open()}>
            <FolderOpen />
          </button>
          <button className="ico" title="Simpan proyek (Ctrl+S)" onClick={saveProject}>
            <Save />
          </button>
        </div>
      )}
      {!compare && (
        <Arrange
          items={items}
          selected={current}
          select={select}
          replace={replace}
          add={add}
          error={notify}
          height={height}
          undo={past.current.length ? () => history(true) : undefined}
          redo={future.current.length ? () => history(false) : undefined}
        />
      )}
      <Compare active={compare} notify={notify} />
      <footer>
        <Monitor />
        {compare ? 'Kedua gambar diproses lokal' : native ? 'Desktop utama' : 'Pratinjau editor'}
        <div className="flex" />
        {!compare && (
          <span>
            Buka kembali panel <kbd>{shortcut}</kbd>
          </span>
        )}
        {compare && <span>Perbandingan sementara</span>}
      </footer>
      {(help || pending) && (
        <div
          className="shade"
          onClick={() => {
            showHelp(false)
            confirm(undefined)
          }}
        >
          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              title="Tutup"
              className="ico close"
              onClick={() => {
                showHelp(false)
                confirm(undefined)
              }}
            >
              <X />
            </button>
            {help ? (
              <>
                <h2>
                  Layerly <small>0.1.0</small>
                </h2>
                <p>
                  <b>1. Susun</b> · Seret gambar ke kanvas atau tempel tangkapan layar dengan
                  Ctrl+V. Geser tiap layer dan tarik sudut kanan bawah untuk mengubah ukurannya.
                </p>
                <p>
                  <b>2. Sematkan</b> · Panel menghilang dan layer tampil di desktop. Kunci
                  mencegah perpindahan. Klik tembus meneruskan input. Klik warna pada palet untuk
                  menyalin kode HEX.
                </p>
                <p>
                  <b>3. Kembali</b> · Gunakan {shortcut} atau klik ikon tray. Simpan dengan Ctrl+S
                  sebelum keluar. Berkas .layerly menyertakan gambar dan teks proyek.
                </p>
                <p>
                  <b>Bandingkan</b> · Pilih A dan B yang sejajar, lalu tandai bagian yang boleh
                  berubah. Warna koral menunjukkan perubahan di luar area. Gambar perbandingan
                  tidak ikut disimpan ke proyek.
                </p>
              </>
            ) : (
              <>
                <h2>Ganti proyek?</h2>
                <p>Perubahan yang belum disimpan akan hilang.</p>
                <div className="actions">
                  <button onClick={() => confirm(undefined)}>Batal</button>
                  <button onClick={() => switchDoc(pending!)}>Lanjutkan</button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {toast && (
        <div className="toast" role="status" onClick={() => tell('')}>
          {toast}
        </div>
      )}
    </div>
  )
}
const isPin = native && getCurrentWindow().label.startsWith('pin-')
createRoot(document.getElementById('root')!).render(isPin ? <DesktopPin /> : <App />)
