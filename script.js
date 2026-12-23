// Lane-change demo. Thresholds are placeholders for illustration.
{
  const $ = id => document.getElementById(id);
  const CAR_FRONT = 480; // where the other car's nose sits at 0 m
  const PX_PER_M = 6.5;

  const classify = (dist, closing) => {
    const secs = closing > 0 ? dist / closing : Infinity;
    if (dist < 6) return ['unsafe', 'It’s right next to me.'];
    if (secs === Infinity) return ['safe', 'It isn’t catching up.'];
    const state = secs < 2.5 ? 'unsafe' : secs < 5 ? 'caution' : 'safe';
    return [state, `It reaches me in ${secs.toFixed(1)} seconds.`];
  };

  const update = () => {
    const dist = +$('dist').value;
    const closing = +$('speed').value;
    const [state, why] = classify(dist, closing);
    const x = CAR_FRONT - dist * PX_PER_M;
    $('demo').dataset.state = state;
    $('label').textContent = state[0].toUpperCase() + state.slice(1);
    $('why').textContent = why;
    $('distOut').textContent = `${dist} m`;
    $('speedOut').textContent = `${closing} m/s`;
    $('other').setAttribute('transform', `translate(${x} 0)`);
    $('gapLine').setAttribute('x1', x);
  };

  $('dist').addEventListener('input', update);
  $('speed').addEventListener('input', update);
  update();
}

// Logged drive: two charts sharing one time axis and one crosshair.
{
  const NS = 'http://www.w3.org/2000/svg';
  const HEIGHT = 170, TOP = 8, BOTTOM = 26, LEFT = 44, RIGHT = 6;
  const out = document.getElementById('driveOut');
  const resting = out.textContent;
  const charts = [
    { svg: document.getElementById('speedPlot'), col: 1, max: 80, ticks: [0, 40, 80] },
    { svg: document.getElementById('rpmPlot'), col: 2, max: 6000, ticks: [0, 3000, 6000] },
  ];
  let rows = [], width = 0, at = -1;

  const add = (svg, tag, attrs, text) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (text !== undefined) el.textContent = text;
    svg.append(el);
    return el;
  };
  const end = () => rows[rows.length - 1][0];
  const x = secs => LEFT + (secs / end()) * (width - LEFT - RIGHT);
  const y = (c, v) => TOP + (1 - v / c.max) * (HEIGHT - TOP - BOTTOM);

  const draw = () => {
    width = charts[0].svg.clientWidth;
    if (!rows.length || !width) return;
    for (const c of charts) {
      c.svg.replaceChildren();
      c.svg.setAttribute('viewBox', `0 0 ${width} ${HEIGHT}`);
      for (const t of c.ticks) {
        add(c.svg, 'line', { class: 'grid', x1: LEFT, x2: width - RIGHT, y1: y(c, t), y2: y(c, t) });
        add(c.svg, 'text', { x: LEFT - 8, y: y(c, t) + 4, 'text-anchor': 'end' }, t.toLocaleString('en-US'));
      }
      for (const m of [0, 5, 10, 15]) {
        add(c.svg, 'text', { x: x(m * 60), y: HEIGHT - 6, 'text-anchor': m ? 'middle' : 'start' }, `${m} min`);
      }
      add(c.svg, 'path', { class: 'trace', d: 'M' + rows.map(r => `${x(r[0]).toFixed(1)} ${y(c, r[c.col]).toFixed(1)}`).join('L') });
      c.cross = add(c.svg, 'line', { class: 'cross', y1: TOP, y2: HEIGHT - BOTTOM, visibility: 'hidden' });
      c.dot = add(c.svg, 'circle', { class: 'dot', r: 5, visibility: 'hidden' });
    }
    show(at);
  };

  const show = i => {
    at = i;
    const r = rows[i];
    for (const c of charts) {
      if (!c.cross) continue;
      c.cross.setAttribute('visibility', r ? 'visible' : 'hidden');
      c.dot.setAttribute('visibility', r ? 'visible' : 'hidden');
      if (!r) continue;
      c.cross.setAttribute('x1', x(r[0]));
      c.cross.setAttribute('x2', x(r[0]));
      c.dot.setAttribute('cx', x(r[0]));
      c.dot.setAttribute('cy', y(c, r[c.col]));
    }
    out.textContent = r
      ? `${Math.round(r[1])} mph, ${r[2].toLocaleString('en-US')} rpm at ${Math.floor(r[0] / 60)}:${String(r[0] % 60).padStart(2, '0')}`
      : resting;
  };

  const point = e => {
    if (!rows.length) return;
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const secs = ((px - LEFT) / (width - LEFT - RIGHT)) * end();
    let best = 0;
    rows.forEach((r, i) => { if (Math.abs(r[0] - secs) < Math.abs(rows[best][0] - secs)) best = i; });
    show(best);
  };
  for (const c of charts) {
    c.svg.addEventListener('pointermove', point);
    c.svg.addEventListener('pointerdown', point);
    c.svg.addEventListener('pointerleave', () => show(-1));
  }
  charts[0].svg.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step || !rows.length) return;
    e.preventDefault();
    show(Math.max(0, Math.min(rows.length - 1, at + step)));
  });
  charts[0].svg.addEventListener('blur', () => show(-1));

  const resize = new ResizeObserver(draw);
  resize.observe(charts[0].svg);
  fetch('data/drive.csv')
    .then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then(t => { rows = t.trim().split('\n').slice(1).map(l => l.split(',').map(Number)); draw(); })
    .catch(() => { document.getElementById('drive').hidden = true; });
}
