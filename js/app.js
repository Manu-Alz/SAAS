import * as S from './store.js';
import { getState, me, project, taskById, canWrite } from './store.js';
import { esc, icon, logo, avatar, toast, closeModal, confirmBox, openModal, today, diffDays, relDue } from './util.js';
import * as V from './views.js';
import { openTask, openProject, openMember, openInvite, openPalette, openDay, openDeleteWorkspace, openDeleteAccount, openShortcuts } from './modals.js';

const $app = document.getElementById('app');
let sidebarOpen = false, bellOpen = false, wsOpen = false;
let authMode = 'login', authInfo = '', lastKey = '', known = new Set(), pendingRender = false;

const NAV = [
  ['dashboard', 'Dashboard', 'home'], ['board', 'Tablero', 'board'], ['list', 'Lista', 'list'],
  ['calendar', 'Calendario', 'calendar'], ['projects', 'Proyectos', 'folder'], ['team', 'Equipo', 'team'], ['settings', 'Ajustes', 'settings'], ['teams', 'Mis equipos', 'folder'], ['profile', 'Perfil', 'team'],
];
const route = () => {
  const [, name = 'dashboard', arg = ''] = location.hash.split('/');
  return { name: NAV.some((n) => n[0] === name) ? name : 'dashboard', arg };
};

// ================= Pantallas de acceso =================
const heroHtml = () => `<div class="auth-hero"><div class="brand">${logo(36)}<span>Cadence</span></div>
  <h2>El ritmo de tu equipo,<br>en un solo lugar.</h2>
  <ul>${['Tableros kanban con arrastrar y soltar', 'Dashboards con métricas en vivo', 'Equipos en tiempo real', 'Calendario, proyectos y mucho más'].map((t, i) => `<li style="--i:${i}">${icon('check', 16)}${t}</li>`)  .join('')}</ul>
  <button class="watch-btn" type="button" data-action="watch-video"><span class="play"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>Ver el video <small>40 s</small></button></div>`;

function authScreen() {
  const invited = !!sessionStorage.getItem('cadence.join');
  const tabs = `<div class="tabs"><button class="${authMode === 'login' ? 'on' : ''}" data-action="auth-mode" data-mode="login">Iniciar sesión</button><button class="${authMode === 'signup' ? 'on' : ''}" data-action="auth-mode" data-mode="signup">Crear cuenta</button></div>`;
  let form;
  if (authMode === 'forgot') {
    form = `<form data-form="forgot" class="auth-form"><h1>Recuperar contraseña</h1><p class="muted">Te enviaremos un enlace para elegir una nueva.</p>
      <label>Email<input name="email" type="email" required autocomplete="email" placeholder="vos@empresa.com"></label>
      <p class="form-msg" data-msg></p><button class="btn primary lg" type="submit">Enviar enlace</button>
      <button type="button" class="btn ghost" data-action="auth-mode" data-mode="login">← Volver</button></form>`;
  } else {
    const su = authMode === 'signup';
    form = `${tabs}<form data-form="${authMode}" class="auth-form"><h1>${su ? 'Creá tu cuenta' : 'Bienvenido de vuelta'}</h1>
      <p class="muted">${invited ? 'Te invitaron a un equipo. ' : ''}${su ? 'Gratis y en menos de un minuto.' : 'Ingresá para continuar.'}</p>
      ${su ? '<label>Tu nombre<input name="name" required autocomplete="name" placeholder="Ana García" maxlength="60"></label>' : ''}
      <label>Email<input name="email" type="email" required autocomplete="email" placeholder="vos@empresa.com"></label>
      <label>Contraseña<input name="password" type="password" required minlength="6" autocomplete="${su ? 'new-password' : 'current-password'}" placeholder="Mínimo 6 caracteres"></label>
      <p class="form-msg ${authInfo ? 'ok' : ''}" data-msg>${esc(authInfo)}</p>
      <button class="btn primary lg" type="submit">${su ? 'Crear cuenta' : 'Entrar'}</button>
      ${su ? '' : '<button type="button" class="btn ghost" data-action="auth-mode" data-mode="forgot">¿Olvidaste tu contraseña?</button>'}</form>`;
  }
  return `<div class="auth">${heroHtml()}<div class="auth-card">${form}</div></div>`;
}

const recoveryScreen = () => `<div class="auth">${heroHtml()}<form class="auth-card auth-form" data-form="recovery"><h1>Nueva contraseña</h1><p class="muted">Elegí una contraseña nueva para tu cuenta.</p>
  <label>Contraseña<input name="password" type="password" required minlength="6" autocomplete="new-password"></label><p class="form-msg" data-msg></p><button class="btn primary lg" type="submit">Guardar y entrar</button></form></div>`;

function nowsScreen() {
  const u = getState().user;
  return `<div class="auth">${heroHtml()}<div class="auth-card"><div class="auth-form"><h1>¡Hola${u?.user_metadata?.name ? ', ' + esc(u.user_metadata.name.split(' ')[0]) : ''}!</h1><p class="muted">Para empezar, creá el espacio de tu equipo o unite a uno existente.</p>
    <form data-form="newws" class="stack-form"><label>Nombre de tu equipo<input name="name" required maxlength="80" placeholder="Acme Studio"></label><p class="form-msg" data-msg></p><button class="btn primary lg" type="submit">Crear equipo</button></form>
    <div class="or"><span>o</span></div>
    <form data-form="joinws" class="stack-form"><label>Tengo un código de invitación<input name="code" required placeholder="a1b2c3d4e5"></label><p class="form-msg" data-msg></p><button class="btn lg" type="submit">Unirme</button></form>
    <button class="btn ghost" data-action="logout">Cerrar sesión</button></div></div></div>`;
}

const errorScreen = () => `<div class="splash">${logo(52)}<h2>No pudimos conectar</h2><p class="muted">Revisá tu conexión e intentá de nuevo.</p><button class="btn primary" data-action="retry">Reintentar</button></div>`;
const splash = () => `<div class="splash">${logo(52)}<div class="splash-bar"><i></i></div></div>`;

// ================= Shell =================
function notifications() {
  const u = me();
  return getState().tasks.filter((t) => t.status !== 'done' && t.due && diffDays(t.due) <= 1 && t.assignee === u.id).sort((a, b) => (a.due < b.due ? -1 : 1));
}

function shell(main) {
  const s = getState(), u = me(), r = route();
  const open = s.tasks.filter((t) => t.status !== 'done').length;
  const notes = notifications();
  const dark = document.documentElement.dataset.theme === 'dark';
  const wsMenu = wsOpen ? `<div class="pop ws-pop"><div class="pop-h">Tus equipos</div>${s.workspaces.map((w) => `<button data-action="switch-ws" data-id="${w.id}" class="${w.id === s.wsId ? 'cur' : ''}"><span class="ws-dot">${esc(w.name[0].toUpperCase())}</span><span class="grow ellipsis">${esc(w.name)}</span>${w.id === s.wsId ? icon('check', 14) : ''}</button>`).join('')}
    <div class="pop-sep"></div><button data-action="ws-manage">${icon('settings', 16)} Administrar equipos</button><button data-action="new-ws">${icon('plus', 16)} Crear otro equipo</button><button data-action="join-ws">${icon('team', 16)} Unirme con código</button></div>` : '';
  return `<div class="shell ${sidebarOpen ? 'nav-open' : ''}">
    <aside class="sidebar">
      <div class="ws-switch"><button class="ws-btn" data-action="ws-menu">${logo(30)}<div class="grow"><span>${esc(s.workspace)}</span><small>${esc(S.roleName(s.myRole))}</small></div>${icon('chevR', 14)}</button>${wsMenu}</div>
      <nav>${NAV.slice(0, 6).map(([id, l, ic]) => `<a href="#/${id}" class="${r.name === id ? 'on' : ''}">${icon(ic)}<span>${l}</span>${id === 'list' && open ? `<em>${open}</em>` : ''}</a>`).join('')}</nav>
      <div class="side-sec"><span>Proyectos</span>${canWrite() ? `<button class="icon-btn" data-action="new-project" aria-label="Nuevo proyecto">${icon('plus', 14)}</button>` : ''}</div>
      <nav class="proj-nav">${s.projects.map((p) => `<a href="#/board/${p.id}" class="${r.name === 'board' && r.arg === p.id ? 'on' : ''}"><i class="dot" style="background:${p.color}"></i><span>${esc(p.name)}</span></a>`).join('') || '<span class="muted sm side-empty">Sin proyectos todavía</span>'}</nav>
      <div class="side-foot"><a href="#/teams" class="${r.name === 'teams' ? 'on' : ''}">${icon('folder')}<span>Mis equipos</span></a><a href="#/settings" class="${r.name === 'settings' ? 'on' : ''}">${icon('settings')}<span>Ajustes</span></a>
        <div class="me"><a href="#/profile" class="me-link ${r.name === 'profile' ? 'on' : ''}" title="Mi perfil">${avatar(u, 34)}<div class="grow"><b>${esc(u.name)}</b><small>${esc(u.email)}</small></div></a><button class="icon-btn" data-action="logout" aria-label="Cerrar sesión" title="Cerrar sesión">${icon('logout', 16)}</button></div></div>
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
        <button class="btn sm invite-btn" data-action="invite" title="Invitar personas al equipo">${icon('team', 16)}<span>Invitar</span></button>
        ${canWrite() ? `<button class="btn primary sm hide-sm" data-action="new-task">${icon('plus', 16)} Nueva</button>` : ''}
      </header>
      <main id="view" class="view">${main}</main>
    </div></div>`;
}

function render() {
  if (drag?.active) { pendingRender = true; return; }
  pendingRender = false;
  const st = getState();
  // preservar foco y texto de campos "vivos" (filtros, añadir rápido) ante re-render por realtime
  const a = document.activeElement, id = a?.id, pos = a?.selectionStart;
  const keyOf = (el) => (el.dataset.quick ? 'q:' + el.dataset.quick : 's:' + el.dataset.subadd);
  const quick = [...document.querySelectorAll('[data-quick],[data-subadd]')].map((i) => [keyOf(i), i.value, i === a]);
  const y = document.getElementById('view')?.scrollTop;
  const boardScroll = document.querySelector('.board')?.scrollLeft;

  if (st.phase === 'boot' || st.phase === 'loading') { $app.innerHTML = splash(); lastKey = ''; return; }
  if (st.phase === 'anon') { $app.innerHTML = authScreen(); lastKey = ''; return; }
  if (st.phase === 'recovery') { $app.innerHTML = recoveryScreen(); return; }
  if (st.phase === 'nows') { $app.innerHTML = nowsScreen(); return; }
  if (st.phase === 'error') { $app.innerHTML = errorScreen(); return; }

  const r = route();
  const key = `${st.wsId}|${r.name}|${r.arg}`;
  const entering = key !== lastKey; lastKey = key;
  const main = r.name === 'board' ? V.board(project(r.arg) ? r.arg : '') : V[r.name]();
  $app.innerHTML = shell(main);
  document.title = `${NAV.find((n) => n[0] === r.name)[1]} · ${st.workspace} · Cadence`;
  const v = document.getElementById('view');
  if (entering) { v.classList.add('enter'); countUp(v); }
  else { if (y) v.scrollTop = y; if (boardScroll) document.querySelector('.board').scrollLeft = boardScroll; }
  quick.forEach(([k, val, focused]) => {
    const el = k[0] === 'q' ? document.querySelector(`[data-quick="${k.slice(2)}"]`) : document.querySelector(`[data-subadd="${k.slice(2)}"]`);
    if (el) { el.value = val; if (focused) { el.focus(); el.setSelectionRange(val.length, val.length); } }
  });
  // tareas nuevas (propias o de compañeros) entran con animación
  const ids = [...document.querySelectorAll('.tcard[data-id], tr[data-id]')].map((x) => x.dataset.id);
  if (!entering && known.size) document.querySelectorAll('.tcard[data-id], tr[data-id]').forEach((x) => { if (!known.has(x.dataset.id)) x.classList.add('fresh'); });
  known = new Set(ids);
  if (V.F.calAnim) { document.querySelector('.cal-grid')?.classList.add(V.F.calAnim > 0 ? 'slide-next' : 'slide-prev'); V.F.calAnim = 0; }
  if (id) { const el = document.getElementById(id); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* */ } } }
}

function countUp(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.querySelectorAll('[data-count]').forEach((el) => {
    const to = +el.dataset.count; if (!to) return;
    const t0 = performance.now();
    const step = (t) => { const p = Math.min(1, (t - t0) / 800); el.textContent = Math.round(to * (1 - (1 - p) ** 3)); if (p < 1) requestAnimationFrame(step); };
    el.textContent = '0'; requestAnimationFrame(step);
  });
}

function applyTheme() {
  const t = getState().theme;
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

// ================= Acciones =================
const needProject = () => {
  if (getState().projects.length) return true;
  toast('Primero creá un proyecto', 'err'); openProject(null); return false;
};

const authError = (e) => {
  const m = e?.message || '';
  if (/invalid login/i.test(m)) return 'Email o contraseña incorrectos.';
  if (/already registered|already been registered/i.test(m)) return 'Ya existe una cuenta con ese email. Probá iniciar sesión.';
  if (/not confirmed/i.test(m)) return 'Primero confirmá tu email (revisá tu bandeja de entrada).';
  if (/rate limit|too many/i.test(m)) return 'Demasiados intentos. Esperá un momento y probá de nuevo.';
  if (/password/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.';
  return m || 'Ocurrió un error. Probá de nuevo.';
};

const actions = {
  'watch-video'() {
    const w = openModal(`<div class="video-modal"><button class="video-x" type="button"  aria-label="Cerrar">×</button><iframe src="promo.html?embed=1" title="Video de Cadence" allow="fullscreen" allowfullscreen></iframe></div>`, { wide: true });
    w.classList.add('video');
    w.querySelector('.video-x').onclick = () => closeModal(w);
  },
  'open-task': (d) => { bellOpen = false; openTask(d.id); },
  'new-task': (d) => { if (needProject()) openTask(null, { status: d.status || undefined, projectId: d.project || (route().name === 'board' ? route().arg : '') || undefined }); },
  'new-task-day': (d) => { if (needProject()) openTask(null, { due: d.date }); },
  'toggle-done': (d, el) => {
    const t = taskById(d.id); if (!t) return;
    el.classList.add('pop'); el.classList.toggle('on', t.status !== 'done');
    if (t.status !== 'done') burst(el);
    setTimeout(() => S.updateTask(t.id, { status: t.status === 'done' ? 'todo' : 'done' }), 260);
  },
  'new-project': () => openProject(null),
  stop: () => {},
  'go-board': () => { location.hash = '#/board'; },
  'toggle-subs': (d) => { const id = d.id; if (V.expanded.has(id)) V.expanded.delete(id); else V.expanded.add(id); render(); if (V.expanded.has(id)) document.querySelector(`[data-subadd="${id}"]`)?.focus(); },
  'sub-check': (d, el) => { S.toggleSubtask(d.id, +d.i, el.checked); },
  'day-more': (d) => openDay(d.date),
  'cal-toggle': (d) => { V.F.show[d.k] = !V.F.show[d.k]; render(); },
  'edit-project': (d) => openProject(d.id),
  invite: () => openInvite(),
  'edit-member': (d) => openMember(d.id),
  palette: () => openPalette(),
  'nav-toggle': () => { sidebarOpen = !sidebarOpen; render(); },
  'nav-close': () => { sidebarOpen = false; render(); },
  bell: () => { bellOpen = !bellOpen; wsOpen = false; render(); },
  'ws-menu': () => { wsOpen = !wsOpen; bellOpen = false; render(); },
  'switch-ws': (d) => { wsOpen = false; if (d.id !== getState().wsId) S.selectWorkspace(d.id); else render(); },
  'new-ws': () => { wsOpen = false; render(); simpleForm('Crear otro equipo', 'Nombre del equipo', 'name', 'Crear', async (v) => { await S.createWorkspace(v); toast('Equipo creado'); }); },
  'join-ws': () => { wsOpen = false; render(); simpleForm('Unirme con código', 'Código de invitación', 'code', 'Unirme', async (v) => { await S.joinWorkspace(v); toast('¡Te uniste al equipo!'); }); },
  'toggle-theme': (d, el) => themeTransition(el, () => S.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')),
  'set-theme': (d, el) => themeTransition(el, () => S.setTheme(d.theme)),
  'auth-mode': (d) => { authMode = d.mode; authInfo = ''; render(); },
  logout: async () => { await S.signOut(); },
  'clear-filters': () => { Object.assign(V.F, { q: '', assignee: '', prio: '' }); render(); },
  sort: (d) => { V.F.dir = V.F.sort === d.key ? -V.F.dir : 1; V.F.sort = d.key; render(); },
  'cal-prev': () => { V.F.calAnim = -1; V.F.cal = new Date(V.F.cal.getFullYear(), V.F.cal.getMonth() - 1, 1); render(); },
  'cal-next': () => { V.F.calAnim = 1; V.F.cal = new Date(V.F.cal.getFullYear(), V.F.cal.getMonth() + 1, 1); render(); },
  'cal-today': () => { const n = new Date(); V.F.calAnim = n < V.F.cal ? -1 : 1; V.F.cal = new Date(n.getFullYear(), n.getMonth(), 1); render(); },
  export: () => {
    const s = getState();
    const data = { exportedAt: new Date().toISOString(), workspace: s.workspace, projects: s.projects, tasks: s.tasks, members: s.members.map(({ name, email, role }) => ({ name, email, role })) };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `cadence-${today()}.json` });
    a.click(); URL.revokeObjectURL(a.href); toast('Respaldo descargado');
  },
  'ws-manage': () => { wsOpen = false; location.hash = '#/teams'; render(); },
  'ws-open': (d) => { if (d.id === getState().wsId) location.hash = '#/dashboard'; else { S.selectWorkspace(d.id); location.hash = '#/dashboard'; } },
  'ws-invite': (d) => openInvite(d.id),
  'ws-rename': (d) => { const w = getState().workspaces.find((x) => x.id === d.id); simpleForm('Renombrar equipo', 'Nombre del equipo', 'name', 'Guardar', async (v) => { await S.renameWorkspace(v, d.id); toast('Equipo renombrado'); }, w?.name); },
  'ws-leave': async (d) => {
    const w = getState().workspaces.find((x) => x.id === d.id);
    if (!(await confirmBox(`Vas a salir de «${w?.name}» y dejarás de ver sus proyectos y tareas. Para volver necesitarás un nuevo enlace de invitación.`, 'Salir del equipo'))) return;
    try { await S.leaveWorkspace(d.id); toast('Saliste del equipo'); } catch (e) { toast(e.message, 'err'); }
  },
  'ws-delete': (d) => openDeleteWorkspace(d.id),
  'avatar-pick': () => document.getElementById('avatar-file')?.click(),
  'avatar-remove': async () => { try { await S.removeAvatar(); toast('Foto eliminada'); } catch (e) { toast(e.message, 'err'); } },
  'delete-account': () => openDeleteAccount(),
  shortcuts: () => openShortcuts(),
  retry: () => S.retry(),
  'my-tasks': () => { V.F.assignee = V.F.assignee === me().id ? '' : me().id; render(); },
};

// Cambio de tema con revelado circular (View Transitions); si no hay soporte, cambia directo.
function themeTransition(el, change) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduced) { change(); return; }
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const t = document.startViewTransition(() => change());
  t.ready.then(() => document.documentElement.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
    { duration: 650, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
}

// Pequeña explosión de partículas al completar una tarea.
function burst(el) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const colors = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4'];
  for (let i = 0; i < 12; i++) {
    const p = document.createElement('i'), a = (i / 12) * Math.PI * 2 + Math.random() * 0.5, d = 28 + Math.random() * 26;
    p.className = 'spark';
    p.style.cssText = `left:${cx}px;top:${cy}px;background:${colors[i % colors.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px`;
    document.body.appendChild(p); setTimeout(() => p.remove(), 700);
  }
}

function simpleForm(title, label, name, cta, onSubmit, value = '') {
  const w = openModal(`<form class="modal-pad"><h3>${title}</h3><label>${label}<input name="${name}" required autocomplete="off" value="${esc(value)}"></label><p class="form-msg" data-msg></p>
    <div class="modal-actions"><span></span><div><button type="button" class="btn" data-x="close">Cancelar</button> <button class="btn primary" type="submit">${cta}</button></div></div></form>`);
  w.querySelector('[data-x=close]').onclick = () => closeModal(w);
  w.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
    try { await onSubmit(new FormData(e.target).get(name).trim()); closeModal(w); }
    catch (err) { e.target.querySelector('[data-msg]').textContent = err.message; btn.disabled = false; }
  });
  setTimeout(() => w.querySelector('input').focus(), 30);
}

document.addEventListener('click', (e) => {
  if ((bellOpen || wsOpen) && !e.target.closest('.bell-wrap, .ws-switch')) { bellOpen = wsOpen = false; render(); }
  const el = e.target.closest('[data-action]');
  if (!el || e.target.closest('.modal')) return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  if (el.tagName === 'A') e.preventDefault();
  fn(el.dataset, el);
});

document.addEventListener('keydown', async (e) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
  const ready = getState().phase === 'ready';
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && ready) { e.preventDefault(); if (!document.querySelector('.overlay:not(.out)')) openPalette(); return; }
  if (e.key === 'Escape') {
    if (drag?.active) { endDrag(true); return; }
    closeModal(); if (bellOpen || wsOpen) { bellOpen = wsOpen = false; render(); } return;
  }
  if (e.target.matches?.('[data-subadd]') && e.key === 'Enter') {
    e.preventDefault(); const v = e.target.value.trim(); if (!v) return;
    e.target.value = ''; S.addSubtask(e.target.dataset.subadd, v); return;
  }
  if (e.target.matches?.('[data-quick]') && e.key === 'Enter') {
    e.preventDefault();
    const title = e.target.value.trim(); if (!title) return;
    const status = e.target.dataset.quick, r = route(), s = getState();
    const pid = project(r.arg)?.id || (s.projects.length === 1 ? s.projects[0].id : null);
    if (!pid) { openTask(null, { status, title }); e.target.value = ''; return; }
    e.target.value = '';
    S.createTask({ title, status, projectId: pid, assignee: me().id });
    return;
  }
  if (e.key === '?' && !typing && ready && !document.querySelector('.overlay:not(.out)')) { e.preventDefault(); openShortcuts(); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.tcard,tr[data-action]') && !typing) { e.preventDefault(); openTask(e.target.dataset.id); return; }
  if (e.key.toLowerCase() === 'n' && !typing && !e.ctrlKey && !e.metaKey && !document.querySelector('.overlay:not(.out)') && ready && canWrite()) { e.preventDefault(); actions['new-task']({}); }
});

document.addEventListener('input', (e) => { const k = e.target.dataset.filter; if (k) { V.F[k] = e.target.value; render(); } });
document.addEventListener('change', async (e) => {
  if (e.target.id === 'avatar-file') {
    const file = e.target.files[0]; if (!file) return;
    toast('Subiendo foto…');
    try { await S.uploadAvatar(file); toast('Foto actualizada'); } catch (err) { toast(err.message, 'err'); }
    e.target.value = ''; return;
  }
  if (e.target.matches?.('[data-route-project]')) location.hash = '#/board' + (e.target.value ? '/' + e.target.value : '');
  else if (e.target.dataset.filter) { V.F[e.target.dataset.filter] = e.target.value; render(); }
});

document.addEventListener('submit', async (e) => {
  const kind = e.target.dataset.form; if (!kind) return;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  const btn = e.target.querySelector('[type=submit]'), msg = e.target.querySelector('[data-msg]');
  const label = btn?.textContent; if (btn) { btn.disabled = true; btn.classList.add('loading'); }
  const say = (t, ok) => { if (msg) { msg.textContent = t; msg.classList.toggle('ok', !!ok); } };
  try {
    if (kind === 'login') await S.signIn(f.email.trim(), f.password);
    else if (kind === 'signup') {
      const { needsConfirm } = await S.signUp(f.name.trim(), f.email.trim(), f.password);
      if (needsConfirm) { authMode = 'login'; authInfo = 'Cuenta creada. Revisá tu email para confirmarla y luego iniciá sesión.'; render(); return; }
    } else if (kind === 'forgot') { await S.sendReset(f.email.trim()); say('Listo. Revisá tu email para continuar.', true); }
    else if (kind === 'recovery') { await S.setNewPassword(f.password); toast('Contraseña actualizada'); }
    else if (kind === 'newws') await S.createWorkspace(f.name.trim());
    else if (kind === 'joinws') await S.joinWorkspace(f.code.trim());
    else if (kind === 'profile') { await S.updateProfile({ name: f.name.trim(), color: f.color }); toast('Perfil actualizado'); }
    else if (kind === 'password') {
      if (f.next !== f.again) throw new Error('Las contraseñas nuevas no coinciden.');
      await S.changePassword(f.current, f.next); e.target.reset(); toast('Contraseña actualizada');
    }
  } catch (err) { say(authError(err)); }
  if (btn && btn.isConnected) { btn.disabled = false; btn.classList.remove('loading'); btn.textContent = label; }
});

// ---------- Arrastre del tablero (pointer events: mouse + touch) ----------
let drag = null, suppressClick = false;
const NO_DRAG = 'button,input,label,select,textarea,a,.subs-mini';

document.addEventListener('pointerdown', (e) => {
  if (e.button > 0 || !canWrite() || drag) return;
  const card = e.target.closest('.tcard'); if (!card || e.target.closest(NO_DRAG)) return;
  drag = { card, id: card.dataset.id, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, active: false, touch: e.pointerType === 'touch', from: card.closest('[data-drop]')?.dataset.drop };
  if (drag.touch) drag.timer = setTimeout(() => { if (drag && !drag.active) beginDrag(); }, 300);
});
document.addEventListener('pointermove', (e) => {
  if (!drag) return;
  drag.x = e.clientX; drag.y = e.clientY;
  if (!drag.active) {
    const dist = Math.hypot(drag.x - drag.sx, drag.y - drag.sy);
    if (drag.touch) { if (dist > 10) { clearTimeout(drag.timer); drag = null; } }
    else if (dist > 5) beginDrag();
  } else moveGhost();
});
document.addEventListener('pointerup', () => { if (drag) endDrag(false); });
document.addEventListener('pointercancel', () => { if (drag?.active) endDrag(true); else if (drag) { clearTimeout(drag.timer); drag = null; } });
document.addEventListener('touchmove', (e) => { if (drag?.active) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => { if (drag?.active) e.preventDefault(); });
document.addEventListener('click', (e) => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); } }, true);

function beginDrag() {
  const d = drag; d.active = true; clearTimeout(d.timer);
  const r = d.card.getBoundingClientRect();
  d.ox = d.sx - r.left; d.oy = d.sy - r.top;
  d.ghost = d.card.cloneNode(true); d.ghost.classList.add('ghost'); d.ghost.removeAttribute('data-action');
  d.ghost.style.cssText = `width:${r.width}px;left:0;top:0;transform:translate(${r.left}px,${r.top}px)`;
  document.body.appendChild(d.ghost);
  d.ph = document.createElement('div'); d.ph.className = 'drop-ph'; d.ph.style.height = r.height + 'px';
  d.card.after(d.ph); d.card.classList.add('dragging');
  document.body.classList.add('is-dragging');
  if (navigator.vibrate && d.touch) navigator.vibrate(10);
  getSelection()?.removeAllRanges();
  d.raf = requestAnimationFrame(function loop() { if (!drag?.active) return; autoScroll(); moveGhost(); drag.raf = requestAnimationFrame(loop); });
}

function autoScroll() {
  const d = drag, board = document.querySelector('.board');
  if (board) { const br = board.getBoundingClientRect(); if (d.x < br.left + 70) board.scrollLeft -= 14; else if (d.x > br.right - 70) board.scrollLeft += 14; }
  if (d.y < 90) scrollBy(0, -14); else if (d.y > innerHeight - 90) scrollBy(0, 14);
}

function moveGhost() {
  const d = drag; if (!d?.ghost) return;
  d.ghost.style.transform = `translate(${d.x - d.ox}px,${d.y - d.oy}px) rotate(2.5deg)`;
  const el = document.elementFromPoint(d.x, d.y);
  const body = el?.closest('[data-drop]') || el?.closest('.col')?.querySelector('[data-drop]');
  document.querySelectorAll('.over').forEach((x) => x !== body && x.classList.remove('over'));
  if (!body) return;
  body.classList.add('over');
  const cards = [...body.querySelectorAll('.tcard:not(.dragging)')];
  const ref = cards.find((c) => d.y < c.getBoundingClientRect().top + c.offsetHeight / 2) || null;
  if (d.ph.parentElement !== body || d.ph.nextElementSibling !== ref) body.insertBefore(d.ph, ref);
}

function endDrag(cancel) {
  const d = drag; clearTimeout(d.timer);
  if (!d.active) { drag = null; return; }
  cancelAnimationFrame(d.raf);
  const body = d.ph.parentElement;
  const ids = body ? [...body.children].filter((c) => c === d.ph || (c.matches('.tcard') && !c.classList.contains('dragging'))).map((c) => (c === d.ph ? d.id : c.dataset.id)) : [];
  const status = body?.dataset.drop;
  const target = d.ph.getBoundingClientRect();
  suppressClick = true; setTimeout(() => { suppressClick = false; }, 60);
  const finish = () => {
    d.ghost.remove(); d.ph.remove(); d.card.classList.remove('dragging');
    document.querySelectorAll('.over').forEach((x) => x.classList.remove('over'));
    document.body.classList.remove('is-dragging');
    drag = null;
    if (!cancel && status) {
      if (status === 'done' && d.from !== 'done') burst({ getBoundingClientRect: () => target });
      S.moveTask(d.id, status, ids);
    }
    if (pendingRender) render();
  };
  // el fantasma "aterriza" en su lugar antes de confirmar
  const to = cancel ? d.card.getBoundingClientRect() : target;
  d.ghost.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1), opacity .22s';
  d.ghost.style.transform = `translate(${to.left}px,${to.top}px)`;
  setTimeout(finish, 220);
}

// ---------- Enlaces de invitación (#/join/CODE) ----------
async function handleJoin() {
  const m = location.hash.match(/^#\/join\/([\w-]+)/); if (!m) return;
  const code = m[1].toLowerCase(), st = getState();
  if (st.phase === 'ready' || st.phase === 'nows') {
    history.replaceState(null, '', location.pathname + '#/dashboard');
    try { await S.joinWorkspace(code); toast('¡Te uniste al equipo!'); } catch (err) { toast(err.message, 'err'); }
  } else {
    sessionStorage.setItem('cadence.join', code);
    history.replaceState(null, '', location.pathname);
    if (st.phase === 'anon') { authMode = 'signup'; render(); }
  }
}

window.addEventListener('offline', () => toast('Sin conexión: los cambios podrían no guardarse', 'err'));
window.addEventListener('online', () => toast('Conexión restablecida'));

// ---------- Init ----------
applyTheme();
S.subscribe(() => { applyTheme(); render(); if (location.hash.startsWith('#/join/')) handleJoin(); });
window.addEventListener('hashchange', () => { sidebarOpen = bellOpen = wsOpen = false; if (location.hash.startsWith('#/join/')) handleJoin(); else render(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
render();
if (location.hash.startsWith('#/join/')) { const c = location.hash.split('/')[2]; if (c) sessionStorage.setItem('cadence.join', c.toLowerCase()); history.replaceState(null, '', location.pathname); }
S.init();
