// Drobné UI pomocníky: escapování, ikony, prstence, spodní panely (sheety), toast.

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const icon = (name, cls = '') => `<svg class="ico ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

/** Kruhový ukazatel (prstenec) z návrhu. */
export function ring(size, thickness, pct, color, inner = '') {
  const r = (size - thickness) / 2, c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct || 0));
  return `<div class="ring" style="--s:${size}px">
    <svg viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <circle class="track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${thickness}"/>
      <circle class="val" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${thickness}" stroke="var(--${color})"
        stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" ${p === 0 ? 'stroke-opacity="0"' : ''}/>
    </svg>
    <div class="ring-c">${inner}</div>
  </div>`;
}

/** Kruh s poměrem živin: parts = [[kcal, barva], …], uprostřed text. */
export function macroRing(big, small, parts) {
  const sum = parts.reduce((a, x) => a + x[0], 0), S = 104, T = 9, r = (S - T) / 2, c = 2 * Math.PI * r;
  const ps = parts.filter(x => sum && x[0] / sum > 0.005), gap = ps.length > 1 ? 4 : 0; let at = 0;
  const arcs = ps.map(([v, col]) => { const len = v / sum * c, o = at; at += len;
    return `<circle cx="${S / 2}" cy="${S / 2}" r="${r}" fill="none" stroke="var(--${col})" stroke-width="${T}" stroke-dasharray="${Math.max(1, len - gap)} ${c}" stroke-dashoffset="${-o}"/>`; }).join('');
  return `<div class="ring" style="--s:${S}px"><svg viewBox="0 0 ${S} ${S}" aria-hidden="true"><circle class="track" cx="${S / 2}" cy="${S / 2}" r="${r}" stroke-width="${T}"/>${arcs}</svg>
    <div class="ring-c"><span class="kcal-num num" style="font-size:${big.length > 5 ? 26 : big.length > 4 ? 29 : 34}px">${big}</span><span class="b-s muted" style="font-size:11px">${small}</span></div></div>`;
}

export const progress = (pct, color = 'accent', cls = '') =>
  `<div class="progress ${cls}"><i style="width:${Math.max(0, Math.min(100, pct * 100))}%;background:var(--${color})"></i></div>`;

// ---------- toast ----------
let toastTimer;
export function toast(msg, ms = 2600) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// ---------- sheet ----------
const stack = [];

/**
 * Otevře spodní panel. `render` vrací HTML, `actions` jsou obsluhy pro [data-act].
 * Vrací objekt { el, close, rerender }.
 */
export function openSheet({ title = '', eyebrow = '', render, actions = {}, onMount, onClose, full = false, closable = true }) {
  const root = document.getElementById('sheet-root');
  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  const el = document.createElement('section');
  el.className = 'sheet' + (full ? ' full' : '');
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  root.append(backdrop, el);

  const api = {
    el,
    close() {
      const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
      backdrop.remove(); el.remove(); onClose && onClose();
    },
    rerender() {
      const name = typeof title === 'function' ? title() : title, sub = typeof eyebrow === 'function' ? eyebrow() : eyebrow;
      el.innerHTML = `${full ? '' : '<div class="grip" style="margin:0 auto"></div>'}
        ${name || closable ? `<header class="sheet-head"><div class="col gap-2">${sub ? `<span class="b-s muted">${esc(sub)}</span>` : ''}<h2 class="t-m" style="margin:0;font-size:22px">${esc(name)}</h2></div>
        ${closable ? `<button class="icon-btn" data-act="__close" type="button" aria-label="Zavřít">${icon('close', 's18')}</button>` : ''}</header>` : ''}
        ${render(api)}`;
      onMount && onMount(api);
    },
  };
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-act]'); if (!t || !el.contains(t)) return;
    if (t.dataset.act === '__close') return api.close();
    const fn = actions[t.dataset.act]; if (fn) fn(t, api, e);
  });
  if (closable) backdrop.addEventListener('click', () => api.close());
  stack.push(api);
  api.rerender();
  return api;
}

export function closeTopSheet() { const s = stack[stack.length - 1]; if (s) { s.close(); return true; } return false; }

export function confirmSheet({ title, text, ok = 'Potvrdit', danger = false }) {
  return new Promise(resolve => {
    let done = false;
    const s = openSheet({
      title,
      render: () => `<p class="b-m muted" style="margin:0">${esc(text)}</p>
        <div class="fields"><button class="btn secondary full" data-act="no" type="button">Zrušit</button>
        <button class="btn ${danger ? 'danger' : 'primary'} full" data-act="yes" type="button">${esc(ok)}</button></div>`,
      actions: { yes: () => { done = true; s.close(); resolve(true); }, no: () => s.close() },
      onClose: () => { if (!done) resolve(false); },
    });
  });
}

export const num = (v, fallback = 0) => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : fallback; };

/** Avatar: profilová fotka, jinak iniciály. */
export function avatar(p, cls = '') {
  if (p?.photo && /^data:image\/(jpeg|png|webp);base64,/.test(p.photo)) return `<div class="avatar ${cls}"><img src="${p.photo}" alt=""></div>`;
  const ini = (p?.name || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
  return `<div class="avatar ${cls}">${esc(ini)}</div>`;
}

/** Zmenší a ořízne fotku na čtverec (JPEG data URL) – kvůli místu v úložišti. */
export function squareImage(file, size = 256) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight);
      const c = document.createElement('canvas'); c.width = c.height = size;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
  });
}
