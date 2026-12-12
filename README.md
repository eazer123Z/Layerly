<p align="center"><img src="public/layerly.svg" width="76" alt=""></p>
<h1 align="center">Layerly</h1>
<p align="center">Keep references above your work. Catch accidental changes before you ship.</p>
<p align="center">
  <a href="https://github.com/eazer123Z/Layerly/releases/latest"><strong>Download for Windows x64</strong></a>
  · <a href="docs/panduan.md">Panduan Indonesia</a>
  · <a href="https://github.com/eazer123Z/Layerly/actions/workflows/windows.yml">Windows builds</a>
</p>

A designer asks for a green headline. The revised poster looks right, but the event date has quietly moved from 18 to 19 May. Layerly lets you keep the brief in sight, then check what actually changed.

## Try the included example

1. Start Layerly and click **Sematkan**. The poster, note and palette become independent always-on-top windows. Move them above your editor. Click a swatch to copy its hex code.
2. Press **Ctrl+Alt+L** or use the tray icon to return to **Susun**. Select a layer, change its opacity or turn on **Klik tembus** to interact with the app beneath it when pinned.
3. Open **Bandingkan** and drag the divider. Switch to **Peta perubahan** to see the edited title in lime and the unexpected date change in coral.

![Comparison map highlighting an unexpected date change outside the approved title area](docs/changes.jpg)

## Install

Download the [latest release](https://github.com/eazer123Z/Layerly/releases/latest). Choose the **setup** executable for a per-user install, or the **standalone** executable to run directly on Windows 10 or 11 x64 with Microsoft Edge WebView2 Runtime. The UI is in Indonesian.

These builds are unsigned. Windows may show an unknown publisher warning. Compare the file hash with the release's SHA256SUMS.txt. In PowerShell, run `Get-FileHash .\Layerly-0.1.0-windows-x64.exe` for the standalone build.

## Use your own material

| Task | Control |
| --- | --- |
| Add a reference | **Gambar**, drag an image into the canvas, or **Win+Shift+S** then **Ctrl+V** |
| Edit a layout | Drag a layer, resize from its lower right, or use **Naik** and **Turun** to reorder |
| Protect a position | Click the padlock. **Klik tembus** controls pointer input separately |
| Undo and redo | **Ctrl+Z** and **Ctrl+Y** in Susun |
| Save or reopen the layout | **Ctrl+S** and **Ctrl+O** |
| Review a revision | Choose images A and B, select **Tandai area**, then drag a rectangle |
| Export the color-coded map | **Ekspor peta PNG** |

Project files contain the layout, notes, palette and embedded user images in readable JSON. Save explicitly before closing. Comparison images are temporary and separate from the saved layout. Processing runs locally without a server, account or AI service.

## How it works

- [React editor](src/main.tsx) manages the working layout, undo history and project files. [Project validation](src/project.ts) restricts imported images to supported data URLs and the built-in example.
- [Tauri and Rust](src-tauri/src/main.rs) create one window per visible layer, map canvas coordinates to the primary work area and apply native stacking. Returning to the editor collects window positions and sizes.
- [Comparison worker](src/diff.worker.ts) reads two aligned frames composited on white. A pixel changes when its largest absolute RGB channel difference exceeds the tolerance. The [comparison code](src/layerly.ts) counts those changes inside and outside one rectangle. The result does not infer intent.

### Limits in 0.1

Layout targets one primary display and up to ten layers. Moving across displays with different scaling can change sizing. Images must be PNG, JPEG or WebP, up to 16 MiB, 16 megapixels and 8192 pixels per side. Project files are limited to 48 MiB. For comparison, match the resolution, crop and zoom first. Compression and antialiasing can produce differences.

## Build from source

Use Windows x64, Node.js 24, Rust stable with the MSVC toolchain, Visual Studio C++ Build Tools, Windows SDK and WebView2 Runtime.

```powershell
npm ci
npm test
npm run tauri -- dev
```

To build the standalone application and NSIS installer, run `./scripts/build.ps1` in PowerShell 7.4 or newer. It runs the test suite, builds the app and launches a desktop smoke test. Outputs go to `out/`. For browser-only editor development, `npm run dev` starts Vite. Desktop pins require Tauri.

[Windows workflow](.github/workflows/windows.yml) · [Manual checks](docs/testing.md) · [Interface credits](docs/credits.md)
