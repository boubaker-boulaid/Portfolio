import { useEffect } from 'react';
import { gsap, MOTION_OK } from './gsap.js';

const BURST_ON = '.btn, button, .hero__cv, .socials__link';
const COLORS = ['#dfff00', '#eaff4d', '#bca5ff', '#ffffff'];

/** A point that keeps following the mouse, a short step behind it. */
function follow() {
  const dot = document.createElement('div');
  dot.className = 'cursor-dot';
  dot.setAttribute('aria-hidden', 'true');
  document.body.append(dot);
  const vars = { duration: 0.35, ease: 'power3.out' };
  const x = gsap.quickTo(dot, 'x', vars);
  const y = gsap.quickTo(dot, 'y', vars);
  let visible = false;

  const show = (on) => {
    visible = on;
    dot.classList.toggle('is-visible', on);
  };

  const onMove = (event) => {
    if (event.pointerType === 'touch') return;
    // Appear under the cursor instead of flying in from the corner.
    if (!visible) {
      x(event.clientX, event.clientX);
      y(event.clientY, event.clientY);
      show(true);
    } else {
      x(event.clientX);
      y(event.clientY);
    }
  };
  const onLeave = () => show(false);

  document.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  return () => {
    document.removeEventListener('pointermove', onMove);
    document.documentElement.removeEventListener('pointerleave', onLeave);
    gsap.killTweensOf(dot);
    dot.remove();
  };
}

/** Clicking a button throws sparks, confetti and a shockwave from the click. */
function explode() {
  const canvas = document.createElement('canvas');
  canvas.className = 'burst';
  canvas.setAttribute('aria-hidden', 'true');
  // A popover sits in the top layer, so bursts also show over modal dialogs.
  canvas.popover = 'manual';
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');

  let particles = [];
  let waves = [];
  let running = false;

  const resize = () => {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const stop = () => {
    running = false;
    gsap.ticker.remove(draw);
    if (canvas.matches(':popover-open')) canvas.hidePopover();
  };

  function draw() {
    const step = Math.min(gsap.ticker.deltaRatio(60), 3); // 1 = one 60fps frame
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    waves = waves.filter((w) => w.life > 0);
    waves.forEach((w) => {
      w.life -= 0.035 * step;
      const grow = 1 - Math.max(w.life, 0) ** 3;
      ctx.globalAlpha = Math.max(w.life, 0);
      ctx.strokeStyle = COLORS[0];
      ctx.lineWidth = 1 + 3 * Math.max(w.life, 0);
      ctx.beginPath();
      ctx.arc(w.x, w.y, 8 + grow * 70, 0, Math.PI * 2);
      ctx.stroke();
    });

    particles = particles.filter((p) => p.life > 0);
    particles.forEach((p) => {
      p.life -= p.fade * step;
      p.vx *= 0.93 ** step;
      p.vy = p.vy * 0.93 ** step + 0.28 * step; // drag, then gravity
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.angle += p.spin * step;
      ctx.globalAlpha = Math.max(Math.min(p.life * 1.5, 1), 0);
      ctx.fillStyle = ctx.strokeStyle = p.color;
      if (p.shape === 'spark') {
        ctx.lineWidth = 2.5 * Math.max(p.life, 0);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 2.4, p.y - p.vy * 2.4);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        if (p.shape === 'square') {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    });
    ctx.globalAlpha = 1;

    if (!particles.length && !waves.length) stop();
  }

  const burst = (x, y) => {
    for (let i = 0; i < 44; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 9;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        life: 1,
        fade: 0.014 + Math.random() * 0.016,
        size: 4 + Math.random() * 6,
        angle,
        spin: (Math.random() - 0.5) * 0.4,
        color: COLORS[i % COLORS.length],
        shape: ['spark', 'square', 'dot'][i % 3],
      });
    }
    waves.push({ x, y, life: 1 });
    if (!running) {
      running = true;
      canvas.showPopover?.();
      gsap.ticker.add(draw);
    }
  };

  const onClick = (event) => {
    const el = event.target.closest?.(BURST_ON);
    if (!el) return;
    // Keyboard "clicks" have no pointer position: burst from the element.
    if (event.detail === 0) {
      const box = el.getBoundingClientRect();
      burst(box.left + box.width / 2, box.top + box.height / 2);
    } else {
      burst(event.clientX, event.clientY);
    }
  };

  resize();
  window.addEventListener('resize', resize);
  // Capture phase: runs even if a handler stops the click from bubbling.
  document.addEventListener('click', onClick, true);
  return () => {
    window.removeEventListener('resize', resize);
    document.removeEventListener('click', onClick, true);
    stop();
    canvas.remove();
  };
}

/**
 * Cursor effects. Both are skipped for reduced-motion visitors; the following
 * point also needs a mouse or trackpad, while bursts work on touch too.
 */
export function useCursorFx() {
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add(`${MOTION_OK} and (hover: hover) and (pointer: fine)`, follow);
    mm.add(MOTION_OK, explode);
    return () => mm.revert();
  }, []);
}
