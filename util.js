export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.setAttribute('style', v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(String(c))); }
  return e;
}
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 2600);
}

const stack = [];
export function openSheet(title, body, { full = false, onClose } = {}) {
  const back = h('div', { class: 'backdrop' });
  const item = { close };
  const sh = h('div', { class: 'sheet' + (full ? ' full' : '') },
    h('div', { class: 'sheet-head' }, h('span', {}, title), h('button', { class: 'icon', onclick: () => close() }, '✕')),
    h('div', { class: 'sheet-body' }, body));
  back.append(sh);
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  document.body.append(back);
  function close() {
    const i = stack.indexOf(item); if (i < 0) return;
    stack.splice(i, 1); back.remove(); onClose && onClose();
  }
  stack.push(item);
  return close;
}
export function closeTopSheet() { const t = stack[stack.length - 1]; if (t) { t.close(); return true; } return false; }

export function form(title, fields, ok = 'Guardar') {
  return new Promise((res) => {
    let finished = false;
    const inputs = {};
    const body = h('div', {});
    for (const f of fields) {
      let inp;
      if (f.type === 'select') {
        inp = h('select', {}, f.options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: String(v) === String(f.value) }, l); }));
      } else if (f.type === 'textarea') { inp = h('textarea', { rows: f.rows || 4 }); inp.value = f.value ?? ''; }
      else if (f.type === 'checkbox') { inp = h('input', { type: 'checkbox' }); inp.checked = !!f.value; }
      else {
        const lid = f.list ? 'dl-' + f.name : null;
        inp = h('input', { type: f.type || 'text', list: lid }); inp.value = f.value ?? '';
        if (lid) body.append(h('datalist', { id: lid }, f.list.map((o) => h('option', { value: o }))));
      }
      inputs[f.name] = inp;
      body.append(h('label', { class: 'field' + (f.type === 'checkbox' ? ' row' : '') }, f.type === 'checkbox' ? [inp, h('span', {}, f.label)] : [h('span', {}, f.label), inp]));
    }
    const close = openSheet(title, body, { onClose: () => { if (!finished) { finished = true; res(null); } } });
    body.append(h('button', { class: 'btn primary wide', onclick: () => {
      const out = {};
      for (const f of fields) { const i = inputs[f.name]; out[f.name] = f.type === 'checkbox' ? i.checked : i.value; }
      finished = true; close(); res(out);
    } }, ok));
  });
}
export function confirmBox(msg, ok = 'Confirmar') {
  return new Promise((res) => {
    let finished = false;
    const end = (v) => { finished = true; close(); res(v); };
    const body = h('div', {}, h('p', {}, msg),
      h('div', { class: 'row gap', style: 'margin-top:14px' },
        h('button', { class: 'btn', style: 'flex:1', onclick: () => end(false) }, 'Agora não'),
        h('button', { class: 'btn primary', style: 'flex:1', onclick: () => end(true) }, ok)));
    const close = openSheet('Confirmar', body, { onClose: () => { if (!finished) { finished = true; res(false); } } });
  });
}
