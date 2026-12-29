let ctx, gain, filter;
export function air(on) {
  if (!ctx) {
    ctx = new AudioContext();
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    gain = ctx.createGain();
    gain.gain.value = 0;
    filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 310;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }
  ctx.resume();
  ramp(gain.gain, on ? 0.16 : 0, 0.12);
}
function ramp(param, value, t) {
  param.cancelScheduledValues(ctx.currentTime);
  param.setTargetAtTime(value, ctx.currentTime, t);
}
export function rustle(intensity) {
  if (!ctx) return;
  ramp(filter.frequency, 310 + intensity * 950, 0.06);
  filter.frequency.setTargetAtTime(310, ctx.currentTime + 0.16, 0.45);
}
