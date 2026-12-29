export function pose(p, wind, out) {
  const t = p * p * (3 - 2 * p);
  out.x = wind * 0.1 * (1 - p) + 0.15 * Math.sin(p * Math.PI);
  out.y = t * 0.43;
  out.scale = 1 - 0.965 * t;
  return out;
}
export function frame(w, h) {
  const mobile = w / h < 0.95;
  return {
    mobile,
    x: mobile ? 0.5 : 0.702,
    y: mobile ? 0.49 : 0.46,
    height: mobile
      ? Math.min(0.324, (0.61 * w) / h)
      : Math.min(0.453, (0.4 * w) / h),
  };
}
