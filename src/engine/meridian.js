// Each gear has six detents. Rows describe a single clockwise stroke.
// Later drives counter-rotate the following ring, then close the gear train.
export const trials = [
  { title: 'First light', rule: 'Turn each dial by 60° until all four read 0°.',
    links: [0, 0, 0, 0], strokes: [1, 2, 1, 1] },
  { title: 'Counterweight', rule: 'Each dial also turns the next one back 60°. The last turns alone.',
    links: [-1, -1, -1, 0], strokes: [2, 1, 3, 2] },
  { title: 'Closed orbit', rule: 'Each dial turns the next back 60°. The last turns the first back 120°.',
    links: [-1, -1, -1, -2], strokes: [3, 2, 4, 2] },
];

function turn(dials, links, i, sign) {
  const next = (i + 1) % 4;
  dials[i] = (dials[i] + sign + 6) % 6;
  dials[next] = (dials[next] + links[i] * sign + 6) % 6;
}

const key = d => ((d[0] * 6 + d[1]) * 6 + d[2]) * 6 + d[3];

// Reverse breadth-first search gives shortest hints even after a wrong turn.
function solve(links) {
  const queue = [[0, 0, 0, 0]];
  const costs = new Int16Array(6 ** 4).fill(-1);
  const hints = new Int8Array(costs.length).fill(-1);
  costs[0] = 0;
  for (let n = 0; n < queue.length; n++) {
    const from = queue[n];
    for (let i = 0; i < 4; i++) {
      const prev = from.slice();
      turn(prev, links, i, -1);
      const id = key(prev);
      if (costs[id] !== -1) continue;
      costs[id] = costs[key(from)] + 1;
      hints[id] = i;
      queue.push(prev);
    }
  }
  return { costs, hints };
}

export function createTrial(level) {
  const spec = trials[level];
  const { costs, hints } = solve(spec.links);
  const dials = [0, 0, 0, 0];
  const moves = [];
  spec.strokes.forEach((count, i) => {
    for (let n = 0; n < count; n++) turn(dials, spec.links, i, -1);
  });
  return {
    spec, level, dials, moves, par: costs[key(dials)],
    get solved() { return key(dials) === 0; },
    get hint() { return hints[key(dials)]; },
    advance(i) {
      if (this.solved) return;
      turn(dials, spec.links, i, 1);
      moves.push(i);
    },
    undo() {
      if (moves.length) turn(dials, spec.links, moves.pop(), -1);
    },
  };
}
