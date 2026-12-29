import assert from 'node:assert/strict';
import { trials, createTrial } from '../src/engine/meridian.js';

for (let level = 0; level < trials.length; level++) {
  const t = createTrial(level);
  const start = t.dials.slice();
  for (let n = 0; n < t.par; n++) t.advance(t.hint);
  assert(t.solved);
  while (t.moves.length) t.undo();
  assert.deepEqual(t.dials, start);
  for (let k = 0; k < 6 ** 4; k++) {
    for (let i = 0; i < 4; i++) t.dials[i] = Math.floor(k / 6 ** i) % 6;
    for (let n = 0; n < 21 && !t.solved; n++) {
      assert(t.hint >= 0);
      t.advance(t.hint);
    }
    assert(t.solved);
    t.moves.length = 0;
  }
  console.log(t.spec.title, t.par, 'strokes, all 1296 states solvable');
}
