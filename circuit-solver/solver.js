/**
 * Nodal Analysis Solver for DC Circuits
 * Uses Modified Nodal Analysis (MNA) to handle both resistors and voltage sources.
 *
 * MNA matrix form: [G | B; C | D] * [v; j] = [I; E]
 *   G = conductance sub-matrix
 *   B/C = voltage source incidence
 *   D = 0 (for independent sources)
 *   v = node voltages (unknowns)
 *   j = branch currents through voltage sources (unknowns)
 *   I = current injections from current sources
 *   E = voltage source values
 */

class CircuitSolver {
  constructor() {
    this.reset();
  }

  reset() {
    this.nodes = new Map();   // nodeId -> index (0-based, 0 = ground)
    this.nodeList = [];
    this.components = [];
    this.groundNode = null;
    this.result = null;
    this.equations = [];
    this.method = 'nodal';
  }

  // Build node list from circuit components
  buildNodeList(components) {
    this.reset();
    this.components = components;

    const nodeSet = new Set();
    let hasGround = false;

    for (const c of components) {
      if (c.type === 'ground') {
        hasGround = true;
        nodeSet.add(c.nodeA);
        this.groundNode = c.nodeA;
      } else if (c.nodeA !== undefined && c.nodeB !== undefined) {
        nodeSet.add(c.nodeA);
        nodeSet.add(c.nodeB);
      }
    }

    if (!hasGround) {
      // Auto-assign ground to first node connected to a vsource negative terminal
      for (const c of components) {
        if (c.type === 'vsource') {
          this.groundNode = c.nodeB;
          nodeSet.add(c.nodeB);
          break;
        }
      }
    }

    if (this.groundNode === null && nodeSet.size > 0) {
      this.groundNode = [...nodeSet][0];
    }

    // Ground gets index 0; all others numbered
    this.nodeList = [this.groundNode, ...[...nodeSet].filter(n => n !== this.groundNode)];
    this.nodeList.forEach((n, i) => this.nodes.set(n, i));
  }

  nodeIndex(id) {
    return this.nodes.get(id) ?? -1;
  }

  // Full MNA solve
  solve(components, method = 'nodal') {
    this.buildNodeList(components);
    this.method = method;

    const N = this.nodeList.length - 1; // exclude ground
    if (N < 1) return { error: 'Circuit needs at least one non-ground node.' };

    const vsources = components.filter(c => c.type === 'vsource');
    const M = vsources.length;
    const size = N + M;

    // Build MNA matrix A and rhs vector z (size x size)
    const A = Array.from({ length: size }, () => new Array(size).fill(0));
    const z = new Array(size).fill(0);

    // Conductance stamp for resistors
    const resistors = components.filter(c => c.type === 'resistor');
    for (const r of resistors) {
      const R = parseFloat(r.value) || 1000;
      if (R <= 0) continue;
      const g = 1 / R;
      const ni = this.nodeIndex(r.nodeA) - 1; // shift: ground=0 → excluded
      const nj = this.nodeIndex(r.nodeB) - 1;
      if (ni >= 0) A[ni][ni] += g;
      if (nj >= 0) A[nj][nj] += g;
      if (ni >= 0 && nj >= 0) {
        A[ni][nj] -= g;
        A[nj][ni] -= g;
      }
    }

    // Current source stamp
    const isources = components.filter(c => c.type === 'isource');
    for (const cs of isources) {
      const I = parseFloat(cs.value) || 0;
      const ni = this.nodeIndex(cs.nodeA) - 1;
      const nj = this.nodeIndex(cs.nodeB) - 1;
      // Current flows from nodeB to nodeA through source (conventional: + terminal = nodeA)
      if (ni >= 0) z[ni] -= I;
      if (nj >= 0) z[nj] += I;
    }

    // Voltage source stamps (MNA B/C blocks)
    vsources.forEach((vs, k) => {
      const V = parseFloat(vs.value) || 0;
      const ni = this.nodeIndex(vs.nodeA) - 1; // + terminal
      const nj = this.nodeIndex(vs.nodeB) - 1; // - terminal
      const col = N + k;
      if (ni >= 0) { A[ni][col] += 1; A[col][ni] += 1; }
      if (nj >= 0) { A[nj][col] -= 1; A[col][nj] -= 1; }
      z[col] = V;
    });

    // Solve A * x = z
    const x = this._gaussianElim(A, z);
    if (!x) return { error: 'Singular matrix — check for floating nodes or short-circuited voltage sources.' };

    // Build results
    const voltages = {};
    voltages[this.groundNode] = 0;
    for (let i = 0; i < N; i++) {
      voltages[this.nodeList[i + 1]] = x[i];
    }

    const currents = {};
    vsources.forEach((vs, k) => {
      currents[vs.id] = x[N + k];
    });

    // Compute resistor currents and power
    const power = {};
    const branchCurrents = { ...currents };
    for (const r of resistors) {
      const R = parseFloat(r.value) || 1000;
      const va = voltages[r.nodeA] ?? 0;
      const vb = voltages[r.nodeB] ?? 0;
      const i = (va - vb) / R;
      branchCurrents[r.id] = i;
      power[r.id] = i * i * R;
    }

    // Source power
    for (const vs of vsources) {
      const I = currents[vs.id] ?? 0;
      power[vs.id] = parseFloat(vs.value) * I;
    }
    for (const cs of isources) {
      const va = voltages[cs.nodeA] ?? 0;
      const vb = voltages[cs.nodeB] ?? 0;
      const I = parseFloat(cs.value) ?? 0;
      power[cs.id] = I * (va - vb);
    }

    this.result = { voltages, branchCurrents, power };
    this.equations = this._buildEquationStrings(components, voltages, branchCurrents);
    return this.result;
  }

  // Gaussian elimination with partial pivoting
  _gaussianElim(A, b) {
    const n = b.length;
    const M = A.map((row, i) => [...row, b[i]]);

    for (let col = 0; col < n; col++) {
      // Find pivot
      let maxRow = col;
      let maxVal = Math.abs(M[col][col]);
      for (let row = col + 1; row < n; row++) {
        if (Math.abs(M[row][col]) > maxVal) {
          maxVal = Math.abs(M[row][col]);
          maxRow = row;
        }
      }
      if (maxVal < 1e-12) return null;
      [M[col], M[maxRow]] = [M[maxRow], M[col]];

      for (let row = col + 1; row < n; row++) {
        const factor = M[row][col] / M[col][col];
        for (let k = col; k <= n; k++) {
          M[row][k] -= factor * M[col][k];
        }
      }
    }

    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      x[i] = M[i][n];
      for (let j = i + 1; j < n; j++) {
        x[i] -= M[i][j] * x[j];
      }
      x[i] /= M[i][i];
    }
    return x;
  }

  _buildEquationStrings(components, voltages, branchCurrents) {
    const eqs = [];
    const resistors = components.filter(c => c.type === 'resistor');
    const nonGround = this.nodeList.slice(1);

    eqs.push({ type: 'heading', text: 'KCL at each node (sum of currents = 0):' });

    for (const node of nonGround) {
      const connected = components.filter(c =>
        c.type === 'resistor' && (c.nodeA === node || c.nodeB === node)
      );
      let terms = [];
      for (const r of connected) {
        const R = parseFloat(r.value) || 1000;
        const other = r.nodeA === node ? r.nodeB : r.nodeA;
        const sign = r.nodeA === node ? '' : '-';
        terms.push(`(V${node} − V${other})/${r.value}Ω`);
      }
      const lhs = terms.length ? terms.join(' + ') : '0';
      const v = voltages[node];
      eqs.push({
        type: 'equation',
        label: `Node ${node}`,
        eq: `${lhs} = 0`,
        result: `V${node} = ${fmtV(v)}`
      });
    }

    eqs.push({ type: 'heading', text: 'Branch currents (I = ΔV / R):' });
    for (const r of resistors) {
      const R = parseFloat(r.value) || 1000;
      const va = voltages[r.nodeA] ?? 0;
      const vb = voltages[r.nodeB] ?? 0;
      const I = branchCurrents[r.id];
      eqs.push({
        type: 'equation',
        label: r.label || `R(${r.nodeA}→${r.nodeB})`,
        eq: `(${fmtV(va)} − ${fmtV(vb)}) / ${r.value}Ω`,
        result: `I = ${fmtA(I)}`
      });
    }

    return eqs;
  }

  // Compute equivalent resistance between two nodes (removes sources)
  thevenin(components, posNode, negNode) {
    // Deactivate sources: short vsources, open isources
    const modified = components.map(c => {
      if (c.type === 'vsource') return { ...c, type: 'wire' };
      if (c.type === 'isource') return null;
      return c;
    }).filter(Boolean);

    // Temporarily add a 1A test source
    const testId = '__test_source__';
    modified.push({ id: testId, type: 'isource', value: '1', nodeA: posNode, nodeB: negNode });

    const r = this.solve(modified);
    if (r.error) return r;
    const vOC_test = (r.voltages[posNode] ?? 0) - (r.voltages[negNode] ?? 0);
    const Rth = vOC_test / 1; // V/1A

    // Now solve original for Vth
    const orig = this.solve(components);
    if (orig.error) return orig;
    const Vth = (orig.voltages[posNode] ?? 0) - (orig.voltages[negNode] ?? 0);
    const Isc = Rth !== 0 ? Vth / Rth : null;

    return { Vth, Rth, Isc };
  }
}

// ── Formatting helpers ──
function fmtV(v) {
  if (v === undefined || v === null || isNaN(v)) return '?';
  const abs = Math.abs(v);
  if (abs >= 1000) return (v / 1000).toPrecision(4) + ' kV';
  if (abs < 0.001 && abs > 0) return (v * 1000).toPrecision(4) + ' mV';
  return v.toPrecision(5) + ' V';
}

function fmtA(i) {
  if (i === undefined || i === null || isNaN(i)) return '?';
  const abs = Math.abs(i);
  if (abs >= 1) return i.toPrecision(4) + ' A';
  if (abs >= 0.001) return (i * 1000).toPrecision(4) + ' mA';
  if (abs >= 1e-6) return (i * 1e6).toPrecision(4) + ' µA';
  return i.toPrecision(4) + ' A';
}

function fmtW(p) {
  if (p === undefined || p === null || isNaN(p)) return '?';
  const abs = Math.abs(p);
  if (abs >= 1) return p.toPrecision(4) + ' W';
  if (abs >= 0.001) return (p * 1000).toPrecision(4) + ' mW';
  return (p * 1e6).toPrecision(4) + ' µW';
}

function fmtR(r) {
  if (r === undefined || r === null || isNaN(r)) return '?';
  const abs = Math.abs(r);
  if (abs >= 1e6) return (r / 1e6).toPrecision(4) + ' MΩ';
  if (abs >= 1000) return (r / 1000).toPrecision(4) + ' kΩ';
  return r.toPrecision(4) + ' Ω';
}
