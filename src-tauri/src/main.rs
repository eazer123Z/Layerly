#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{collections::HashSet, fs, sync::Mutex};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

type ResultOf<T> = Result<T, String>;
const LIMIT: usize = 48 * 1024 * 1024;
const MAX_PINS: usize = 10;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[derive(Clone, Serialize, Deserialize)]
struct Pin {
    id: String,
    x: f64,
    y: f64,
    w: f64,
    h: f64,
    through: bool,
    locked: bool,
    #[serde(flatten)]
    body: serde_json::Map<String, Value>,
}

#[derive(Clone, Copy, Default)]
struct Surface {
    x: i32,
    y: i32,
    scale: f64,
    height: f64,
}
fn surface(app: &AppHandle) -> ResultOf<Surface> {
    let monitor = app
        .primary_monitor()
        .map_err(err)?
        .ok_or("Monitor tidak tersedia")?;
    let area = monitor.work_area();
    let scale = f64::from(area.size.width) / 1280.;
    if scale <= 0. {
        return Err("Ukuran layar tidak valid".into());
    }
    Ok(Surface {
        x: area.position.x,
        y: area.position.y,
        scale,
        height: f64::from(area.size.height) / scale,
    })
}

#[derive(Default)]
struct Session {
    surface: Surface,
    pins: Vec<Pin>,
    ready: HashSet<String>,
    dirty: bool,
    shortcut: bool,
}
type Desktop = Mutex<Session>;
fn panel(window: &WebviewWindow) -> ResultOf<()> {
    if window.label() != "main" {
        Err("Hanya tersedia di panel".into())
    } else {
        Ok(())
    }
}

#[tauri::command]
fn mark_dirty(app: AppHandle, window: WebviewWindow, dirty: bool) -> ResultOf<()> {
    panel(&window)?;
    app.state::<Desktop>().lock().unwrap().dirty = dirty;
    Ok(())
}

fn request_exit(app: &AppHandle) {
    let ask = {
        let state = app.state::<Desktop>();
        let state = state.lock().unwrap();
        state.dirty || !state.pins.is_empty()
    };
    if ask {
        restore(app);
        let mut dialog=rfd::MessageDialog::new()
            .set_level(rfd::MessageLevel::Warning)
            .set_title("Keluar dari Layerly?")
            .set_description("Perubahan yang belum disimpan akan hilang. Pilih No untuk kembali dan simpan dengan Ctrl+S. Tetap keluar?")
            .set_buttons(rfd::MessageButtons::YesNo);
        if let Some(main) = app.get_webview_window("main") {
            dialog = dialog.set_parent(&main);
        }
        if dialog.show() != rfd::MessageDialogResult::Yes {
            return;
        }
    }
    app.exit(0);
}

#[tauri::command]
fn copy_swatch(window: WebviewWindow, color: String) -> ResultOf<()> {
    if !window.label().starts_with("pin-")
        || color.len() != 7
        || !color.starts_with('#')
        || !color[1..].bytes().all(|c| c.is_ascii_hexdigit())
    {
        return Err("Kode warna tidak valid".into());
    }
    clipboard_win::set_clipboard_string(&color).map_err(err)
}

fn smoke() -> bool {
    std::env::args_os().any(|a| a == "--smoke-test")
}
#[tauri::command]
fn screen(app: AppHandle) -> ResultOf<Value> {
    let s = surface(&app)?;
    let shortcut = app.state::<Desktop>().lock().unwrap().shortcut;
    Ok(json!({"h":s.height,"shortcut":shortcut,"smoke":smoke()}))
}

#[link(name = "user32")]
extern "system" {
    fn SetWindowPos(hwnd: isize, after: isize, x: i32, y: i32, w: i32, h: i32, flags: u32) -> i32;
    fn GetWindowLongW(hwnd: isize, index: i32) -> i32;
}

// Raise back to front in the topmost group without activating any pin.
fn restack(app: &AppHandle, count: usize) -> ResultOf<()> {
    for i in (0..count).rev() {
        let w = app
            .get_webview_window(&format!("pin-{i}"))
            .ok_or("Layer sudah ditutup")?;
        let hwnd = w.hwnd().map_err(err)?.0 as isize;
        // HWND_TOPMOST, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE | SWP_NOOWNERZORDER
        if unsafe { SetWindowPos(hwnd, -1, 0, 0, 0, 0, 0x0213) } == 0 {
            return Err(err(std::io::Error::last_os_error()));
        }
    }
    Ok(())
}

fn restore(app: &AppHandle) {
    let (pins, s) = {
        let state = app.state::<Desktop>();
        let mut state = state.lock().unwrap();
        state.ready.clear();
        (std::mem::take(&mut state.pins), state.surface)
    };
    let mut bounds = vec![];
    for (i, pin) in pins.iter().enumerate() {
        if let Some(w) = app.get_webview_window(&format!("pin-{i}")) {
            if let (Ok(p), Ok(size)) = (w.outer_position(), w.inner_size()) {
                bounds.push(
                    json!({"id":pin.id,"x":(p.x-s.x) as f64/s.scale,"y":(p.y-s.y) as f64/s.scale,
                    "w":size.width as f64/s.scale,"h":size.height as f64/s.scale}),
                );
            }
            let _ = w.destroy();
        }
    }
    if let Some(main) = app.get_webview_window("main") {
        if matches!(main.current_monitor(), Ok(None)) {
            let _ = main.center();
        }
        let _ = main.show();
        let _ = main.unminimize();
        let _ = main.set_focus();
        if !pins.is_empty() {
            let _ = main.emit("restored", bounds);
        }
    }
}

#[tauri::command]
fn edit(app: AppHandle) {
    restore(&app);
}

#[tauri::command]
fn pin_content(app: AppHandle, window: WebviewWindow) -> ResultOf<Pin> {
    let i: usize = window
        .label()
        .strip_prefix("pin-")
        .and_then(|n| n.parse().ok())
        .ok_or("Layer invalid")?;
    let pin = app.state::<Desktop>().lock().unwrap().pins.get(i).cloned();
    pin.ok_or_else(|| "Layer tidak ada".into())
}

fn make_windows(app: &AppHandle, s: Surface, pins: &[Pin]) -> ResultOf<()> {
    for (i, p) in pins.iter().enumerate() {
        let win = WebviewWindowBuilder::new(
            app,
            format!("pin-{i}"),
            WebviewUrl::App("index.html".into()),
        )
        .title(format!("Layerly · {}", i + 1))
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .focusable(false)
        .visible(false)
        .resizable(!p.locked && !p.through)
        .min_inner_size(90., 54.)
        .disable_drag_drop_handler()
        .build()
        .map_err(err)?;
        let px = |v: f64| (v * s.scale).round() as i32;
        win.set_position(PhysicalPosition::new(s.x + px(p.x), s.y + px(p.y)))
            .map_err(err)?;
        win.set_size(PhysicalSize::new(px(p.w) as u32, px(p.h) as u32))
            .map_err(err)?;
        win.set_ignore_cursor_events(p.through).map_err(err)?;
    }
    for i in (0..pins.len()).rev() {
        let w = app
            .get_webview_window(&format!("pin-{i}"))
            .ok_or("Aktivasi dibatalkan")?;
        w.show().map_err(err)?;
    }
    restack(app, pins.len())?;
    app.get_webview_window("main")
        .ok_or("Panel tidak ada")?
        .hide()
        .map_err(err)
}

#[tauri::command]
async fn present(app: AppHandle, window: WebviewWindow, pins: Vec<Pin>) -> ResultOf<()> {
    panel(&window)?;
    if pins.is_empty() || pins.len() > MAX_PINS {
        return Err("Tampilkan 1–10 layer".into());
    }
    let s = surface(&app)?;
    for p in &pins {
        if !(50.0..=5000.).contains(&p.w)
            || !(30.0..=5000.).contains(&p.h)
            || p.x.abs() > 10000.
            || p.y.abs() > 10000.
        {
            return Err("Ukuran atau posisi layer tidak valid".into());
        }
    }
    {
        let state = app.state::<Desktop>();
        let mut state = state.lock().unwrap();
        if !state.pins.is_empty() {
            return Err("Desktop masih aktif".into());
        }
        state.surface = s;
        state.pins = pins.clone();
    }
    let result = make_windows(&app, s, &pins);
    if result.is_err() {
        restore(&app);
    }
    result
}

#[tauri::command]
fn rendered(app: AppHandle, window: WebviewWindow) {
    if !smoke() || !window.label().starts_with("pin-") {
        return;
    }
    app.state::<Desktop>()
        .lock()
        .unwrap()
        .ready
        .insert(window.label().to_owned());
}

#[tauri::command]
fn check_pins(app: AppHandle, window: WebviewWindow) -> ResultOf<bool> {
    panel(&window)?;
    if !smoke() {
        return Err("Hanya untuk pengujian".into());
    }
    let state = app.state::<Desktop>();
    let pins = {
        let state = state.lock().unwrap();
        if state.ready.len() != 3 {
            return Ok(false);
        }
        state.pins.clone()
    };
    for (i, p) in pins.iter().enumerate() {
        let w = app
            .get_webview_window(&format!("pin-{i}"))
            .ok_or("Missing window")?;
        let hwnd = w.hwnd().map_err(err)?.0 as isize;
        // GWL_EXSTYLE, WS_EX_TRANSPARENT | WS_EX_LAYERED and WS_EX_TOPMOST.
        let flags = unsafe { GetWindowLongW(hwnd, -20) };
        if !w.is_visible().map_err(err)?
            || (flags & 0x80020 == 0x80020) != p.through
            || flags & 8 == 0
        {
            return Ok(false);
        }
    }
    restore(&app);
    Ok(true)
}
#[tauri::command]
fn finish_check(app: AppHandle, window: WebviewWindow, ok: bool) {
    if smoke() && panel(&window).is_ok() {
        app.exit(if ok && window.is_visible().unwrap_or(false) {
            42
        } else {
            2
        });
    }
}

#[tauri::command]
async fn save_file(window: WebviewWindow, kind: String, data: String) -> ResultOf<bool> {
    panel(&window)?;
    if data.len() > LIMIT * 2 {
        return Err("Berkas terlalu besar".into());
    }
    let (ext, name, bytes) = match kind.as_str() {
        "project" if data.len() <= LIMIT => ("layerly", "Proyek.layerly", data.into_bytes()),
        "png" => (
            "png",
            "Layerly-diff.png",
            STANDARD.decode(data).map_err(err)?,
        ),
        _ => return Err("Format tidak sesuai atau proyek melebihi 48 MB".into()),
    };
    let path = rfd::FileDialog::new()
        .set_parent(&window)
        .add_filter("Layerly", &[ext])
        .set_file_name(name)
        .save_file();
    if let Some(path) = path {
        if path
            .extension()
            .and_then(|s| s.to_str())
            .is_none_or(|s| !s.eq_ignore_ascii_case(ext))
        {
            return Err(format!("Gunakan ekstensi .{ext}"));
        }
        fs::write(path, bytes).map_err(err)?;
        return Ok(true);
    }
    Ok(false)
}

fn main() {
    tauri::Builder::default()
        .manage(Desktop::default())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            let open = MenuItem::with_id(app, "open", "Buka panel Layerly", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Keluar", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Layerly · Buka panel")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => restore(app),
                    "quit" => request_exit(app),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if matches!(
                        event,
                        TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        }
                    ) {
                        restore(tray.app_handle());
                    }
                })
                .build(app)?;
            let bound = app
                .global_shortcut()
                .on_shortcut("Ctrl+Alt+L", |app, _, event| {
                    if event.state == ShortcutState::Pressed {
                        restore(app);
                    }
                })
                .is_ok();
            app.state::<Desktop>().lock().unwrap().shortcut = bound;
            Ok(())
        })
        .on_window_event(|w, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if w.label() == "main" {
                    api.prevent_close();
                    request_exit(w.app_handle());
                } else {
                    api.prevent_close();
                    restore(w.app_handle());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            screen,
            present,
            copy_swatch,
            mark_dirty,
            edit,
            pin_content,
            save_file,
            rendered,
            check_pins,
            finish_check
        ])
        .run(tauri::generate_context!())
        .expect("Layerly gagal dimulai");
}
