/**
 * Bespoke Horological Brass Reticle Cursor.
 * Automatically disabled on touch devices and prefers-reduced-motion.
 */
export function initCursor(reducedMotion) {
  const isFine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!isFine || reducedMotion) {
    return { setLabel: () => {}, setActive: () => {}, destroy: () => {} };
  }

  const root = document.createElement('div');
  root.className = 'hs-cursor';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `
    <div class="hs-cursor-ring"></div>
    <div class="hs-cursor-dot"></div>
    <div class="hs-cursor-label"></div>
  `;
  document.body.appendChild(root);
  document.body.classList.add('has-cursor');

  const labelEl = root.querySelector('.hs-cursor-label');
  let tx = window.innerWidth * 0.5;
  let ty = window.innerHeight * 0.5;
  let cx = tx;
  let cy = ty;
  let visible = false;
  let rafId = 0;

  const onMove = (e) => {
    tx = e.clientX;
    ty = e.clientY;
    if (!visible) {
      visible = true;
      cx = tx;
      cy = ty;
      root.classList.add('is-visible');
    }
    const target = e.target;
    const interactive = target && target.closest && target.closest('button, a, input, [role="slider"]');
    root.classList.toggle('is-active', Boolean(interactive));
  };

  const onDown = () => root.classList.add('is-down');
  const onUp = () => root.classList.remove('is-down');
  const onLeave = () => {
    visible = false;
    root.classList.remove('is-visible');
  };

  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  document.addEventListener('mouseleave', onLeave, { passive: true });

  const tick = () => {
    cx += (tx - cx) * 0.28;
    cy += (ty - cy) * 0.28;
    root.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);

  return {
    setLabel(text) {
      if (text) {
        labelEl.textContent = text;
        root.classList.add('has-label');
      } else {
        root.classList.remove('has-label');
      }
    },
    setActive(flag) {
      root.classList.toggle('is-active', Boolean(flag));
    },
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('mouseleave', onLeave);
      document.body.classList.remove('has-cursor');
      root.remove();
    },
  };
}
