// renderer/renderer.js

let pdfDoc = null;
let currentPage = 1;
let pageCount = 0;
let zoom = 1.0;
let currentTool = 'select';
let originalPdfBytes = null;

// pdf.js global (from cdnjs UMD build)
const pdfjsLib = window.pdfjsLib;
if (pdfjsLib && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.7.570/pdf.worker.min.js';
} else {
  console.error('pdf.js library not found on window.pdfjsLib');
}

// pdf-lib global (from unpkg UMD build)
let PDFDocument, rgb;
if (window.PDFLib) {
  ({ PDFDocument, rgb } = window.PDFLib);
} else {
  console.error('pdf-lib library not found on window.PDFLib');
}

const fileNameEl = document.getElementById('file-name');
const pdfContainer = document.getElementById('pdf-container');
const thumbnailsEl = document.getElementById('thumbnails');
const statusPageEl = document.getElementById('status-page');
const statusZoomEl = document.getElementById('status-zoom');
const zoomLabelEl = document.getElementById('zoom-label');
const currentToolEl = document.getElementById('current-tool');

let canvas;
let ctx;

function ensureCanvas() {
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'pdf-canvas';
    pdfContainer.innerHTML = '';
    pdfContainer.appendChild(canvas);
    ctx = canvas.getContext('2d');
  }
}

async function renderPage(num) {
  if (!pdfDoc || !pdfjsLib) return;
  const page = await pdfDoc.getPage(num);
  const viewport = page.getViewport({ scale: zoom });
  ensureCanvas();
  canvas.height = viewport.height;
  canvas.width = viewport.width;

  const renderContext = {
    canvasContext: ctx,
    viewport
  };

  await page.render(renderContext).promise;
  currentPage = num;
  statusPageEl.textContent = `Page ${currentPage} / ${pageCount}`;
}

async function loadPdfFromBytes(bytes) {
  if (!pdfjsLib) return;
  originalPdfBytes = bytes;
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  pdfDoc = await loadingTask.promise;
  pageCount = pdfDoc.numPages;
  buildThumbnails();
  await renderPage(1);
}

function buildThumbnails() {
  thumbnailsEl.innerHTML = '';
  for (let i = 1; i <= pageCount; i++) {
    const btn = document.createElement('button');
    btn.className = 'thumb';
    if (i === currentPage) btn.classList.add('active');
    btn.textContent = `Page ${i}`;
    btn.addEventListener('click', async () => {
      currentPage = i;
      document.querySelectorAll('.thumb').forEach(el => el.classList.remove('active'));
      btn.classList.add('active');
      await renderPage(i);
    });
    thumbnailsEl.appendChild(btn);
  }
}

function setZoom(newZoom) {
  zoom = Math.min(Math.max(newZoom, 0.5), 3.0);
  zoomLabelEl.textContent = `${Math.round(zoom * 100)}%`;
  statusZoomEl.textContent = `Zoom: ${Math.round(zoom * 100)}%`;
  if (pdfDoc) renderPage(currentPage);
}

function setTool(tool) {
  currentTool = tool;
  currentToolEl.textContent = tool.charAt(0).toUpperCase() + tool.slice(1);
  document.querySelectorAll('.tool-button').forEach(btn => btn.classList.remove('active'));
  const btn = document.querySelector(`button[data-tool="${tool}"]`);
  if (btn) btn.classList.add('active');
}

// Basic open/save

document.getElementById('btn-open').addEventListener('click', async () => {
  const result = await window.api.openPdf();
  if (!result) return;
  const bytes = Uint8Array.from(atob(result.data), c => c.charCodeAt(0));
  fileNameEl.textContent = result.path.split(/[\\/]/).pop();
  await loadPdfFromBytes(bytes);
});

async function exportWithSimpleHighlight() {
  if (!originalPdfBytes || !PDFDocument) return;
  const pdfDocLib = await PDFDocument.load(originalPdfBytes);
  const pages = pdfDocLib.getPages();
  const firstPage = pages[0];
  const { width, height } = firstPage.getSize();

  // Demo highlight rectangle near top of first page
  firstPage.drawRectangle({
    x: 50,
    y: height - 140,
    width: width - 100,
    height: 40,
    color: rgb(1, 1, 0),
    opacity: 0.35,
    borderWidth: 0
  });

  const pdfBytes = await pdfDocLib.save();
  const base64 = btoa(String.fromCharCode(...pdfBytes));
  const defaultPath = (fileNameEl.textContent || 'document').replace(/\.pdf$/i, '-edited.pdf');
  await window.api.savePdf(defaultPath, base64);
}

// Save button

document.getElementById('btn-save').addEventListener('click', async () => {
  await exportWithSimpleHighlight();
});

// Zoom controls

document.getElementById('zoom-in').addEventListener('click', () => setZoom(zoom + 0.1));
document.getElementById('zoom-out').addEventListener('click', () => setZoom(zoom - 0.1));

// Tool buttons

document.querySelectorAll('.tool-button').forEach(btn => {
  btn.addEventListener('click', () => {
    const tool = btn.getAttribute('data-tool');
    if (tool) setTool(tool);
  });
});

// Keyboard shortcuts

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key.toLowerCase() === 'o') {
    e.preventDefault();
    document.getElementById('btn-open').click();
  }
  if (e.ctrlKey && e.key.toLowerCase() === 's') {
    e.preventDefault();
    document.getElementById('btn-save').click();
  }
  if (e.key.toLowerCase() === 'v') setTool('select');
  if (e.key.toLowerCase() === 'h') setTool('highlight');
  if (e.key.toLowerCase() === 'p') setTool('pen');
  if (e.key.toLowerCase() === 'c') setTool('comment');
});
