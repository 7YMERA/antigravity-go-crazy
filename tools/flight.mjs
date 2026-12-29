import assert from "node:assert/strict";
import { frame, pose } from "../src/engine/vale/flight.js";
for (const [w, h] of [
  [1300, 800],
  [390, 844],
  [320, 680],
  [1024, 768],
]) {
  const f = frame(w, h);
  for (const wind of [-1, 0, 1]) {
    let last = 0;
    for (let i = 0; i <= 1000; i++) {
      const { x, y, scale } = pose(i / 1000, wind, {});
      assert(y >= last && y - last < 0.001 && scale > 0);
      assert(
        Math.abs(f.x - 0.5 + (x * f.height * h) / w) +
          (scale * f.height * 0.4 * h) / w <
          0.5,
      );
      assert(f.y - y > scale * f.height * 0.5);
      last = y;
    }
  }
}
console.log("Fixed camera and flight clear");
