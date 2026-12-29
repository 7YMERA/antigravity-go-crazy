export function random(seed) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
function sheet(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d");
}
function ridge(c, base, color, trees, r) {
  const { width: w, height: h } = c.canvas;
  c.fillStyle = color;
  let noise = 0;
  for (let i = 0; i < w; i++) {
    const x = i / w;
    noise = noise * 0.93 + (r() - 0.5) * 0.006;
    const y =
      (base(x) + noise + 0.006 * Math.sin(171 * x) + 0.009 * Math.cos(93 * x)) *
      h;
    c.fillRect(i, y, 1, h);
    if (trees && r() < 0.17) pine(c, i, y + 6, trees * (0.25 + r() ** 2));
  }
}
function pine(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y - s);
  for (let j = 1; j <= 12; j++) {
    c.lineTo(x + s * j * 0.013, y - s * (1 - j / 12));
    c.lineTo(x + s * j * 0.004, y - s * (1 - j / 12 + 0.04));
  }
  for (let j = 12; j >= 1; j--) {
    c.lineTo(x - s * j * 0.014, y - s * (1 - j / 12));
    c.lineTo(x - s * j * 0.005, y - s * (1 - j / 12 + 0.1));
  }
  c.fill();
}
export function valley(aspect) {
  const h = 1300,
    w = Math.round(Math.min(2.5, aspect) * h),
    c = sheet(w, h),
    r = random(923);
  const sky = c.createLinearGradient(0, 0, 0, h);
  for (const [k, v] of [
    [0, "#020915"],
    [0.32, "#0d263d"],
    [0.58, "#336680"],
    [0.715, "#edac79"],
    [1, "#071420"],
  ])
    sky.addColorStop(k, v);
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < w * 1.2; i++) {
    const x = r() * w,
      y = r() * h * 0.62,
      s = r() ** 6 * 1.5 + 0.38;
    c.fillStyle = "rgba(244,247,255," + r() * 0.85 + ")";
    c.beginPath();
    c.arc(x, y, s, 0, 7);
    c.fill();
  }
  // Moon and the faint halo around it
  const mx = w * (aspect < 0.95 ? 0.851 : 0.49),
    my = h * (aspect < 0.95 ? 0.265 : 0.21);
  const halo = c.createRadialGradient(mx, my, 0, mx, my, 130);
  halo.addColorStop(0, "#fff3ca48");
  halo.addColorStop(1, "#fff3ca00");
  c.fillStyle = halo;
  c.fillRect(mx - 130, my - 130, 260, 260);
  c.fillStyle = "#fff2cc";
  c.beginPath();
  c.arc(mx, my, 24, -0.05, 4.1);
  c.bezierCurveTo(mx - 24, my + 2, mx + 13, my + 20, mx + 24, my - 1);
  c.fill();
  const bank = (x) => Math.pow(Math.abs(x - 0.565) * 1.8, 1.5);
  ridge(
    c,
    (x) => 0.662 - 0.32 * bank(x) + 0.045 * Math.sin(x * 17),
    "#36556a",
    0,
    r,
  );
  ridge(
    c,
    (x) => 0.69 - 0.25 * bank(x) + 0.026 * Math.cos(x * 20),
    "#1e394c",
    13,
    r,
  );
  ridge(
    c,
    (x) => 0.733 - 0.235 * bank(x) + 0.022 * Math.cos(x * 13),
    "#102739",
    34,
    r,
  );
  ridge(
    c,
    (x) => 0.791 - 0.25 * bank(x) + 0.012 * Math.sin(x * 26),
    "#071623",
    66,
    r,
  );
  ridge(c, (x) => 0.92 - 0.35 * bank(x), "#030e18", 154, r);
  return c.canvas;
}
export function ink(style, msg) {
  const c = sheet(2048, 1024),
    r = random(3);
  c.fillStyle = "white";
  c.fillRect(0, 0, 2048, 1024);
  // Printed wrap. Front meridian is u=.5
  if (style === 0) {
    for (let i = 0; i < 3; i++)
      ridge(
        c,
        (x) =>
          0.79 +
          i * 0.078 +
          0.068 * Math.cos(x * 23 + i * 1.7) +
          0.033 * Math.sin(x * 45 + i),
        ["#c7ae9d", "#907460", "#39251c"][i],
        [0, 30, 105][i],
        r,
      );
    c.fillStyle = "#493126";
    for (let i = 0; i < 8; i++) {
      const x = 710 + r() * 530,
        y = 530 + r() * 160,
        s = 9 + r() * 18;
      c.beginPath();
      c.moveTo(x - s, y - s * 0.38);
      c.quadraticCurveTo(x - s * 0.25, y - s * 0.4, x, y);
      c.quadraticCurveTo(x + s * 0.4, y - s * 0.72, x + s, y - s * 0.56);
      c.quadraticCurveTo(x + s * 0.4, y - s * 0.35, x, y + s * 0.23);
      c.fill();
    }
  } else if (style === 1) {
    for (let j = 0; j < 8; j++)
      for (let i = -1; i < 18; i++)
        for (let k = 1; k <= 6; k++) {
          c.beginPath();
          c.arc(
            i * 128 + (j % 2) * 64,
            765 + j * 42,
            k * 10,
            Math.PI,
            2 * Math.PI,
          );
          c.strokeStyle = "#543124";
          c.lineWidth = 5;
          c.stroke();
        }
  } else {
    for (let i = 0; i < 66; i++) {
      const x = r() * 2048,
        y = 570 + r() * 480,
        s = 10 + r() * 65;
      c.fillStyle = i % 2 ? "#73442e" : "#b08064";
      for (let j = 0; j < 5; j++) {
        const a = j * 1.257;
        c.beginPath();
        c.ellipse(
          x + s * 0.54 * Math.cos(a),
          y + s * 0.54 * Math.sin(a),
          s * 0.55,
          s * 0.28,
          a,
          0,
          7,
        );
        c.fill();
      }
    }
  }
  c.fillStyle = "#381f14";
  for (const y of [30, 44, 977, 990]) c.fillRect(0, y, 2048, 5);
  if (msg) {
    c.textAlign = "center";
    c.font = "italic 62px serif";
    const lines = [];
    let line = "";
    for (const ch of msg) {
      if (c.measureText(line + ch).width > 550) {
        lines.push(line);
        line = "";
      }
      line += ch;
    }
    lines.push(line);
    lines.forEach((l, i) =>
      c.fillText(l, 1024, 360 + 70 * (i - (lines.length - 1) / 2)),
    );
  }
  return c.canvas;
}
