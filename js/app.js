import { load, getState, subscribe, mutate, me, member, project, createWorkspace, replaceState, resetAll, setStatus, log, STATUSES } from './store.js';
import { esc, icon, logo, avatar, toast, closeModal, confirmBox, today, diffDays, relDue } from './util.js';
import * as V from './views.js';
import { openTask, openProject, openMember, openPalette } from './modals.js';

const $app = document.getElementById('app');
let sidebarOpen = false, bellOpen = false;

const NAV = [
  ['dashboard', 'Dashboard', 'home'], ['board', 'Tablero', 'board'], ['list', 'Lista', 'list'],
  ['calendar', 'Calendario', 'calendar'], ['projects', 'Proyectos', 'folder'], ['team', 'Equipo', 'team'], ['settings', 'Ajustes', 'settings'],
];

function route() {
  const [, name = 'dashboard', arg = ''] = location.hash.split('/');
  return { name: NAV.some((n) => n[0] === name) ? name : 'dashboard', arg };
}

// ---------- Auth / onboarding ----------
function authScreen() {
  const s = getState();
  const hero = `<div class="auth-hero"><div class="brand">${logo(36)}<span>Cadence</span></div>
    <h2>El ritmo de tu equipo,<br>en un solo lugar.</h2>
    <ul>${['Tableros kanban con arrastrar y soltar', 'Dashboards con métricas en vivo', 'Calendario, equipos y proyectos', 'Paleta de comandos con Ctrl+K'].map((t) => `<li>${icon('check', 16)}${t}</li>`).join('')}</ul></div>`;
  if (s.members.length) {
    return `<div class="auth">${hero}<div class="auth-card"><h1>Bienvenido de vuelta</h1><p class="muted">Elegí tu perfil para entrar a <b>${esc(s.workspace)}</b>.</p>
      <div class="user-pick">${s.members.map((m) => `<button data-action="login" data-id="${m.id}">${avatar(m, 36)}<span><b>${esc(m.name)}</b><small>${esc(m.role)} · ${esc(m.email)}</small></span></button>`).join('')}</div></div></div>`;
  }
  return `<div class="auth">${hero}<form class="auth-card" data-form="signup"><h1>Creá tu espacio</h1><p class="muted">Gratis y sin tarjeta. Tus datos quedan en este navegador.</p>
    <label>Tu nombre<input name="name" required autocomplete="name" placeholder="Ana García"></label>
    <label>Email de trabajo<input name="email" type="email" required autocomplete="email" placeholder="ana@empresa.com"></label>
    <label>Nombre del equipo<input name="workspace" required placeholder="Acme Studio"></label>
    <label class="chk"><input type="checkbox" name="demo" checked><span>Cargar proyectos y tareas de ejemplo</span></label>
    <button class="btn primary lg" type="submit">Comenzar</button></form></div>`;
}

// ---------- Shell ----------
function notifications() {
  const u = me();
  return getState().tasks.filter((t) => t.status !== 'done' && t.due && diffDays(t.due) <= 1 && (t.assignee === u.id)).sort((a, b) => (a.due < b.due ? -1 : 1));
}

function shell(main) {
  const s = getState(), u = me(), r = route();
  const open = s.tasks.filter((t) => t.status !== 'done').length;
  const notes = notifications();
  const dark = document.documentElement.dataset.theme === 'dark';
  return `<div class="shell ${sidebarOpen ? 'nav-open' : ''}">
    <aside class="sidebar">
      <div class="brand">${logo(30)}<div><span>Cadence</span><small>${esc(s.workspace)}</small></div></div>
      <nav>${NAV.slice(0, 6).map(([id, l, ic]) => `<a href="#/${id}" class="${r.name === id ? 'on' : ''}">${icon(ic)}<span>${l}</span>${id === 'list' ? `<em>${open}</em>` : ''}</a>`).join('')}</nav>
      <div class="side-sec"><span>Proyectos</span><button class="icon-btn" data-action="new-project" aria-label="Nuevo proyecto">${icon('plus', 14)}</button></div>
      <nav class="proj-nav">${s.projects.map((p) => `<a href="#/board/${p.id}" class="${r.name === 'board' && r.arg === p.id ? 'on' : ''}"><i class="dot" style="background:${p.color}"></i><span>${esc(p.name)}</span></a>`).join('')}</nav>
      <div class="side-foot"><a href="#/settings" class="${r.name === 'settings' ? 'on' : ''}">${icon('settings')}<span>Ajustes</span></a>
        <div class="me">${avatar(u, 34)}<div class="grow"><b>${esc(u.name)}</b><small>${esc(u.role)}</small></div><button class="icon-btn" data-action="logout" aria-label="Cerrar sesión" title="Cerrar sesión">${icon('logout', 16)}</button></div></div>
    </aside>
    <div class="scrim" data-action="nav-close"></div>
    <div class="content">
      <header class="topbar">
        <button class="icon-btn mob" data-action="nav-toggle" aria-label="Menú">${icon('menu')}</button>
        <button class="search-btn" data-action="palette">${icon('search', 16)}<span>Buscar o ir a…</span><kbd>Ctrl K</kbd></button>
        <div class="grow"></div>
        <button class="icon-btn" data-action="toggle-theme" aria-label="Cambiar tema">${icon(dark ? 'sun' : 'moon')}</button>
        <div class="bell-wrap"><button class="icon-btn" data-action="bell" aria-label="Notificaciones">${icon('bell')}${notes.length ? `<i class="badge">${notes.length}</i>` : ''}</button>
          ${bellOpen ? `<div class="pop"><div class="pop-h">Para vos</div>${notes.length ? notes.map((t) => `<button data-action="open-task" data-id="${t.id}"><span class="prio p-${t.priority}"></span><span class="grow">${esc(t.title)}</span><small class="${t.due < today() ? 'bad-t' : ''}">${relDue(t.due)}</small></button>`).join('') : '<p class="muted pad">Estás al día ✨</p>'}</div>` : ''}</div>
        <button class="btn primary sm hide-sm" data-action="new-task">${icon('plus', 16)} Nueva</button>
      </header>
      <main id="view" class="view">${main}</main>
    </div></div>`;
}

function render() {
  const a = document.activeElement, id = a?.id, pos = a?.selectionStart;
  const y = document.getElementById('view')?.scrollTop;
  const st = getState();
  if (!st.meId || !me()) { $app.innerHTML = authScreen(); return; }
  const r = route();
  let main;
  if (r.name === 'board') main = V.board(project(r.arg) ? r.arg : '');
  else main = V[r.name]();
  $app.innerHTML = shell(main);
  document.title = `${NAV.find((n) => n[0] === r.name)[1]} · Cadence`;
  const v = document.getElementById('view'); if (y) v.scrollTop = y;
  if (id) { const el = document.getElementById(id); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) { /* */ } } }
}

function applyTheme() {
  const t = getState().theme;
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

// ---------- Acciones ----------
const actions = {
  'open-task': (d) => { bellOpen = false; openTask(d.id); },
  'new-task': (d) => openTask(null, { status: d.status || undefined, projectId: d.project || (route().name === 'board' ? route().arg : '') || undefined }),
  'new-task-day': (d) => openTask(null, { due: d.date }),
  'new-project': () => openProject(null),
  'edit-project': (d) => openProject(d.id),
  'new-member': () => openMember(null),
  'edit-member': (d) => openMember(d.id),
  palette: () => openPalette(),
  'nav-toggle': () => { sidebarOpen = !sidebarOpen; render(); },
  'nav-close': () => { sidebarOpen = false; render(); },
  bell: () => { bellOpen = !bellOpen; render(); },
  'toggle-theme': () => mutate((s) => { s.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; }),
  'set-theme': (d) => mutate((s) => { s.theme = d.theme; }),
  login: (d) => mutate((s) => { s.meId = d.id; }),
  logout: () => mutate((s) => { s.meId = null; }),
  'clear-filters': () => { Object.assign(V.F, { q: '', assignee: '', prio: '' }); render(); },
  sort: (d) => { V.F.dir = V.F.sort === d.key ? -V.F.dir : 1; V.F.sort = d.key; render(); },
  'cal-prev': () => { V.F.cal = new Date(V.F.cal.getFullYear(), V.F.cal.getMonth() - 1, 1); render(); },
  'cal-next': () => { V.F.cal = new Date(V.F.cal.getFullYear(), V.F.cal.getMonth() + 1, 1); render(); },
  'cal-today': () => { const n = new Date(); V.F.cal = new Date(n.getFullYear(), n.getMonth(), 1); render(); },
  export: () => {
    const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `cadence-respaldo-${today()}.json` });
    a.click(); URL.revokeObjectURL(a.href); toast('Respaldo exportado');
  },
  import: () => document.getElementById('import-file').click(),
  reset: async () => { if (await confirmBox('Se borrarán todos los proyectos, tareas y personas de este navegador.', 'Borrar todo')) { resetAll(); location.hash = ''; } },
};

document.addEventListener('click', (e) => {
  if (bellOpen && !e.target.closest('.bell-wrap')) { bellOpen = false; render(); }
  const el = e.target.closest('[data-action]');
  if (!el || e.target.closest('.modal')) return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  if (el.tagName === 'A') e.preventDefault();
  fn(el.dataset, el);
});
document.addEventListener('keydown', (e) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!document.querySelector('.overlay')) openPalette(); return; }
  if (e.key === 'Escape') { closeModal(); if (bellOpen) { bellOpen = false; render(); } return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.tcard,tr[data-action]') && !typing) { e.preventDefault(); openTask(e.target.dataset.id); return; }
  if (e.key.toLowerCase() === 'n' && !typing && !e.ctrlKey && !e.metaKey && !document.querySelector('.overlay') && me()) { e.preventDefault(); openTask(null); }
});

document.addEventListener('input', (e) => {
  const k = e.target.dataset.filter;
  if (k) { V.F[k] = e.target.value; render(); }
});
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-route-project]')) location.hash = '#/board' + (e.target.value ? '/' + e.target.value : '');
  else if (e.target.dataset.filter) { V.F[e.target.dataset.filter] = e.target.value; render(); }
  else if (e.target.id === 'import-file') {
    const f = e.target.files[0]; if (!f) return;
    f.text().then((txt) => {
      try { const d = JSON.parse(txt); if (!Array.isArray(d.tasks) || !Array.isArray(d.members)) throw 0; replaceState(d); toast('Datos importados'); }
      catch { toast('El archivo no es un respaldo válido de Cadence', 'err'); }
      e.target.value = '';
    });
  }
});
document.addEventListener('submit', (e) => {
  const form = e.target.dataset.form; if (!form) return;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  if (form === 'signup') createWorkspace({ name: f.name.trim(), email: f.email.trim(), workspace: f.workspace.trim(), demo: !!f.demo });
  if (form === 'profile') { mutate((s) => { Object.assign(me(), { name: f.name.trim(), email: f.email.trim() }); s.workspace = f.workspace.trim(); }); toast('Perfil actualizado'); }
});

// ---------- Drag & drop del tablero ----------
let dragId = null;
document.addEventListener('dragstart', (e) => {
  const c = e.target.closest?.('.tcard'); if (!c) return;
  dragId = c.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId);
  requestAnimationFrame(() => c.classList.add('dragging'));
});
document.addEventListener('dragend', () => { dragId = null; document.querySelectorAll('.dragging,.over').forEach((x) => x.classList.remove('dragging', 'over')); });
document.addEventListener('dragover', (e) => {
  const body = e.target.closest?.('[data-drop]'); if (!body || !dragId) return;
  e.preventDefault();
  document.querySelectorAll('.over').forEach((x) => x !== body && x.classList.remove('over'));
  body.classList.add('over');
});
document.addEventListener('drop', (e) => {
  const body = e.target.closest?.('[data-drop]'); if (!body || !dragId) return;
  e.preventDefault();
  const status = body.dataset.drop;
  const others = [...body.querySelectorAll('.tcard:not(.dragging)')];
  const idx = others.findIndex((c) => e.clientY < c.getBoundingClientRect().top + c.offsetHeight / 2);
  const ids = others.map((c) => c.dataset.id);
  ids.splice(idx === -1 ? ids.length : idx, 0, dragId);
  mutate((s) => {
    const t = s.tasks.find((x) => x.id === dragId); if (!t) return;
    setStatus(t, status);
    ids.forEach((id, i) => { const x = s.tasks.find((y) => y.id === id); if (x) x.order = i; });
  });
  dragId = null;
});

// ---------- Init ----------
load();
applyTheme();
subscribe(() => { applyTheme(); render(); });
window.addEventListener('hashchange', () => { sidebarOpen = false; bellOpen = false; render(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
render();
