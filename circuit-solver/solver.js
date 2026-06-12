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
 *
 * Wires are handled by union-find: every pair of nodes joined by a wire is
 * collapsed into one canonical node before stamping, so wires are ideal
 * (zero-resistance) connections rather than matrix entries.
 */

class CircuitSolver {
  constructor() {
    this.reset();
  }

  reset() {
    this.nodes = new Map();   // canonical nodeId -> index (0 = ground)
    this.nodeList = [];
    this.components = [];
    this.groundNode = null;
    this.result = null;
    this.equations = [];
    this.canon = (id) => id;
  }

  // Build canonical node list: wires and shared grounds merge nodes
  buildNodeList(components) {
    this.reset();
    this.components = components;

    const parent = new Map();
    const add = (a) => { if (!parent.has(a)) parent.set(a, a); };
    const find = (a) => {
      while (parent.get(a) !== a) {
        parent.set(a, parent.get(parent.get(a)));
        a = parent.get(a);
      }
      return a;
    };
    const union = (a, b) => {
      add(a); add(b);
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };

    for (const c of components) {
      if (c.nodeA !== undefined) add(c.nodeA);
      if (c.nodeB !== undefined) add(c.nodeB);
    }

    // Wires short their two endpoints into one electrical node
    for (const c of components) {
      if (c.type === 'wire' && c.nodeA !== undefined && c.nodeB !== undefined) {
        union(c.nodeA, c.nodeB);
      }
    }

    // All ground symbols are the same node
    const grounds = components.filter(c => c.type === 'ground');
    for (let i = 1; i < grounds.length; i++) {
      union(grounds[0].nodeA, grounds[i].nodeA);
    }

    this.canon = (id) => (parent.has(id) ? find(id) : id);

    const nodeSet = new Set();
    for (const c of components) {
      if (c.type === 'ground') {
        nodeSet.add(this.canon(c.nodeA));
      } else if (c.nodeA !== undefined && c.nodeB !== undefined) {
        nodeSet.add(this.canon(c.nodeA));
        nodeSet.add(this.canon(c.nodeB));
      }
      // standalone 'node' markers are skipped: an isolated marker would
      // create an unconstrained (singular) matrix row
    }

    let ground = null;
    if (grounds.length) {
      ground = this.canon(grounds[0].nodeA);
    } else {
      // No ground symbol: use a vsource negative terminal as reference
      const vs = components.find(c => c.type === 'vsource');
      if (vs) ground = this.canon(vs.nodeB);
    }
    if (ground === null && nodeSet.size > 0) ground = [...nodeSet][0];

    this.groundNode = ground;
    this.nodeList = [ground, ...[...nodeSet].filter(n => n !== ground)];
    this.nodeList.forEach((n, i) => this.nodes.set(n, i));
  }

  nodeIndex(id) {
    return this.nodes.get(this.canon(id)) ?? -1;
  }

  // Full MNA solve
  solve(components) {
    this.buildNodeList(components);

    const N = this.nodeList.length - 1; // exclude ground
    if (N < 1) return { error: 'Circuit needs at least one non-ground node.' };

    // Validate element values before stamping
    for (const c of components) {
      if (c.type === 'resistor') {
        const R = parseFloat(c.value);
        if (!isFinite(R) || R <= 0) {
          return { error: `Resistor ${c.label || c.id} has invalid value "${c.value}". Resistance must be a positive number.` };
        }
      } else if (c.type === 'vsource' || c.type === 'isource') {
        if (!isFinite(parseFloat(c.value))) {
          return { error: `Source ${c.label || c.id} has invalid value "${c.value}".` };
        }
      }
    }

    const vsources = components.filter(c => c.type === 'vsource');
    const M = vsources.length;
    const size = N + M;

    // Build MNA matrix A and rhs vector z (size x size)
    const A = Array.from({ length: size }, () => new Array(size).fill(0));
    const z = new Array(size).fill(0);

    // Conductance stamp for resistors
    const resistors = components.filter(c => c.type === 'resistor');
    for (const r of resistors) {
      const g = 1 / parseFloat(r.value);
      const ni = this.nodeIndex(r.nodeA) - 1; // shift: ground=0 → excluded
      const nj = this.nodeIndex(r.nodeB) - 1;
      if (ni >= 0) A[ni][ni] += g;
      if (nj >= 0) A[nj][nj] += g;
      if (ni >= 0 && nj >= 0) {
        A[ni][nj] -= g;
        A[nj][ni] -= g;
      }
    }

    // Current source stamp.
    // Convention: the source drives current from nodeA to nodeB through
    // itself — it draws I from nodeA and injects I into nodeB. The arrow
    // on the schematic symbol points toward nodeB.
    const isources = components.filter(c => c.type === 'isource');
    for (const cs of isources) {
      const I = parseFloat(cs.value) || 0;
      const ni = this.nodeIndex(cs.nodeA) - 1;
      const nj = this.nodeIndex(cs.nodeB) - 1;
      if (ni >= 0) z[ni] -= I;
      if (nj >= 0) z[nj] += I;
    }

    // Voltage source stamps (MNA B/C blocks); nodeA = positive terminal
    vsources.forEach((vs, k) => {
      const V = parseFloat(vs.value) || 0;
      const ni = this.nodeIndex(vs.nodeA) - 1;
      const nj = this.nodeIndex(vs.nodeB) - 1;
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
      const R = parseFloat(r.value);
      const va = voltages[this.canon(r.nodeA)] ?? 0;
      const vb = voltages[this.canon(r.nodeB)] ?? 0;
      const i = (va - vb) / R;
      branchCurrents[r.id] = i;
      power[r.id] = i * i * R;
    }

    // Source power (negative = delivering power to the circuit)
    for (const vs of vsources) {
      const I = currents[vs.id] ?? 0;
      power[vs.id] = parseFloat(vs.value) * I;
    }
    for (const cs of isources) {
      const va = voltages[this.canon(cs.nodeA)] ?? 0;
      const vb = voltages[this.canon(cs.nodeB)] ?? 0;
      const I = parseFloat(cs.value) || 0;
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
    const vsources = components.filter(c => c.type === 'vsource');
    const isources = components.filter(c => c.type === 'isource');
    const nonGround = this.nodeList.slice(1);

    eqs.push({ type: 'heading', text: 'KCL at each node (sum of currents = 0):' });

    for (const node of nonGround) {
      // A node pinned by a voltage source gets a constraint equation,
      // not a KCL row (its KCL row is replaced in MNA)
      const vsHere = vsources.find(v =>
        this.canon(v.nodeA) === node || this.canon(v.nodeB) === node);
      if (vsHere) {
        const plus = this.canon(vsHere.nodeA);
        const minus = this.canon(vsHere.nodeB);
        eqs.push({
          type: 'equation',
          label: `Node ${node}`,
          eq: `V${plus} − V${minus} = ${vsHere.value} V (source ${vsHere.label || vsHere.id})`,
          result: `V${node} = ${fmtV(voltages[node])}`
        });
        continue;
      }

      const terms = [];
      for (const r of resistors) {
        const a = this.canon(r.nodeA), b = this.canon(r.nodeB);
        if (a === node) terms.push(`(V${node} − V${b})/${r.value}Ω`);
        else if (b === node) terms.push(`(V${node} − V${a})/${r.value}Ω`);
      }
      // Current sources inject into the right-hand side
      const rhsTerms = [];
      for (const cs of isources) {
        if (this.canon(cs.nodeB) === node) rhsTerms.push(`${cs.value} A`);
        if (this.canon(cs.nodeA) === node) rhsTerms.push(`−${cs.value} A`);
      }
      const lhs = terms.length ? terms.join(' + ') : '0';
      const rhs = rhsTerms.length ? rhsTerms.join(' + ') : '0';
      eqs.push({
        type: 'equation',
        label: `Node ${node}`,
        eq: `${lhs} = ${rhs}`,
        result: `V${node} = ${fmtV(voltages[node])}`
      });
    }

    eqs.push({ type: 'heading', text: 'Branch currents (I = ΔV / R):' });
    for (const r of resistors) {
      const va = voltages[this.canon(r.nodeA)] ?? 0;
      const vb = voltages[this.canon(r.nodeB)] ?? 0;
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

  /**
   * Thevenin equivalent seen at (posNode, negNode).
   * Vth = open-circuit voltage from the original circuit.
   * Rth = voltage produced at the terminals by a 1 A test current after
   *       deactivating all independent sources (V-sources shorted by
   *       converting them to wires, I-sources removed/opened).
   */
  thevenin(components, posNode, negNode) {
    const orig = this.solve(components);
    if (orig.error) return orig;
    const Vth = (orig.voltages[this.canon(posNode)] ?? 0)
              - (orig.voltages[this.canon(negNode)] ?? 0);

    const modified = components.map(c => {
      if (c.type === 'vsource') return { ...c, type: 'wire' };
      if (c.type === 'isource') return null;
      return c;
    }).filter(Boolean);

    // Inject 1 A into posNode (stamp convention: current enters nodeB)
    modified.push({ id: '__test_source__', type: 'isource', value: '1', nodeA: negNode, nodeB: posNode });

    const r = this.solve(modified);
    if (r.error) return r;
    const Rth = (r.voltages[this.canon(posNode)] ?? 0)
              - (r.voltages[this.canon(negNode)] ?? 0);

    // Restore solver state (result/equations) to the user's circuit
    this.solve(components);

    const Isc = Math.abs(Rth) > 1e-12 ? Vth / Rth : null;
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
