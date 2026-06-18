/* ===== Shared API & Utility Functions ===== */
const API = '';

async function api(path, opts = {}) {
  const res = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw err;
  }
  return res.json();
}

/* Toast */
function toast(m) {
  let box = document.getElementById('toastBox');
  if (!box) { box = document.createElement('div'); box.id = 'toastBox'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast-item'; t.textContent = m;
  box.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = '.4s'; }, 2200);
  setTimeout(() => t.remove(), 2700);
}

/* Modal */
function showModal(html) {
  let mask = document.getElementById('modalMask');
  if (!mask) { mask = document.createElement('div'); mask.id = 'modalMask'; mask.className = 'modal-mask'; document.body.appendChild(mask); }
  let box = document.getElementById('modalBox');
  if (!box) { box = document.createElement('div'); box.id = 'modalBox'; box.className = 'modal'; mask.appendChild(box); }
  mask.onclick = (e) => { if (e.target === mask) closeModal(); };
  box.innerHTML = '<button class="m-close" onclick="closeModal()">✕</button>' + html;
  mask.classList.add('show');
}
function closeModal() {
  const mask = document.getElementById('modalMask');
  if (mask) mask.classList.remove('show');
}

/* Date formatting */
function fmtDate(d) {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('zh-CN');
}
function fmtDateTime(d) {
  if (!d) return '-';
  return new Date(d).toLocaleString('zh-CN');
}

/* SVG chart helper */
function vChart(pts, limit, lastLabel) {
  const xs = [14, 62, 110, 158, 206, 254, 300];
  let s = '<svg viewBox="0 0 320 110" style="width:100%">';
  if (limit) s += `<line x1="0" y1="${limit[0]}" x2="320" y2="${limit[0]}" stroke="#fca5a5" stroke-dasharray="4 4"/><text x="2" y="${limit[0]-4}" font-size="9" fill="#ef4444">${limit[1]}</text>`;
  s += `<polyline points="${pts.map((y, i) => xs[i] + ',' + y).join(' ')}" fill="none" stroke="#1565d8" stroke-width="2.5" stroke-linecap="round"/>`;
  s += `<circle cx="300" cy="${pts[6]}" r="4" fill="#1565d8"/>`;
  if (lastLabel) s += `<text x="232" y="${pts[6]+18}" font-size="9" fill="#64748b">最新 ${lastLabel}</text>`;
  s += '<line x1="0" y1="102" x2="320" y2="102" stroke="#e5eaf1"/></svg>';
  return s;
}

/* Get query param */
function getParam(k) {
  return new URLSearchParams(location.search).get(k);
}
