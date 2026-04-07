// renderer/renderer.js

let pdfDoc = null;
let currentPage = 1;
let pageCount = 0;
let zoom = 1.0;
let currentTool = 'select';
let originalPdfBytes = null;

// Annotation state
const highlights = []; // { page, xRel, yRel, wRel, hRel }
const penStrokes = []; // { page, points: [{ xRel, yRel }] }
const comments = [];   // { page, xRel, yRel, text }

let isHighlighting = false;
let highlightCurrent = null; // { page, xRel, yRel, wRel, hRel }

let isPenDrawing = false;
let currentPenStroke = null;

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

let pdfCanvas;
let pdfCtx;
let annotationCanvas;
let annotationCtx;

pdfContainer.style.position = 'relative';

function ensureCanvases() {
  if (!pdfCanvas) {
    pdfCanvas = document.createElement('canvas');
    pdfCanvas.id = 'pdf-canvas';
    pdfCanvas.style.display = 'block';
    pdfContainer.innerHTML = '';
    pdfContainer.appendChild(pdfCanvas);
    pdfCtx = pdfCanvas.getContext('2d');

    // Pointer events on the PDF canvas for tools
    pdfCanvas.addEventListener('mousedown', handleMouseDown);
    pdfCanvas.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }

  if (!annotationCanvas) {
    annotationCanvas = document.createElement('canvas');
    annotationCanvas.id = 'annotation-canvas';
    annotationCanvas.style.position = 'absolute';
    annotationCanvas.style.left = '0';
    annotationCanvas.style.top = '0';
    annotationCanvas.style.pointerEvents = 'none';
    pdfContainer.appendChild(annotationCanvas);
    annotationCtx = annotationCanvas.getContext('2d');
  }

  syncAnnotationCanvasSize();
}

function syncAnnotationCanvasSize() {
  if (!pdfCanvas || !annotationCanvas) return;
  annotationCanvas.width = pdfCanvas.width;
  annotationCanvas.height = pdfCanvas.height;
}

async function renderPage(num) {
  if (!pdfDoc || !pdfjsLib) return;
  const page = await pdfDoc.getPage(num);
  const viewport = page.getViewport({ scale: zoom });
  ensureCanvases();

  pdfCanvas.height = viewport.height;
  pdfCanvas.width = viewport.width;
  syncAnnotationCanvasSize();

  const renderContext = {
    canvasContext: pdfCtx,
    viewport
  };

  await page.render(renderContext).promise;
  currentPage = num;
  statusPageEl.textContent = `Page ${currentPage} / ${pageCount}`;

  drawAnnotationsForPage(currentPage);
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

function drawAnnotationsForPage(pageNum) {
  if (!annotationCtx || !annotationCanvas) return;
  annotationCtx.clearRect(0, 0, annotationCanvas.width, annotationCanvas.height);
  const w = annotationCanvas.width;
  const h = annotationCanvas.height;

  // Draw stored highlights
  highlights
    .filter(hh => hh.page === pageNum)
    .forEach(hh => {
      annotationCtx.save();
      annotationCtx.fillStyle = 'rgba(255, 255, 0, 0.35)';
      annotationCtx.fillRect(
        hh.xRel * w,
        hh.yRel * h,
        hh.wRel * w,
        hh.hRel * h
      );
      annotationCtx.restore();
    });

  // Draw stored pen strokes
  penStrokes
    .filter(ps => ps.page === pageNum)
    .forEach(ps => {
      if (ps.points.length < 2) return;
      annotationCtx.save();
      annotationCtx.strokeStyle = 'rgba(34, 197, 94, 0.9)'; // green-ish pen
      annotationCtx.lineWidth = 2;
      annotationCtx.lineJoin = 'round';
      annotationCtx.lineCap = 'round';
      annotationCtx.beginPath();
      ps.points.forEach((pt, idx) => {
        const x = pt.xRel * w;
        const y = pt.yRel * h;
        if (idx === 0) annotationCtx.moveTo(x, y);
        else annotationCtx.lineTo(x, y);
      });
      annotationCtx.stroke();
      annotationCtx.restore();
    });

  // Draw comment markers
  comments
    .filter(c => c.page === pageNum)
    .forEach(c => {
      const x = c.xRel * w;
      const y = c.yRel * h;
      const r = 6;
      annotationCtx.save();
      annotationCtx.fillStyle = 'rgba(59, 130, 246, 0.95)'; // blue marker
      annotationCtx.beginPath();
      annotationCtx.arc(x, y, r, 0, Math.PI * 2);
      annotationCtx.fill();
      annotationCtx.restore();
    });

  // Draw current highlight preview if any
  if (highlightCurrent && highlightCurrent.page === pageNum) {
    annotationCtx.save();
    annotationCtx.fillStyle = 'rgba(253, 224, 71, 0.45)';
    annotationCtx.fillRect(
      highlightCurrent.xRel * w,
      highlightCurrent.yRel * h,
      highlightCurrent.wRel * w,
      highlightCurrent.hRel * h
    );
    annotationCtx.restore();
  }
}

function getRelativePoint(event) {
  if (!pdfCanvas) return null;
  const rect = pdfCanvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const xRel = x / pdfCanvas.width;
  const yRel = y / pdfCanvas.height;
  return { xRel, yRel };
}

function handleMouseDown(e) {
  if (!pdfDoc) return;
  const pt = getRelativePoint(e);
  if (!pt) return;

  if (currentTool === 'highlight') {
    isHighlighting = true;
    highlightCurrent = {
      page: currentPage,
      xRel: pt.xRel,
      yRel: pt.yRel,
      wRel: 0,
      hRel: 0
    };
  } else if (currentTool === 'pen') {
    isPenDrawing = true;
    currentPenStroke = {
      page: currentPage,
      points: [pt]
    };
    penStrokes.push(currentPenStroke);
  } else if (currentTool === 'comment') {
    const text = window.prompt('Comment:');
    if (text && text.trim()) {
      comments.push({
        page: currentPage,
        xRel: pt.xRel,
        yRel: pt.yRel,
        text: text.trim()
      });
      drawAnnotationsForPage(currentPage);
    }
  }
}

function handleMouseMove(e) {
  if (!pdfDoc) return;
  const pt = getRelativePoint(e);
  if (!pt) return;

  if (isHighlighting && highlightCurrent) {
    const startX = highlightCurrent.xRel;
    const startY = highlightCurrent.yRel;
    const endX = pt.xRel;
    const endY = pt.yRel;

    const xRel = Math.min(startX, endX);
    const yRel = Math.min(startY, endY);
    const wRel = Math.abs(endX - startX);
    const hRel = Math.abs(endY - startY);

    highlightCurrent.xRel = xRel;
    highlightCurrent.yRel = yRel;
    highlightCurrent.wRel = wRel;
    highlightCurrent.hRel = hRel;

    drawAnnotationsForPage(currentPage);
  } else if (isPenDrawing && currentPenStroke) {
    currentPenStroke.points.push(pt);
    drawAnnotationsForPage(currentPage);
  }
}

function handleMouseUp(_e) {
  if (isHighlighting && highlightCurrent) {
    // Finalize highlight if it has a visible size
    if (highlightCurrent.wRel > 0.001 && highlightCurrent.hRel > 0.001) {
      highlights.push({ ...highlightCurrent });
    }
    isHighlighting = false;
    highlightCurrent = null;
    drawAnnotationsForPage(currentPage);
  }

  if (isPenDrawing) {
    isPenDrawing = false;
    currentPenStroke = null;
    drawAnnotationsForPage(currentPage);
  }
}

// Basic open/save

document.getElementById('btn-open').addEventListener('click', async () => {
  const result = await window.api.openPdf();
  if (!result) return;
  const bytes = Uint8Array.from(atob(result.data), c => c.charCodeAt(0));
  fileNameEl.textContent = result.path.split(/[\\/]/).pop();
  // Reset annotations when opening a new file
  highlights.length = 0;
  penStrokes.length = 0;
  comments.length = 0;
  await loadPdfFromBytes(bytes);
});

async function exportWithAnnotations() {
  if (!originalPdfBytes || !PDFDocument) return;
  const pdfDocLib = await PDFDocument.load(originalPdfBytes);
  const pages = pdfDocLib.getPages();

  // Apply highlights
  highlights.forEach(hh => {
    const pageIndex = hh.page - 1;
    if (!pages[pageIndex]) return;
    const page = pages[pageIndex];
    const { width, height } = page.getSize();

    const rectWidth = hh.wRel * width;
    const rectHeight = hh.hRel * height;
    const x = hh.xRel * width;
    const yTop = hh.yRel * height;
    const y = height - yTop - rectHeight; // convert from top-left to PDF bottom-left

    page.drawRectangle({
      x,
      y,
      width: rectWidth,
      height: rectHeight,
      color: rgb(1, 1, 0),
      opacity: 0.35,
      borderWidth: 0
    });
  });

  // Apply pen strokes
  penStrokes.forEach(ps => {
    const pageIndex = ps.page - 1;
    if (!pages[pageIndex] || ps.points.length < 2) return;
    const page = pages[pageIndex];
    const { width, height } = page.getSize();

    for (let i = 1; i < ps.points.length; i++) {
      const p0 = ps.points[i - 1];
      const p1 = ps.points[i];
      const x0 = p0.xRel * width;
      const y0Top = p0.yRel * height;
      const y0 = height - y0Top;
      const x1 = p1.xRel * width;
      const y1Top = p1.yRel * height;
      const y1 = height - y1Top;

      page.drawLine({
        start: { x: x0, y: y0 },
        end: { x: x1, y: y1 },
        thickness: 1.5,
        color: rgb(0, 0, 0)
      });
    }
  });

  // Apply comments as small text notes
  comments.forEach(c => {
    const pageIndex = c.page - 1;
    if (!pages[pageIndex]) return;
    const page = pages[pageIndex];
    const { width, height } = page.getSize();

    const x = c.xRel * width;
    const yTop = c.yRel * height;
    const y = height - yTop - 12; // offset for text height

    page.drawText(`💬 ${c.text}`, {
      x,
      y,
      size: 10,
      color: rgb(0, 0, 0)
    });
  });

  const pdfBytes = await pdfDocLib.save();
  const base64 = btoa(String.fromCharCode(...pdfBytes));
  const defaultPath = (fileNameEl.textContent || 'document').replace(/\.pdf$/i, '-edited.pdf');
  await window.api.savePdf(defaultPath, base64);
}

// Save button

document.getElementById('btn-save').addEventListener('click', async () => {
  await exportWithAnnotations();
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
