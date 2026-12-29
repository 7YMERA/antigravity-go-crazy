import "@fontsource/bodoni-moda/latin-400.css";
import "@fontsource/bodoni-moda/latin-400-italic.css";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./ui/vale.css";
import { world } from "./engine/vale/world.js";
import { air, rustle } from "./audio/air.js";

const $ = (s) => document.querySelector(s);
const canvas = $("canvas"),
  form = $("form"),
  wish = $("#wish"),
  dialog = $("dialog");
const params = new URLSearchParams(location.search),
  shot = params.has("shot");
const reduced = matchMedia("(prefers-reduced-motion:reduce)");
const gl = canvas.getContext("webgl2");
const stage = gl ? world(canvas, gl, shot) : null;
if (!stage) $("#still").style.display = "block";
const key = "nightfall.wishes";
let wishes = [],
  stored = true;
try {
  wishes = JSON.parse(localStorage.getItem(key) || "[]");
} catch {
  stored = false;
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(wishes));
  } catch {
    stored = false;
  }
  $("b").textContent = wishes.length;
}
$("b").textContent = wishes.length;
let lift = 0,
  launch = 0;
let mode = "start",
  style = 0,
  wind = 0,
  turn = 0,
  p = 0,
  time = 0,
  last = 0,
  raf,
  calls;
function render() {
  if (shot || reduced.matches) lift = mode === "start" ? 0 : 1;
  calls = stage?.draw(time, wind, p, turn, lift);
}
function modeTo(next) {
  mode = next;
  form.hidden = next !== "edit";
  $("#start").hidden = next !== "start";
  $("#done").hidden = next !== "done";
  $("#styles").style.visibility =
    next === "flight" || next === "done" ? "hidden" : "";
  $("#journal").disabled = next === "flight";
  $("#status").textContent = next === "flight" ? "Rising into the night…" : "";
  render();
}
function print() {
  stage?.print(style, wish.value.trim());
  $("#count").textContent = wish.value.length + " / 48";
  $("#send").disabled = !wish.value.trim();
  render();
}
function edit() {
  if (mode !== "start") return;
  turn = 0;
  print();
  modeTo("edit");
  wish.focus();
}
$("#write").onclick = edit;
wish.oninput = print;
$("#cancel").onclick = () => {
  wish.value = "";
  print();
  modeTo("start");
  $("#write").focus();
};
function design(dir) {
  if (mode === "done" || mode === "flight") return;
  style = (style + dir + 3) % 3;
  $("#design").textContent = ["Pines", "Waves", "Blossom"][style];
  rustle(0.48);
  print();
}
$("#prev").onclick = () => design(-1);
$("#next").onclick = () => design(1);
function arrived() {
  p = 1;
  $("#message").textContent = wishes[0];
  modeTo("done");
  if (!dialog.open) $("#again").focus({ preventScroll: true });
}
form.onsubmit = (e) => {
  e.preventDefault();
  if (mode !== "edit" || !wish.value.trim()) return;
  wishes.unshift(wish.value.trim());
  save();
  launch = performance.now();
  modeTo("flight");
  rustle(1);
  if (reduced.matches || !stage) arrived();
};
function reset() {
  p = wind = turn = time = 0;
  wish.value = "";
  print();
  modeTo("start");
}
$("#again").onclick = reset;
function list() {
  $("#entries").replaceChildren();
  $("#note").textContent = !wishes.length
    ? "Your released wishes will appear here."
    : stored
      ? "Only visible in this browser."
      : "Available until you close this page.";
  wishes.forEach((msg, i) => {
    const article = document.createElement("article"),
      text = document.createElement("p"),
      del = document.createElement("button");
    text.textContent = msg;
    del.textContent = "Delete";
    if (mode !== "edit") {
      const replay = document.createElement("button");
      replay.textContent = "Relight";
      replay.onclick = () => {
        dialog.close();
        reset();
        wish.value = msg;
        edit();
      };
      text.append(replay);
    }
    del.onclick = () => {
      wishes.splice(i, 1);
      save();
      list();
      if (i === 0 && mode === "done") reset();
    };
    article.append(text, del);
    $("#entries").append(article);
  });
}
$("#journal").onclick = () => {
  list();
  dialog.showModal();
};
$("#close").onclick = () => dialog.close();
let on = false;
$("#sound").onclick = () => {
  on = !on;
  air(on);
  $("#sound").setAttribute("aria-pressed", on);
  $("#sound span").textContent = on ? "Sound on" : "Sound off";
};
$("#full").hidden = !document.fullscreenEnabled;
$("#full").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    $("#full").hidden = true;
  }
};
let drag = null,
  travel = 0;
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  drag = e.clientX;
  travel = 0;
};
canvas.onpointermove = (e) => {
  if (drag === null) return;
  const dx = (e.clientX - drag) / innerWidth;
  travel += Math.abs(e.clientX - drag);
  wind = Math.max(-1, Math.min(1, wind + dx * 6));
  turn += dx * 7;
  drag = e.clientX;
  rustle(Math.abs(wind));
  if (reduced.matches || shot) render();
};
canvas.onpointerup = (e) => {
  if (travel < 5 && stage?.hit(e.clientX / innerWidth, e.clientY / innerHeight))
    edit();
};
canvas.onlostpointercapture = () => {
  drag = null;
  if (reduced.matches || shot) {
    wind = turn = 0;
    render();
  }
};
window.onkeydown = (e) => {
  if (dialog.open) return;
  if (e.key === "Escape" && mode === "edit") return $("#cancel").click();
  if (e.target === wish) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
    return;
  }
  if (e.key === "ArrowRight" || e.key === "ArrowLeft")
    design(e.key === "ArrowRight" ? 1 : -1);
  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    wind = e.key === "ArrowUp" ? 1 : -1;
    render();
  }
  if (e.key.toLowerCase() === "m") $("#sound").click();
  if (e.key.toLowerCase() === "r" && mode !== "edit") reset();
  if (e.code === "Space" && e.target.tagName !== "BUTTON") {
    e.preventDefault();
    if (mode === "done") reset();
    else edit();
  }
};
function tick(now) {
  const dt = Math.min(0.05, (now - last) * 0.001);
  last = now;
  time += dt;
  if (drag === null) {
    wind *= Math.exp(-dt * 2);
    turn *= Math.exp(-dt * 4);
  }
  lift += ((mode === "start" ? 0 : 1) - lift) * (1 - Math.exp(-dt * 11));
  if (mode === "flight") {
    p = Math.max(0, (now - launch) / 4000);
    if (p >= 1) arrived();
  }
  render();
  raf = requestAnimationFrame(tick);
}
let visible = true;
function sync() {
  cancelAnimationFrame(raf);
  if (reduced.matches && mode === "flight") arrived();
  if (!shot && !reduced.matches && visible && !document.hidden && stage) {
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }
  render();
}
new IntersectionObserver((entries) => {
  visible = entries[0].isIntersecting;
  sync();
}).observe(canvas);
document.onvisibilitychange = sync;
reduced.onchange = sync;
window.onresize = () => {
  stage?.resize();
  render();
};
sync();
if (params.has("debug"))
  window.__stage = {
    get calls() {
      return calls;
    },
    seek(v) {
      p = v;
      if (p === 1) arrived();
      else render();
    },
  };
