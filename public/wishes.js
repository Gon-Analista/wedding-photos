const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text ?? '' });

// Tarjeta de un mensaje. `onDelete` aparece solo si quien mira puede borrarlo y pide confirmar con otro toque.
export function wishCard(w, onDelete) {
  const li = el('li', 'wish');
  const text = el('p', 'wish-text', w.text);
  text.dir = 'auto';
  li.append(text);
  if (w.name) li.append(el('p', 'wish-name', w.name));
  if (onDelete) {
    const btn = el('button', 'link', 'Borrar');
    let sure = false;
    btn.onclick = async () => {
      if (!sure) { sure = true; btn.textContent = 'Toca otra vez para borrar'; return; }
      btn.disabled = true;
      try { await onDelete(w); li.remove(); } catch { btn.textContent = 'No se pudo borrar'; sure = false; btn.disabled = false; }
    };
    li.append(btn);
  }
  return li;
}
