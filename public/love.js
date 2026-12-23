// Dar un corazón: un "pop" con dos campanitas y corazones que suben desde el botón.
import { animate } from './vendor/anime.js';
import { heartIcon } from './drawings.js';
import { chime } from './sound.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function love(button) {
  chime();
  if (calm) return;
  const icon = button.querySelector('.heart');
  animate(icon, { scale: [1, 0.55, 1.5, 0.9, 1], rotate: [0, -12, 8, 0], duration: 620, ease: 'out(2)' });

  const box = icon.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'love';
  layer.style.left = `${box.left + box.width / 2}px`;
  layer.style.top = `${box.top + box.height / 2}px`;
  layer.innerHTML = `<i></i>${heartIcon.repeat(9)}`;
  (button.closest('dialog') || document.body).append(layer); // dentro del visor, o quedaría tapado
  animate(layer.firstChild, { scale: [0.2, 2.6], opacity: [0.9, 0], duration: 520, ease: 'out(3)' });
  const colors = ['#d93349', '#d93672', '#ee9fb7', '#e08e79'];
  layer.querySelectorAll('.heart').forEach((h, i) => {
    h.style.fill = colors[i % colors.length];
    const side = (i - 4) * 13 + (Math.random() * 14 - 7);
    animate(h, {
      translateX: [0, side * 0.7, side], translateY: [0, -(55 + Math.random() * 75)],
      scale: [0, 0.6 + Math.random() * 0.7, 0.3], rotate: [0, Math.random() * 60 - 30], opacity: [1, 1, 0],
      duration: 900 + Math.random() * 500, delay: i * 22, ease: 'out(2)',
    });
  });
  setTimeout(() => layer.remove(), 1800);
}
