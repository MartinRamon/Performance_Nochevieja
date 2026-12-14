import confetti from 'canvas-confetti';

const colors = ['#f7c948', '#ffe08a', '#ff4fa3', '#3be8ff', '#ffffff'];

export function burst(scale = 1) {
  confetti({ particleCount: Math.round(120 * scale), spread: 90, startVelocity: 45, origin: { y: 0.6 }, colors });
}

/** Fuegos artificiales durante `ms` milisegundos. */
export function fireworks(ms = 4000) {
  const end = Date.now() + ms;
  const tick = () => {
    confetti({
      particleCount: 60, startVelocity: 32, spread: 360, ticks: 70, gravity: 0.7, colors,
      origin: { x: 0.1 + Math.random() * 0.8, y: 0.15 + Math.random() * 0.35 },
    });
    if (Date.now() < end) setTimeout(tick, 280);
  };
  tick();
}
