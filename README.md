# PDF Editor Windows

A modern, minimal PDF viewer and basic editor designed for **Windows 11** using **Electron**, **pdf.js**, and **pdf-lib**.

This project is a solid, production-ready starter that you can extend into a full-featured desktop PDF editor (annotations, page operations, and more).

## Features

- **Run natively on Windows 11** via Electron (also works on macOS / Linux).
- **Open local PDF files** using the system file dialog.
- **High-quality rendering** powered by Mozilla **pdf.js**.
- **Page navigation** with a left sidebar showing page entries.
- **Zoom controls** with keyboard shortcuts and status bar.
- **Simple export demo** using **pdf-lib** – saves a copy with a highlighted region added to the first page, showing how to programmatically edit the PDF.
- **Keyboard shortcuts** for faster workflow:
  - `Ctrl + O` – Open PDF.
  - `Ctrl + S` – Save As (export with demo highlight).
  - `V / H / P / C` – Switch between Select / Highlight / Pen / Comment tools (tools are wired in the UI, ready for you to implement richer behaviors).

The UI/UX layout and code structure are designed so you can gradually add:

- Real text highlights, underlines, and strike-throughs.
- Freehand pen drawing and shapes.
- Sticky note comments and side-panel comment threads.
- Page-level actions like reorder, duplicate, delete, or merge.

## Tech Stack

- **Electron** – desktop shell, menus, and file dialogs.
- **HTML / CSS / JavaScript** – renderer UI, no build step required.
- **[pdf.js](https://mozilla.github.io/pdf.js/)** (via CDN) – rendering PDF pages onto a `<canvas>` element.
- **[pdf-lib](https://pdf-lib.js.org/)** (via CDN) – reading and writing PDF files (adding highlights, shapes, text, etc.).

This architecture follows pdf.js documentation for browser-based rendering and pdf-lib guidance for programmatic PDF manipulation.[web:6][web:11][web:14]

## Project Structure

```text
pdf_editor_windows/
  package.json        # Electron app metadata and scripts
  main.js             # Electron main process (window + dialogs + IPC)
  preload.js          # Secure bridge exposing `window.api` to the renderer
  LICENSE             # MIT license
  renderer/
    index.html        # Main UI layout and script includes
    styles.css        # Windows 11-inspired dark UI styling
    renderer.js       # pdf.js + pdf-lib integration and UI behavior
```

## Getting Started

### 1. Prerequisites

- **Node.js** 18+ (recommended)
- **npm** (bundled with Node.js)
- **Windows 11** (project is tailored for Windows, though Electron can run on macOS/Linux too)

### 2. Install dependencies

```bash
npm install
```

This installs Electron locally (as a dev dependency).

### 3. Run the app (development)

```bash
npm start
```

Electron will launch and load `renderer/index.html` in the main window.

### 4. Usage

1. Click **Open (Ctrl+O)** and choose a local `.pdf` file.
2. The first page will render in the center workspace.
3. Use the **Pages** sidebar to switch pages, and **Zoom** controls to adjust the view.
4. Click **Save As (Ctrl+S)** to export a copy with a sample highlight rectangle added to the first page.

> Note: The current save behavior demonstrates how to modify and write PDFs with pdf-lib. It is intentionally simple so you can see where to insert more advanced annotation and editing logic.

## UI / UX Design

The interface is intentionally clean and familiar to Windows 11 users:

- **Top app bar** with app name, current file name, and toolbar.
- **Left sidebar** listing pages (ready to be extended with real thumbnails and drag-and-drop reordering).
- **Center workspace** with a canvas-based PDF viewer and subtle depth/shadow.
- **Right sidebar** for current tool and future properties / comments.
- **Bottom status bar** showing page index and zoom level.

Design principles:

- High-contrast dark theme with neutral surfaces and a single cyan accent color.
- Rounded controls and soft shadows to match the Fluent Design direction in Windows 11.[web:5]
- Small, focused tool groups for low cognitive load.

## Extending the Editor

The codebase is structured so you can grow it into a professional PDF editor. Some ideas:

### Annotations

- Track an in-memory list of annotations (page, type, geometry, style).
- Draw annotation overlays on top of the canvas using absolutely positioned `<div>`s or an `<svg>` overlay.
- On export, map those annotations into pdf-lib drawing commands (`drawRectangle`, `drawLine`, `drawText`, etc.).[web:6]

### Page Management

- Replace the simple "Page N" entries with small thumbnails rendered via pdf.js at a low scale.
- Add right-click context menus for **Duplicate Page**, **Delete Page**, **Insert Blank Page**, and implement these via pdf-lib page APIs.

### App Packaging

- Integrate a packaging solution such as `electron-builder` or `electron-forge` to create a signed installer (`.exe`) for distribution on Windows.

## Keyboard Shortcuts

- `Ctrl + O` – Open a PDF file.
- `Ctrl + S` – Save As (export demo highlight).
- `V` – Select tool.
- `H` – Highlight tool.
- `P` – Pen tool.
- `C` – Comment tool.

You can easily extend these or add localized shortcuts as needed.

## Security Notes

- A `preload.js` script exposes a narrow `window.api` surface so the renderer never accesses Node.js APIs directly, following Electron security best practices.[web:8]
- A restrictive Content Security Policy (CSP) is set in `index.html` to limit allowed script and style origins.

## Roadmap

- Real highlight / pen / comment implementations mapped to pdf-lib.
- Page thumbnails with drag-and-drop reordering.
- Merge / split / extract pages.
- Form filling and basic text editing.
- Light theme and user settings persistence.

## License

This project is released under the **MIT License**. You can freely use it as a base for personal or commercial projects.
