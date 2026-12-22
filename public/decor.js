// Piezas dibujadas a partir de la invitación: placa con lazo, sobre y sello.
const el = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });

const PLAQUE = `<svg viewBox="150 8 668 636" aria-hidden="true">
  <path d="M484 104C435 104 395 128 350 137C330 134 310 132 290 132C240 132 200 155 194 196C170 205 158 222 163 240C172 275 220 315 220 370C220 425 172 465 163 500C158 518 170 535 194 544C200 585 240 606 290 606C310 606 330 604 350 601C395 625 435 634 484 634C533 634 573 625 618 601C638 604 658 606 678 606C728 606 768 585 774 544C798 535 810 518 805 500C796 465 748 425 748 370C748 315 796 275 805 240C810 222 798 205 774 196C768 155 728 132 678 132C658 132 638 134 618 137C573 128 533 104 484 104z" fill="#e08e79" stroke="#996633" stroke-width="7"/>
  <path d="M484 122C437 122 400 144 358 153C339 150 320 148 301 148C254 148 217 169 211 208C188 216 177 232 182 249C190 281 235 318 235 369C235 421 190 458 182 490C177 507 188 523 211 531C217 569 254 589 301 589C320 589 339 587 358 584C400 607 437 615 484 615C530 615 567 607 609 584C628 587 647 589 666 589C713 589 750 569 756 531C779 523 790 507 785 490C777 458 732 421 732 369C732 318 777 281 785 249C790 232 779 216 756 208C750 169 713 148 666 148C647 148 628 150 609 153C567 144 530 122 484 122z" fill="none" stroke="#fffdf6" stroke-width="8"/>
  <g class="bow" fill="none" stroke="#ded3cb" stroke-width="9" stroke-linecap="round">
    <path d="M482 92C440 18 306 2 302 78c-3 66 118 62 180 14C530 14 664 2 672 84c6 72-122 82-190 8"/>
    <path d="M482 92C410 66 290 86 286 148c-2 62 130 38 196-56 60 14 190 18 194 66 2 56-140 34-194-66"/>
    <path d="M482 92c-28 72-92 66-134 116M482 92c44 34 66 60 80 116" stroke-width="15"/>
  </g></svg>`;

// Letra por letra para poder animarlas; el lector de pantalla recibe el nombre entero.
function letters(cls, text) {
  const root = el('span', cls);
  root.append(...[...text].map((c) => el('span', 'letter', c)));
  return root;
}

// "Constanze y Andrés" → dos nombres en mayúsculas con la "y" manuscrita en medio
export function plaque(couple) {
  const root = el('span', 'plaque');
  root.innerHTML = PLAQUE;
  const names = el('span', 'plaque-names');
  const parts = couple.split(/\s+(y|e|&)\s+/);
  parts.forEach((t, i) => names.append(letters(i % 2 ? 'and' : 'who', t), ' '));
  // El nombre más largo decide el tamaño para que siempre quepa.
  names.style.setProperty('--len', Math.max(9, ...parts.map((t) => t.length)));
  names.setAttribute('aria-hidden', 'true');
  root.append(names, el('span', 'sr-only', couple));
  return root;
}

// Sobre abierto: lo que se ponga en `slot` se asoma por detrás del bolsillo.
export function envelope(text, couple) {
  const root = el('span', 'envelope');
  root.innerHTML = `
    <svg class="env-back" viewBox="0 0 400 340" aria-hidden="true"><path d="M6 140h388v120H6z" fill="#b5a88b"/></svg>
    <svg class="env-flap" viewBox="0 0 400 340" aria-hidden="true"><path d="M4 142 190 18q10-7 20 0l186 124z" fill="#cabd9f"/></svg>
    <span class="env-slot"></span>
    <svg class="env-front" viewBox="0 0 400 340" aria-hidden="true"><path d="M4 140 200 252 396 140v188q0 8-8 8H12q-8 0-8-8z" fill="#ded4bf"/><path d="M8 334 170 236M392 334 230 236M4 140 200 252 396 140" fill="none" stroke="#c7b299" stroke-width="2"/></svg>
    <svg class="env-wax" viewBox="0 0 400 340" aria-hidden="true"><path d="M200 203c14-4 24 5 31 13 9 8 8 19 5 29-2 13-11 22-23 26-13 5-25 2-34-6-11-8-17-19-14-33 2-14 14-26 35-29z" fill="#646931"/><circle cx="200" cy="237" r="26" fill="none" stroke="#4d5224" stroke-width="2"/></svg>
    <span class="env-seal" aria-hidden="true"></span>
    <span class="env-label"></span>`;
  const label = root.querySelector('.env-label');
  label.textContent = text;
  root.querySelector('.env-seal').textContent = couple.split(/\s+(?:y|e|&)\s+/).map((n) => n[0]).join('&');
  return { root, label, slot: root.querySelector('.env-slot') };
}
