import { trials } from '../engine/meridian.js';
import './meridian.css';

const names = ['Azimuth', 'Ecliptic', 'Meridian', 'Precession'];

export function installTrial(root, stage, sound) {
  const toggle = document.createElement('button');
  toggle.className = 'hs-btn';
  toggle.id = 'trial-toggle';
  toggle.textContent = 'Meridian trial';
  toggle.setAttribute('aria-pressed', 'false');
  root.querySelector('.hs-brand').after(toggle);
  const panel = document.createElement('section');
  panel.id = 'trial-panel';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="orbit-help" aria-hidden="true">← Drag to orbit →</div>
    <div class="trial-guide">
      <div id="trial-score"></div>
      <h2></h2>
      <p id="trial-rule"></p>
    </div>
    <div class="drives">${names.map((name,i)=>`
      <button data-gear="${i}" title="Turn ${name} (key ${i+1})">
        <svg viewBox="-32 -32 64 64" aria-hidden="true">
          <circle r="27" fill="none" stroke="currentColor"/>
          <circle r="23" fill="none" stroke="currentColor" stroke-dasharray="1 3.014" stroke-width="3"/>
          <path d="M0 -29L5 -18H-5Z"/>
        </svg>
        <strong></strong><span>${name}</span>
      </button>`).join('')}
    </div>
    <div class="trial-tools">
      <button class="hs-btn" id="undo">Undo</button>
      <button class="hs-btn" id="hint">Hint</button>
      <button class="hs-btn" id="restart">Restart</button>
      <button class="hs-btn" id="continue"></button>
    </div>
    <span role="status" class="trial-status"></span>`;
  root.querySelector('.hs-hud').append(panel);
  const find = selector => panel.querySelector(selector);
  const gears = [...panel.querySelectorAll('[data-gear]')];
  const status = find('[role=status]');
  let previous = null, count = -1;
  function sync() {
    const t = stage.state.trial;
    if (previous === t && (!t || count === t.moves.length)) return;
    previous = t;
    root.classList.toggle('playing', !!t);
    toggle.textContent = t ? 'Back to observatory' : 'Meridian trial';
    toggle.setAttribute('aria-pressed', String(!!t));
    panel.hidden = !t;
    if (!t) return;
    find('.orbit-help').hidden = t.solved;
    count = t.moves.length;
    const locks = t.dials.filter(v => !v).length;
    find('#trial-score').textContent = `Trial ${t.level+1}/3 · ${count} moves · Par ${t.par}`;
    find('h2').textContent = t.solved ? 'Syzygy locked' : t.spec.title;
    find('#trial-rule').textContent = t.solved
      ? count === t.par ? 'Perfect alignment in the fewest possible moves.' : `All four rings aligned. Best possible score is ${t.par}.`
      : t.spec.rule;
    status.textContent = t.solved ? 'All four rings locked' : `${locks} of four rings aligned`;
    gears.forEach((btn, i) => {
      const angle = t.dials[i]*60;
      btn.querySelector('strong').textContent = angle+'°';
      btn.querySelector('path').setAttribute('transform', `rotate(${angle})`);
      btn.classList.toggle('aligned', !angle);
      btn.classList.remove('suggested');
      btn.disabled = t.solved;
    });
    find('#undo').disabled = !count;
    find('#hint').hidden = t.solved;
    find('#continue').hidden = !t.solved;
    find('#continue').textContent = t.level === trials.length-1 ? 'Finish' : 'Next trial';
  }
  function toggleTrial() {
    if (stage.state.trial) stage.leaveTrial();
    else stage.startTrial();
    sync();
    toggle.focus({preventScroll:true});
  }
  toggle.onclick = toggleTrial;
  gears.forEach((btn,i) => btn.onclick = () => {
    sound.unlock();
    stage.strikeRing(i);
    sync();
  });
  find('#hint').onclick = () => {
    const i = stage.state.trial.hint;
    if (i < 0) return;
    gears[i].classList.add('suggested');
    status.textContent = 'Turn '+names[i];
    gears[i].focus({preventScroll:true});
  };
  find('#undo').onclick = () => { stage.state.trial.undo(); sync(); };
  find('#restart').onclick = () => { stage.resetExperience(); sync(); };
  find('#continue').onclick = () => {
    const next = stage.state.trial.level+1;
    if (next === trials.length) return toggleTrial();
    stage.startTrial(next);
    sync();
    gears[0].focus({preventScroll:true});
  };
  return sync;
}
