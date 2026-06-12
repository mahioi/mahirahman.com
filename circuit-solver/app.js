/**
 * Circuit Solver UI — canvas-based circuit editor
 * Components snap to a 20px grid. Each component has two endpoints (nodeA, nodeB).
 */

const GRID = 20;
const COMP_LEN = 80; // default component length in px

let canvas, ctx, wrapper;
let components = [];
let wires = [];
let selectedId = null;
let activeTool = 'select';
let pendingType = null; // component being placed from palette
let wireStart = null;   // {x, y} snapped
let isDragging = false;
let dragMoved = false;
let dragOffset = { x: 0, y: 0 };
let undoStack = [];
let nodeCounter = 0;
let compCounter = 0;
const solver = new CircuitSolver();

// ── Utility ──────────────────────────────────────────────────────────────────
function snap(v) { return Math.round(v / GRID) * GRID; }
function uid() { return 'c' + (++compCounter); }
function nodeId() { return 'n' + (++nodeCounter); }

function ptDist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

// ── Canvas setup ─────────────────────────────────────────────────────────────
function initCanvas() {
  canvas = document.getElementById('circuitCanvas');
  ctx = canvas.getContext('2d');
  wrapper = document.getElementById('canvasWrapper');

  function resize() {
    canvas.width = wrapper.clientWidth;
    canvas.height = wrapper.clientHeight;
    render();
  }
  new ResizeObserver(resize).observe(wrapper);
  resize();
}

// ── Coordinate helpers ────────────────────────────────────────────────────────
function canvasCoords(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: snap(e.clientX - r.left),
    y: snap(e.clientY - r.top)
  };
}

// ── State helpers ─────────────────────────────────────────────────────────────
function saveUndo() {
  undoStack.push(JSON.stringify({ components, wires, nodeCounter, compCounter }));
  if (undoStack.length > 40) undoStack.shift();
}

function undo() {
  if (!undoStack.length) return;
  const state = JSON.parse(undoStack.pop());
  components = state.components;
  wires = state.wires;
  nodeCounter = state.nodeCounter;
  compCounter = state.compCounter;
  selectedId = null;
  render();
  updateStatus();
}

function clearAll() {
  saveUndo();
  components = [];
  wires = [];
  selectedId = null;
  wireStart = null;
  document.getElementById('canvasPlaceholder').style.display = '';
  clearResults();
  render();
  updateStatus();
}

// ── Component creation ────────────────────────────────────────────────────────
function createComponent(type, x, y) {
  const id = uid();
  const na = nodeId(), nb = nodeId();
  const defaults = {
    resistor: { label: 'R', value: '1000', unit: 'Ω' },
    vsource: { label: 'Vs', value: '5', unit: 'V' },
    isource: { label: 'Is', value: '0.001', unit: 'A' },
    wire: { label: '', value: '', unit: '' },
    ground: { label: 'GND', value: '', unit: '' },
    node: { label: 'N', value: '', unit: '' },
  };
  const d = defaults[type] || {};

  if (type === 'ground') {
    return { id, type, x, y, nodeA: na, label: d.label };
  }
  if (type === 'node') {
    return { id, type, x, y, nodeA: na, label: 'N' + compCounter };
  }

  // Horizontal component: nodeA on left, nodeB on right
  return {
    id, type,
    x1: x, y1: y,
    x2: x + COMP_LEN, y2: y,
    nodeA: na, nodeB: nb,
    label: d.label + compCounter,
    value: d.value, unit: d.unit,
    rotation: 0,
  };
}

// ── Wire creation ─────────────────────────────────────────────────────────────
function createWire(x1, y1, x2, y2) {
  const id = uid();
  const na = resolveNode(x1, y1) || nodeId();
  const nb = resolveNode(x2, y2) || nodeId();
  // Merge nodes
  mergeNodesAt(x1, y1, na);
  mergeNodesAt(x2, y2, nb);
  return { id, type: 'wire', x1, y1, x2, y2, nodeA: na, nodeB: nb };
}

// Find existing node at a given grid point (optionally skipping one component)
function resolveNode(x, y, excludeId) {
  for (const c of components) {
    if (c.id === excludeId) continue;
    if (c.type === 'ground' && c.x === x && c.y === y) return c.nodeA;
    if (c.type === 'node' && c.x === x && c.y === y) return c.nodeA;
    if (c.x1 !== undefined) {
      if (c.x1 === x && c.y1 === y) return c.nodeA;
      if (c.x2 === x && c.y2 === y) return c.nodeB;
    }
  }
  for (const w of wires) {
    if (w.id === excludeId) continue;
    if (w.x1 === x && w.y1 === y) return w.nodeA;
    if (w.x2 === x && w.y2 === y) return w.nodeB;
  }
  return null;
}

// Connect a freshly placed component's endpoints to any coincident nodes
function adoptNodesAt(c) {
  if (c.x1 !== undefined) {
    const a = resolveNode(c.x1, c.y1, c.id);
    if (a) c.nodeA = a;
    const b = resolveNode(c.x2, c.y2, c.id);
    if (b) c.nodeB = b;
  } else if (c.x !== undefined) {
    const a = resolveNode(c.x, c.y, c.id);
    if (a) c.nodeA = a;
  }
}

// After a component moves: give it fresh nodes (dropping stale connections),
// then re-connect any endpoints that now coincide with other elements
function reassignAndAdopt(c) {
  if (c.x1 !== undefined) {
    c.nodeA = nodeId();
    c.nodeB = nodeId();
  } else if (c.x !== undefined) {
    c.nodeA = nodeId();
  }
  adoptNodesAt(c);
}

// Propagate a node id to all endpoints at this grid point
function mergeNodesAt(x, y, nodeId) {
  for (const c of components) {
    if (c.type === 'ground' && c.x === x && c.y === y) c.nodeA = nodeId;
    if (c.type === 'node' && c.x === x && c.y === y) c.nodeA = nodeId;
    if (c.x1 !== undefined) {
      if (c.x1 === x && c.y1 === y) c.nodeA = nodeId;
      if (c.x2 === x && c.y2 === y) c.nodeB = nodeId;
    }
  }
  for (const w of wires) {
    if (w.x1 === x && w.y1 === y) w.nodeA = nodeId;
    if (w.x2 === x && w.y2 === y) w.nodeB = nodeId;
  }
}

// ── Hit testing ───────────────────────────────────────────────────────────────
function hitTest(x, y) {
  // Check components (reverse order for top-most)
  for (let i = components.length - 1; i >= 0; i--) {
    const c = components[i];
    if (c.type === 'ground' || c.type === 'node') {
      if (ptDist(x, y, c.x, c.y) < 12) return c;
    } else {
      const mx = (c.x1 + c.x2) / 2;
      const my = (c.y1 + c.y2) / 2;
      if (ptDist(x, y, mx, my) < 30) return c;
    }
  }
  // Check wires
  for (let i = wires.length - 1; i >= 0; i--) {
    const w = wires[i];
    if (distToSegment(x, y, w.x1, w.y1, w.x2, w.y2) < 6) return w;
  }
  return null;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return ptDist(px, py, x1, y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return ptDist(px, py, x1 + t * dx, y1 + t * dy);
}

// ── Rendering ─────────────────────────────────────────────────────────────────
function render() {
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // Grid dots
  ctx.fillStyle = 'rgba(100,120,180,0.12)';
  for (let x = 0; x <= W; x += GRID) {
    for (let y = 0; y <= H; y += GRID) {
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }

  // Wires
  for (const w of wires) drawWire(w);

  // Components
  for (const c of components) drawComponent(c);

  // Wire-in-progress
  if (wireStart && activeTool === 'wire') {
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(wireStart.x, wireStart.y);
    ctx.lineTo(wireStart.px ?? wireStart.x, wireStart.py ?? wireStart.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawWire(w) {
  const sel = w.id === selectedId;
  ctx.strokeStyle = sel ? '#60a5fa' : '#94a3b8';
  ctx.lineWidth = sel ? 2.5 : 2;
  ctx.beginPath();
  ctx.moveTo(w.x1, w.y1);
  ctx.lineTo(w.x2, w.y2);
  ctx.stroke();
  // Endpoint dots
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath(); ctx.arc(w.x1, w.y1, 3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(w.x2, w.y2, 3, 0, Math.PI * 2); ctx.fill();
}

function drawComponent(c) {
  ctx.save();
  const sel = c.id === selectedId;
  const accentColor = '#60a5fa';
  const lineColor = sel ? accentColor : '#cbd5e1';
  ctx.strokeStyle = lineColor;
  ctx.fillStyle = lineColor;
  ctx.lineWidth = sel ? 2.5 : 2;

  if (c.type === 'ground') {
    drawGround(c.x, c.y, sel);
  } else if (c.type === 'node') {
    drawNode(c.x, c.y, c.label, sel);
  } else {
    const mx = (c.x1 + c.x2) / 2;
    const my = (c.y1 + c.y2) / 2;
    const angle = Math.atan2(c.y2 - c.y1, c.x2 - c.x1);
    ctx.translate(mx, my);
    ctx.rotate(angle);

    // Use the component's actual span so leads reach the endpoints
    const halfLen = (ptDist(c.x1, c.y1, c.x2, c.y2) || COMP_LEN) / 2;
    if (c.type === 'resistor') drawResistor(halfLen, sel);
    else if (c.type === 'vsource') drawVSource(halfLen, c.value, sel);
    else if (c.type === 'isource') drawISource(halfLen, c.value, sel);
    else if (c.type === 'wire') drawWireSeg(halfLen);

    // Label + value: above for horizontal components, beside for vertical
    ctx.rotate(-angle);
    const vertical = Math.abs(Math.sin(angle)) > 0.7;
    const labelColor = sel ? accentColor : '#e2e8f0';
    const valueColor = sel ? accentColor : '#94a3b8';
    if (vertical) {
      ctx.textAlign = 'right';
      ctx.font = '500 11px Inter, sans-serif';
      ctx.fillStyle = labelColor;
      if (c.label) ctx.fillText(c.label, -26, 0);
      if (c.value && c.type !== 'wire') {
        ctx.font = '400 10px JetBrains Mono, monospace';
        ctx.fillStyle = valueColor;
        ctx.fillText(c.value + (c.unit || ''), -26, 13);
      }
      if (c._result) {
        ctx.textAlign = 'left';
        ctx.font = '500 10px JetBrains Mono, monospace';
        ctx.fillStyle = '#22c55e';
        ctx.fillText(c._result, 26, 4);
      }
    } else {
      ctx.textAlign = 'center';
      ctx.font = '500 11px Inter, sans-serif';
      ctx.fillStyle = labelColor;
      if (c.label) ctx.fillText(c.label, 0, -18);
      if (c.value && c.type !== 'wire') {
        ctx.font = '400 10px JetBrains Mono, monospace';
        ctx.fillStyle = valueColor;
        ctx.fillText(c.value + (c.unit || ''), 0, -30);
      }
      if (c._result) {
        ctx.font = '500 10px JetBrains Mono, monospace';
        ctx.fillStyle = '#22c55e';
        ctx.fillText(c._result, 0, 24);
      }
    }
  }
  ctx.restore();
}

function drawResistor(halfLen, sel) {
  const zigW = 8, zigH = 6, zigs = 4;
  const bodyW = zigs * zigW * 2;
  const bodyStart = -bodyW / 2;
  // Lead lines
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0); ctx.lineTo(bodyStart, 0);
  ctx.moveTo(bodyStart + bodyW, 0); ctx.lineTo(halfLen, 0);
  ctx.stroke();
  // Zigzag
  ctx.beginPath();
  ctx.moveTo(bodyStart, 0);
  for (let i = 0; i < zigs * 2; i++) {
    const x = bodyStart + (i + 1) * zigW;
    const y = (i % 2 === 0) ? -zigH : zigH;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(bodyStart + bodyW, 0);
  ctx.stroke();
}

function drawVSource(halfLen, value, sel) {
  const r = 18;
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0); ctx.lineTo(-r, 0);
  ctx.moveTo(r, 0); ctx.lineTo(halfLen, 0);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.font = 'bold 12px Inter';
  ctx.fillStyle = ctx.strokeStyle;
  ctx.textAlign = 'center';
  ctx.fillText('+', -8, 5);
  ctx.fillText('−', 8, 5);
}

function drawISource(halfLen, value, sel) {
  const r = 18;
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0); ctx.lineTo(-r, 0);
  ctx.moveTo(r, 0); ctx.lineTo(halfLen, 0);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  // Arrow
  ctx.beginPath();
  ctx.moveTo(-10, 0); ctx.lineTo(10, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10, 0); ctx.lineTo(4, -5); ctx.lineTo(4, 5); ctx.closePath();
  ctx.fill();
}

function drawWireSeg(halfLen) {
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0); ctx.lineTo(halfLen, 0);
  ctx.stroke();
}

function drawGround(x, y, sel) {
  ctx.strokeStyle = sel ? '#60a5fa' : '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x, y + 12); ctx.stroke();
  const lines = [{ w: 20, y: 0 }, { w: 14, y: 6 }, { w: 8, y: 12 }];
  for (const l of lines) {
    ctx.beginPath();
    ctx.moveTo(x - l.w / 2, y + 12 + l.y);
    ctx.lineTo(x + l.w / 2, y + 12 + l.y);
    ctx.stroke();
  }
  // Label
  ctx.font = '10px Inter';
  ctx.fillStyle = sel ? '#60a5fa' : '#94a3b8';
  ctx.textAlign = 'center';
  ctx.fillText('GND', x, y + 36);
  if (sel) drawSelectionRing(x, y + 18, 22);
}

function drawNode(x, y, label, sel) {
  ctx.fillStyle = sel ? '#60a5fa' : '#cbd5e1';
  ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  ctx.font = '500 10px Inter';
  ctx.fillStyle = sel ? '#60a5fa' : '#e2e8f0';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y - 10);
  if (sel) drawSelectionRing(x, y, 12);
}

function drawSelectionRing(x, y, r) {
  ctx.save();
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

// ── Event handlers ────────────────────────────────────────────────────────────
function onMouseDown(e) {
  const { x, y } = canvasCoords(e);

  if (pendingType) {
    saveUndo();
    const c = createComponent(pendingType, x, y);
    components.push(c);
    adoptNodesAt(c);
    pendingType = null;
    canvas.style.cursor = 'default';
    document.querySelectorAll('.comp-card.active').forEach(el => el.classList.remove('active'));
    document.getElementById('canvasPlaceholder').style.display = 'none';
    updateStatus();
    render();
    return;
  }

  if (activeTool === 'wire') {
    if (!wireStart) {
      wireStart = { x, y, px: x, py: y };
    } else {
      if (x !== wireStart.x || y !== wireStart.y) {
        saveUndo();
        const w = createWire(wireStart.x, wireStart.y, x, y);
        wires.push(w);
        document.getElementById('canvasPlaceholder').style.display = 'none';
        updateStatus();
      }
      wireStart = null;
    }
    render();
    return;
  }

  if (activeTool === 'delete') {
    const hit = hitTest(x, y);
    if (hit) {
      saveUndo();
      components = components.filter(c => c.id !== hit.id);
      wires = wires.filter(w => w.id !== hit.id);
      updateStatus();
      render();
    }
    return;
  }

  // Select tool
  const hit = hitTest(x, y);
  if (hit) {
    selectedId = hit.id;
    isDragging = true;
    dragMoved = false;
    if (hit.x1 !== undefined) {
      dragOffset = { x: x - hit.x1, y: y - hit.y1 };
    } else {
      dragOffset = { x: x - (hit.x ?? 0), y: y - (hit.y ?? 0) };
    }
    render();
  } else {
    selectedId = null;
    closePropPopup();
    render();
  }
}

function onMouseMove(e) {
  const { x, y } = canvasCoords(e);

  if (wireStart && activeTool === 'wire') {
    wireStart.px = x;
    wireStart.py = y;
    render();
    return;
  }

  if (isDragging && selectedId) {
    const c = components.find(c => c.id === selectedId) || wires.find(w => w.id === selectedId);
    if (!c) return;
    if (c.x1 !== undefined) {
      const dx = x - dragOffset.x - c.x1;
      const dy = y - dragOffset.y - c.y1;
      if (dx !== 0 || dy !== 0) dragMoved = true;
      c.x1 += dx; c.y1 += dy;
      c.x2 += dx; c.y2 += dy;
      dragOffset = { x: x - c.x1, y: y - c.y1 };
    } else {
      if (c.x !== x - dragOffset.x || c.y !== y - dragOffset.y) dragMoved = true;
      c.x = x - dragOffset.x;
      c.y = y - dragOffset.y;
    }
    render();
  }
}

function onMouseUp(e) {
  if (isDragging) {
    isDragging = false;
    if (dragMoved && selectedId) {
      const c = components.find(c => c.id === selectedId);
      if (c) reassignAndAdopt(c);
    }
    dragMoved = false;
    render();
  }
}

function onDblClick(e) {
  const { x, y } = canvasCoords(e);
  const hit = hitTest(x, y);
  if (hit && hit.type !== 'wire' && hit.type !== 'ground' && hit.type !== 'node') {
    openPropPopup(hit, e.clientX, e.clientY);
  }
}

// ── Property popup ────────────────────────────────────────────────────────────
function openPropPopup(comp, cx, cy) {
  const popup = document.getElementById('propPopup');
  const title = document.getElementById('propTitle');
  const fields = document.getElementById('propFields');

  title.textContent = comp.type.charAt(0).toUpperCase() + comp.type.slice(1);
  fields.innerHTML = '';

  const addField = (label, key, type = 'text', suffix = '') => {
    const row = document.createElement('div');
    row.className = 'prop-row';
    row.innerHTML = `<label>${label}</label>
      <div class="prop-input-wrap">
        <input type="${type}" id="prop_${key}" value="${comp[key] || ''}">
        ${suffix ? `<span class="prop-suffix">${suffix}</span>` : ''}
      </div>`;
    fields.appendChild(row);
    row.querySelector('input').addEventListener('change', ev => {
      comp[key] = ev.target.value;
      render();
    });
  };

  addField('Label', 'label');
  if (comp.value !== undefined) addField('Value', 'value', 'number', comp.unit || '');

  // Rotation button for non-ground components
  if (comp.x1 !== undefined) {
    const rotBtn = document.createElement('button');
    rotBtn.className = 'btn-sm';
    rotBtn.textContent = 'Rotate 90°';
    rotBtn.onclick = () => rotateComponent(comp);
    fields.appendChild(rotBtn);
  }

  const wrapper = document.getElementById('canvasWrapper');
  const rect = wrapper.getBoundingClientRect();
  popup.style.left = Math.min(cx - rect.left + 10, wrapper.clientWidth - 220) + 'px';
  popup.style.top = Math.min(cy - rect.top + 10, wrapper.clientHeight - 200) + 'px';
  popup.classList.remove('hidden');

  document.getElementById('propDelete').onclick = () => {
    saveUndo();
    components = components.filter(c => c.id !== comp.id);
    closePropPopup();
    render();
    updateStatus();
  };
  document.getElementById('propClose').onclick = closePropPopup;
}

function closePropPopup() {
  document.getElementById('propPopup').classList.add('hidden');
}

function rotateComponent(c) {
  const mx = (c.x1 + c.x2) / 2;
  const my = (c.y1 + c.y2) / 2;
  const dx = c.x2 - c.x1, dy = c.y2 - c.y1;
  // Rotate 90°: (dx,dy) → (-dy, dx) but snapped
  c.x1 = snap(mx - (-dy) / 2);
  c.y1 = snap(my - dx / 2);
  c.x2 = snap(mx + (-dy) / 2);
  c.y2 = snap(my + dx / 2);
  reassignAndAdopt(c);
  render();
}

// ── Drag from palette ─────────────────────────────────────────────────────────
function initPaletteDrag() {
  document.querySelectorAll('.comp-card').forEach(card => {
    card.addEventListener('click', () => {
      const type = card.dataset.type;
      pendingType = type;
      card.classList.add('active');
      document.querySelectorAll('.comp-card').forEach(c => {
        if (c !== card) c.classList.remove('active');
      });
      canvas.style.cursor = 'crosshair';
      setStatus(`Click on canvas to place ${type}`);
    });

    card.addEventListener('dragstart', e => {
      e.dataTransfer.setData('compType', card.dataset.type);
    });
  });

  canvas.addEventListener('dragover', e => e.preventDefault());
  canvas.addEventListener('drop', e => {
    e.preventDefault();
    const type = e.dataTransfer.getData('compType');
    if (!type) return;
    const r = canvas.getBoundingClientRect();
    const x = snap(e.clientX - r.left);
    const y = snap(e.clientY - r.top);
    saveUndo();
    const c = createComponent(type, x, y);
    components.push(c);
    adoptNodesAt(c);
    document.getElementById('canvasPlaceholder').style.display = 'none';
    updateStatus();
    render();
  });
}

// ── Toolbar & tools ───────────────────────────────────────────────────────────
function initToolbar() {
  document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeTool = btn.dataset.tool;
      pendingType = null;
      wireStart = null;
      canvas.style.cursor = activeTool === 'wire' ? 'crosshair' : activeTool === 'delete' ? 'not-allowed' : 'default';
      setStatus(activeTool === 'wire' ? 'Click to start wire, click again to end' : activeTool === 'delete' ? 'Click component or wire to delete' : 'Click to select, double-click to edit');
    });
  });

  document.getElementById('btnNew').addEventListener('click', () => {
    if (components.length > 0 || wires.length > 0) {
      if (confirm('Start a new circuit? Current circuit will be cleared.')) clearAll();
    }
  });
  document.getElementById('btnClear').addEventListener('click', () => { if (confirm('Clear circuit?')) clearAll(); });
  document.getElementById('btnUndo').addEventListener('click', undo);
  document.getElementById('btnSolve').addEventListener('click', runSolve);

  document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.key === 'z') { undo(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selectedId && document.activeElement === document.body) {
        saveUndo();
        components = components.filter(c => c.id !== selectedId);
        wires = wires.filter(w => w.id !== selectedId);
        selectedId = null;
        render(); updateStatus();
      }
    }
    if (e.key === 's' || e.key === 'S') setTool('select');
    if (e.key === 'w' || e.key === 'W') setTool('wire');
    if (e.key === 'Escape') { pendingType = null; wireStart = null; canvas.style.cursor = 'default'; render(); }
  });
}

function setTool(t) {
  activeTool = t;
  document.querySelectorAll('.tool-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
  canvas.style.cursor = t === 'wire' ? 'crosshair' : 'default';
}

// ── Examples ──────────────────────────────────────────────────────────────────
const EXAMPLES = {
  series: () => {
    // 5V source, R1=1kΩ, R2=2kΩ in series
    const nA = 'nA', nB = 'nB', nC = 'nC';
    return {
      components: [
        { id:'e1', type:'vsource', x1:100, y1:200, x2:100, y2:300, nodeA:nA, nodeB:nC, label:'Vs', value:'5', unit:'V' },
        { id:'e2', type:'resistor', x1:100, y1:200, x2:260, y2:200, nodeA:nA, nodeB:nB, label:'R1', value:'1000', unit:'Ω' },
        { id:'e3', type:'resistor', x1:260, y1:200, x2:420, y2:200, nodeA:nB, nodeB:nC, label:'R2', value:'2000', unit:'Ω' },
        { id:'e4', type:'wire', x1:420, y1:200, x2:420, y2:300, nodeA:nC, nodeB:nC },
        { id:'e5', type:'wire', x1:100, y1:300, x2:420, y2:300, nodeA:nC, nodeB:nC },
        { id:'e6', type:'ground', x:260, y:300, nodeA:nC, label:'GND' },
      ],
      wires: []
    };
  },
  parallel: () => {
    // Vs across R1 ∥ R2: I(R1) = 5 mA, I(R2) = 3.33 mA
    const nA = 'nA', nB = 'nB';
    return {
      components: [
        { id:'e1', type:'vsource', x1:100, y1:140, x2:100, y2:300, nodeA:nA, nodeB:nB, label:'Vs', value:'10', unit:'V' },
        { id:'e2', type:'resistor', x1:240, y1:140, x2:240, y2:300, nodeA:nA, nodeB:nB, label:'R1', value:'2000', unit:'Ω' },
        { id:'e3', type:'resistor', x1:380, y1:140, x2:380, y2:300, nodeA:nA, nodeB:nB, label:'R2', value:'3000', unit:'Ω' },
        { id:'e4', type:'wire', x1:100, y1:140, x2:380, y2:140, nodeA:nA, nodeB:nA },
        { id:'e5', type:'wire', x1:100, y1:300, x2:380, y2:300, nodeA:nB, nodeB:nB },
        { id:'e6', type:'ground', x:320, y:300, nodeA:nB, label:'GND' },
      ],
      wires: []
    };
  },
  divider: () => {
    const nA = 'nA', nB = 'nB', nC = 'nC';
    return {
      components: [
        { id:'e1', type:'vsource', x1:80, y1:140, x2:80, y2:300, nodeA:nA, nodeB:nC, label:'Vin', value:'12', unit:'V' },
        { id:'e2', type:'resistor', x1:80, y1:140, x2:280, y2:140, nodeA:nA, nodeB:nB, label:'R1', value:'4000', unit:'Ω' },
        { id:'e3', type:'resistor', x1:280, y1:140, x2:280, y2:300, nodeA:nB, nodeB:nC, label:'R2', value:'8000', unit:'Ω' },
        { id:'e4', type:'wire', x1:80, y1:300, x2:280, y2:300, nodeA:nC, nodeB:nC },
        { id:'e5', type:'ground', x:180, y:300, nodeA:nC, label:'GND' },
        { id:'e6', type:'node', x:280, y:140, nodeA:nB, label:'Vout' },
      ],
      wires: []
    };
  },
  current_divider: () => {
    // 6 mA into R1 ∥ R2 = 2 kΩ → V = 12 V, I(R1) = 4 mA, I(R2) = 2 mA.
    // Source arrow points toward nodeB (top rail), injecting current there.
    const nT = 'nT', nG = 'nG';
    return {
      components: [
        { id:'e1', type:'isource', x1:100, y1:300, x2:100, y2:140, nodeA:nG, nodeB:nT, label:'Is', value:'0.006', unit:'A' },
        { id:'e2', type:'resistor', x1:240, y1:140, x2:240, y2:300, nodeA:nT, nodeB:nG, label:'R1', value:'3000', unit:'Ω' },
        { id:'e3', type:'resistor', x1:380, y1:140, x2:380, y2:300, nodeA:nT, nodeB:nG, label:'R2', value:'6000', unit:'Ω' },
        { id:'e4', type:'wire', x1:100, y1:140, x2:380, y2:140, nodeA:nT, nodeB:nT },
        { id:'e5', type:'wire', x1:100, y1:300, x2:380, y2:300, nodeA:nG, nodeB:nG },
        { id:'e6', type:'ground', x:320, y:300, nodeA:nG, label:'GND' },
      ],
      wires: []
    };
  },
  thevenin: () => {
    const nA = 'nA', nB = 'nB', nC = 'nC';
    return {
      components: [
        { id:'e1', type:'vsource', x1:80, y1:140, x2:80, y2:300, nodeA:nA, nodeB:nC, label:'Vs', value:'15', unit:'V' },
        { id:'e2', type:'resistor', x1:80, y1:140, x2:240, y2:140, nodeA:nA, nodeB:nB, label:'Rs', value:'3000', unit:'Ω' },
        { id:'e3', type:'resistor', x1:240, y1:140, x2:240, y2:300, nodeA:nB, nodeB:nC, label:'RL', value:'6000', unit:'Ω' },
        { id:'e4', type:'wire', x1:80, y1:300, x2:240, y2:300, nodeA:nC, nodeB:nC },
        { id:'e5', type:'ground', x:160, y:300, nodeA:nC, label:'GND' },
        { id:'e6', type:'node', x:240, y:140, nodeA:nB, label:'Vth' },
      ],
      wires: []
    };
  },
  wheatstone: () => {
    // H-bridge drawing: two vertical dividers, Rg bridges the midpoints
    const n1='n1', n2='n2', n3='n3', nG='nG';
    return {
      components: [
        { id:'e1', type:'vsource', x1:160, y1:160, x2:160, y2:380, nodeA:n1, nodeB:nG, label:'Vs', value:'10', unit:'V' },
        { id:'e2', type:'resistor', x1:380, y1:160, x2:380, y2:270, nodeA:n1, nodeB:n2, label:'R1', value:'1000', unit:'Ω' },
        { id:'e3', type:'resistor', x1:540, y1:160, x2:540, y2:270, nodeA:n1, nodeB:n3, label:'R2', value:'2000', unit:'Ω' },
        { id:'e4', type:'resistor', x1:380, y1:270, x2:380, y2:380, nodeA:n2, nodeB:nG, label:'R3', value:'3000', unit:'Ω' },
        { id:'e5', type:'resistor', x1:540, y1:270, x2:540, y2:380, nodeA:n3, nodeB:nG, label:'R4', value:'3000', unit:'Ω' },
        { id:'e6', type:'resistor', x1:380, y1:270, x2:540, y2:270, nodeA:n2, nodeB:n3, label:'Rg', value:'1000', unit:'Ω' },
        { id:'e7', type:'wire', x1:160, y1:160, x2:540, y2:160, nodeA:n1, nodeB:n1 },
        { id:'e8', type:'wire', x1:160, y1:380, x2:540, y2:380, nodeA:nG, nodeB:nG },
        { id:'e9', type:'ground', x:270, y:380, nodeA:nG, label:'GND' },
      ],
      wires: []
    };
  },
  superposition: () => {
    // Two-source circuit: V1—R1—(nB)—R2—V2 with R3 from nB to ground.
    // KCL at nB: (vB−6)/2k + vB/6k + (vB−4)/3k = 0 → vB = 4.333 V
    const nA='nA', nB='nB', nC='nC', nD='nD';
    return {
      components: [
        { id:'e1', type:'vsource', x1:80, y1:140, x2:80, y2:300, nodeA:nA, nodeB:nC, label:'V1', value:'6', unit:'V' },
        { id:'e2', type:'vsource', x1:360, y1:140, x2:360, y2:300, nodeA:nD, nodeB:nC, label:'V2', value:'4', unit:'V' },
        { id:'e3', type:'resistor', x1:80, y1:140, x2:220, y2:140, nodeA:nA, nodeB:nB, label:'R1', value:'2000', unit:'Ω' },
        { id:'e4', type:'resistor', x1:220, y1:140, x2:360, y2:140, nodeA:nB, nodeB:nD, label:'R2', value:'3000', unit:'Ω' },
        { id:'e5', type:'resistor', x1:220, y1:140, x2:220, y2:300, nodeA:nB, nodeB:nC, label:'R3', value:'6000', unit:'Ω' },
        { id:'e6', type:'wire', x1:80, y1:300, x2:360, y2:300, nodeA:nC, nodeB:nC },
        { id:'e7', type:'ground', x:280, y:300, nodeA:nC, label:'GND' },
      ],
      wires: []
    };
  }
};

function loadExample(name) {
  const fn = EXAMPLES[name];
  if (!fn) return;
  saveUndo();
  const data = fn();
  components = data.components;
  wires = data.wires || [];
  selectedId = null;
  document.getElementById('canvasPlaceholder').style.display = 'none';
  clearResults();
  updateStatus();
  render();
  setStatus(`Loaded: ${name.replace(/_/g, ' ')}`);
}

// ── Solve ─────────────────────────────────────────────────────────────────────
function runSolve() {
  const allComps = [...components, ...wires];
  if (allComps.length === 0) { setStatus('Nothing to solve.'); return; }

  const result = solver.solve(allComps);

  if (result.error) {
    showError(result.error);
    return;
  }

  // Annotate components with result overlay
  for (const c of components) {
    if (c.type === 'resistor') {
      const I = result.branchCurrents[c.id];
      const P = result.power[c.id];
      c._result = I !== undefined ? `I=${fmtA(I)}` : '';
    } else {
      delete c._result;
    }
  }

  renderResults(result, allComps);
  renderEquations(solver.equations);
  render();
  setStatus('Solved successfully');
}

function renderResults(result, allComps) {
  const area = document.getElementById('resultsArea');
  area.classList.remove('results-empty');
  let html = '<div class="results-grid">';

  // Node voltages
  html += '<div class="results-group"><h4>Node Voltages</h4>';
  const sorted = Object.entries(result.voltages).sort((a,b) => a[0].localeCompare(b[0]));
  for (const [node, v] of sorted) {
    html += `<div class="result-row"><span class="result-label">V<sub>${node}</sub></span><span class="result-value">${fmtV(v)}</span></div>`;
  }
  html += '</div>';

  // Branch currents (resistors + vsources)
  html += '<div class="results-group"><h4>Branch Currents</h4>';
  for (const c of allComps) {
    if (c.type === 'resistor' || c.type === 'vsource') {
      const I = result.branchCurrents[c.id];
      if (I !== undefined) {
        html += `<div class="result-row"><span class="result-label">I(${c.label || c.id})</span><span class="result-value">${fmtA(I)}</span></div>`;
      }
    }
  }
  html += '</div>';

  // Power
  html += '<div class="results-group"><h4>Power</h4>';
  for (const c of allComps) {
    if (result.power[c.id] !== undefined) {
      const P = result.power[c.id];
      const dissipating = P > 0;
      html += `<div class="result-row"><span class="result-label">P(${c.label || c.id})</span><span class="result-value ${dissipating ? 'power-dissipate' : 'power-supply'}">${fmtW(P)}</span></div>`;
    }
  }
  html += '</div>';

  // Thevenin if thevenin example
  const vsources = allComps.filter(c => c.type === 'vsource');
  const nodeNodes = allComps.filter(c => c.type === 'node');
  if (nodeNodes.length >= 1 && vsources.length >= 1) {
    const posNode = nodeNodes[0].nodeA;
    const gndNode = allComps.find(c => c.type === 'ground')?.nodeA;
    if (posNode && gndNode) {
      const th = solver.thevenin(allComps, posNode, gndNode);
      if (!th.error) {
        html += `<div class="results-group thevenin-box"><h4>Thevenin Equivalent</h4>
          <div class="result-row"><span class="result-label">V<sub>th</sub></span><span class="result-value">${fmtV(th.Vth)}</span></div>
          <div class="result-row"><span class="result-label">R<sub>th</sub></span><span class="result-value">${fmtR(th.Rth)}</span></div>
          ${th.Isc !== null ? `<div class="result-row"><span class="result-label">I<sub>sc</sub></span><span class="result-value">${fmtA(th.Isc)}</span></div>` : ''}
        </div>`;
      }
    }
  }

  html += '</div>';
  area.innerHTML = html;

  document.getElementById('equationsSection').style.display = '';
}

function renderEquations(eqs) {
  const area = document.getElementById('equationsArea');
  let html = '';
  for (const eq of eqs) {
    if (eq.type === 'heading') {
      html += `<p class="eq-heading">${eq.text}</p>`;
    } else {
      html += `<div class="eq-row"><span class="eq-label">${eq.label}</span>
        <span class="eq-body">${eq.eq}</span>
        <span class="eq-result">→ ${eq.result}</span>
      </div>`;
    }
  }
  area.innerHTML = html;
}

function clearResults() {
  const area = document.getElementById('resultsArea');
  area.className = 'results-empty';
  area.innerHTML = '<p>Solve the circuit to see node voltages, branch currents, and power.</p>';
  document.getElementById('equationsSection').style.display = 'none';
  for (const c of components) delete c._result;
}

function showError(msg) {
  const area = document.getElementById('resultsArea');
  area.className = '';
  area.innerHTML = `<div class="error-box"><strong>Error:</strong> ${msg}</div>`;
}

// ── Theory content ────────────────────────────────────────────────────────────
const THEORY = {
  kcl: `<p><strong>Kirchhoff's Current Law (KCL)</strong></p>
    <p>The algebraic sum of all currents entering a node equals zero:</p>
    <code>∑I<sub>in</sub> = ∑I<sub>out</sub></code>
    <p>For each node, write one KCL equation. With N nodes (including ground), you get N−1 independent equations.</p>
    <p><em>Example:</em> At node A with resistors R1, R2:<br><code>(V<sub>A</sub>−V<sub>1</sub>)/R1 + (V<sub>A</sub>−V<sub>2</sub>)/R2 = 0</code></p>`,
  kvl: `<p><strong>Kirchhoff's Voltage Law (KVL)</strong></p>
    <p>The algebraic sum of all voltages around any closed loop equals zero:</p>
    <code>∑V = 0</code>
    <p>Going clockwise: voltage rises are positive, drops are negative. Used in mesh analysis to write one equation per mesh.</p>
    <p><em>Example:</em> Single loop:<br><code>−V<sub>s</sub> + I·R1 + I·R2 = 0</code><br><code>I = V<sub>s</sub> / (R1+R2)</code></p>`,
  nodal: `<p><strong>Node Voltage Method</strong></p>
    <ol>
      <li>Choose one node as ground (reference, V=0)</li>
      <li>Label remaining node voltages V<sub>1</sub>, V<sub>2</sub>, …</li>
      <li>Write KCL at each non-ground node</li>
      <li>Solve the system of equations</li>
    </ol>
    <p>This solver uses <strong>Modified Nodal Analysis (MNA)</strong> which handles voltage sources directly via matrix augmentation.</p>`,
  mesh: `<p><strong>Mesh Current Method</strong></p>
    <ol>
      <li>Identify all independent meshes (loops)</li>
      <li>Assign mesh currents I<sub>1</sub>, I<sub>2</sub>, … (usually clockwise)</li>
      <li>Write KVL around each mesh</li>
      <li>Solve for mesh currents; branch currents are sums of sharing mesh currents</li>
    </ol>
    <p>Best for circuits with fewer meshes than nodes. Avoid when supermeshes are complex.</p>`,
  thevenin: `<p><strong>Thévenin & Norton Equivalents</strong></p>
    <p><strong>Thévenin:</strong> Any linear circuit seen from two terminals = V<sub>th</sub> in series with R<sub>th</sub></p>
    <p><strong>Norton:</strong> Equivalent = I<sub>N</sub> in parallel with R<sub>N</sub></p>
    <p>Relationships:</p>
    <code>V<sub>th</sub> = I<sub>N</sub> × R<sub>th</sub></code><br>
    <code>R<sub>th</sub> = R<sub>N</sub></code>
    <p>To find R<sub>th</sub>: deactivate all independent sources (short V-sources, open I-sources), then find equivalent resistance at terminals.</p>`,
};

function initTheory() {
  const tabs = document.querySelectorAll('.theory-tab');
  const content = document.getElementById('theoryContent');

  function showTab(tab) {
    tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    content.innerHTML = THEORY[tab] || '';
  }

  tabs.forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));
  showTab('kcl');
}

// ── Status bar ────────────────────────────────────────────────────────────────
function setStatus(msg) {
  document.getElementById('statusMsg').textContent = msg;
  document.getElementById('canvasHint').textContent = msg;
}

function updateStatus() {
  const count = components.length + wires.length;
  document.getElementById('componentCount').textContent = `${count} element${count !== 1 ? 's' : ''}`;
}

// ── Example buttons ───────────────────────────────────────────────────────────
function initExamples() {
  document.querySelectorAll('.example-btn').forEach(btn => {
    btn.addEventListener('click', () => loadExample(btn.dataset.example));
  });
}

// ── Equations toggle ──────────────────────────────────────────────────────────
function initEqToggle() {
  document.getElementById('eqToggle').addEventListener('click', function() {
    const body = document.getElementById('equationsArea');
    const hidden = body.style.display === 'none';
    body.style.display = hidden ? '' : 'none';
    this.textContent = hidden ? 'Hide' : 'Show';
  });
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initCanvas();
  initPaletteDrag();
  initToolbar();
  initExamples();
  initTheory();
  initEqToggle();

  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('dblclick', onDblClick);

  setStatus('Click a component to place, or load an example');
  updateStatus();
});
