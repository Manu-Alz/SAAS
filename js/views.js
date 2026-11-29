// Vistas: cada una devuelve HTML. La interacción se maneja en app.js (delegación de eventos).
import { getState, isInvited, me, member, project, STATUSES, PRIORITIES, COLORS, ROLES, roleName, isAdmin, canWrite } from './store.js';
import { esc, icon, avatar, labelChip, today, iso, addDays, diffDays, relDue, timeAgo, logo } from './util.js';

export const expanded = new Set();
export const F = { q: '', assignee: '', prio: '', sort: 'due', dir: 1, calAnim: 0, show: { created: false, done: false }, cal: new Date(new Date().getFullYear(), new Date().getMonth(), 1) };

const prioName = (id) => PRIORITIES.find((p) => p.id === id)?.name || id;
const isOverdue = (t) => t.due && t.status !== 'done' && t.due < today();
const check = (t) => `<button class="check ${t.status === 'done' ? 'on' : ''}" data-action="toggle-done" data-id="${t.id}" aria-label="${t.status === 'done' ? 'Marcar como pendiente' : 'Marcar como hecha'}" title="${t.status === 'done' ? 'Reabrir' : 'Completar'}">${icon('check', 13)}</button>`;

export function filtered(projectId = '') {
  const q = F.q.trim().toLowerCase();
  return getState().tasks.filter((t) =>
    (!projectId || t.projectId === projectId) &&
    (!F.assignee || (F.assignee === 'none' ? !t.assignee : t.assignee === F.assignee)) &&
    (!F.prio || t.priority === F.prio) &&
    (!q || t.title.toLowerCase().includes(q) || t.labels.some((l) => l.toLowerCase().includes(q))));
}

function filterBar(projectId, withProject) {
  const s = getState();
  const active = F.q || F.assignee || F.prio;
  return `<div class="toolbar">
    <label class="input-ic">${icon('search', 16)}<input id="f-q" data-filter="q" type="search" placeholder="Filtrar tareas…" value="${esc(F.q)}"></label>
    ${withProject ? `<select data-route-project aria-label="Proyecto"><option value="">Todos los proyectos</option>${s.projects.map((p) => `<option value="${p.id}" ${p.id === projectId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>` : ''}
    <button class="lg-toggle ${F.assignee === me().id ? 'on' : ''}" data-action="my-tasks" aria-pressed="${F.assignee === me().id}">Mis tareas</button>
    <select data-filter="assignee" aria-label="Responsable"><option value="">Todo el equipo</option><option value="none" ${F.assignee === 'none' ? 'selected' : ''}>Sin asignar</option>${s.members.map((m) => `<option value="${m.id}" ${F.assignee === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
    <select data-filter="prio" aria-label="Prioridad"><option value="">Cualquier prioridad</option>${PRIORITIES.map((p) => `<option value="${p.id}" ${F.prio === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}</select>
    ${active ? `<button class="btn ghost sm" data-action="clear-filters">${icon('x', 14)} Limpiar</button>` : ''}
  </div>`;
}

function pageHead(title, sub, actions = '') {
  return `<header class="page-head"><div><h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div><div class="head-actions">${actions}</div></header>`;
}
const newTaskBtn = (extra = '') => canWrite() ? `<button class="btn primary" data-action="new-task" ${extra}>${icon('plus', 16)} Nueva tarea</button>` : '';

const dueChip = (t) => t.due ? `<span class="chip ${isOverdue(t) ? 'bad' : diffDays(t.due) <= 1 && t.status !== 'done' ? 'warn' : ''}" title="Vence ${esc(t.due)}">${icon('clock', 12)}${relDue(t.due)}</span>` : '';

const emptyState = (ic, title, text, cta = '') => `<div class="empty-state"><div class="empty-ic">${icon(ic, 28)}</div><h3>${title}</h3><p class="muted">${text}</p>${cta}</div>`;

// ================= DASHBOARD =================
export function dashboard() {
  const s = getState(), u = me();
  const open = s.tasks.filter((t) => t.status !== 'done');
  const overdue = open.filter(isOverdue);
  const since = iso(addDays(-6));
  const done7 = s.tasks.filter((t) => t.completedAt && iso(new Date(t.completedAt)) >= since);
  const doneAll = s.tasks.length - open.length;
  const pct = s.tasks.length ? Math.round((doneAll / s.tasks.length) * 100) : 0;
  const mine = open.filter((t) => t.assignee === u.id).sort((a, b) => ((a.due || '9') < (b.due || '9') ? -1 : 1));

  const hour = new Date().getHours();
  const greet = hour < 6 ? 'Buenas noches' : hour < 13 ? 'Buen día' : hour < 20 ? 'Buenas tardes' : 'Buenas noches';

  const kpi = (ic, label, val, tone = '', hint = '', suffix = '') => `<div class="card kpi ${tone}"><div class="kpi-ic">${icon(ic, 20)}</div><div><div class="kpi-val"><span data-count="${val}">${val}</span>${suffix}</div><div class="kpi-label">${label}</div>${hint ? `<div class="kpi-hint">${hint}</div>` : ''}</div></div>`;

  // primeros pasos (desaparece cuando se completa)
  const steps = [
    [s.tasks.length > 0, 'Creá tu primera tarea', 'Empezá anotando algo pendiente.', 'new-task', 'Crear tarea'],
    [s.members.length > 1 || isInvited(), 'Invitá a tu equipo', 'Copiá el enlace de invitación y compartilo.', 'invite', 'Invitar'],
    [doneAll > 0, 'Completá una tarea', 'Tocá el círculo de una tarea para marcarla como hecha.', s.tasks.length ? 'go-board' : 'new-task', s.tasks.length ? 'Ir al tablero' : 'Crear tarea'],
  ];
  const doneSteps = steps.filter((x) => x[0]).length;
  const onboarding = doneSteps < steps.length && canWrite() ? `<section class="card onboard"><div class="card-h"><div><h3>Primeros pasos</h3><span class="muted sm">${doneSteps} de ${steps.length} completados</span></div><div class="meter slim ob-meter"><div style="width:${(doneSteps / steps.length) * 100}%"></div></div></div>
    <ul class="steps">${steps.map(([ok, t, d, a, b], i) => `<li class="${ok ? 'ok' : ''}"><span class="step-n">${ok ? icon('check', 14) : i + 1}</span><div class="grow"><b>${t}</b><div class="muted sm">${d}</div></div>${ok ? '' : `<button class="btn sm" data-action="${a}">${b}</button>`}</li>`).join('')}</ul></section>` : '';

  const days = Array.from({ length: 7 }, (_, i) => addDays(i - 6));
  const counts = days.map((d) => done7.filter((t) => iso(new Date(t.completedAt)) === iso(d)).length);
  const max = Math.max(1, ...counts);
  const bars = days.map((d, i) => `<div class="bar-col"><span class="bar-n">${counts[i] || ''}</span><div class="bar" style="--h:${(counts[i] / max) * 100}%;--i:${i}" title="${counts[i]} completadas"></div><span class="bar-l">${d.toLocaleDateString('es', { weekday: 'short' }).replace('.', '')}</span></div>`).join('');

  const C = 2 * Math.PI * 40; let off = 0;
  const total = s.tasks.length || 1;
  const segs = STATUSES.map((st) => {
    const n = s.tasks.filter((t) => t.status === st.id).length, len = (n / total) * C;
    const el = n ? `<circle class="seg-c" cx="50" cy="50" r="40" fill="none" stroke="${st.color}" stroke-width="13" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 50 50)"/>` : '';
    off += len; return el;
  }).join('');
  const legend = STATUSES.map((st) => `<li><i style="background:${st.color}"></i>${st.name}<b>${s.tasks.filter((t) => t.status === st.id).length}</b></li>`).join('');

  const load = s.members.map((m) => { const o = open.filter((t) => t.assignee === m.id); return { m, n: o.length }; }).sort((a, b) => b.n - a.n);
  const lmax = Math.max(1, ...load.map((l) => l.n));
  const loadHtml = load.map((l) => `<div class="load-row">${avatar(l.m, 26)}<span class="load-name">${esc(l.m.name.split(' ')[0])}</span><div class="meter"><div style="width:${(l.n / lmax) * 100}%"></div></div><b>${l.n}</b></div>`).join('');

  const projHtml = s.projects.map((p) => {
    const ts = s.tasks.filter((t) => t.projectId === p.id), d = ts.filter((t) => t.status === 'done').length;
    const pc = ts.length ? Math.round((d / ts.length) * 100) : 0;
    return `<a class="proj-row" href="#/board/${p.id}"><span class="dot" style="background:${p.color}"></span><span class="grow">${esc(p.name)}</span><span class="muted sm">${d}/${ts.length}</span><div class="meter slim"><div style="width:${pc}%;background:${p.color}"></div></div><b>${pc}%</b></a>`;
  }).join('') || '<p class="muted">Sin proyectos.</p>';

  const act = s.activity.slice(0, 8).map((a) => {
    const m = member(a.by);
    return `<li>${avatar(m, 26)}<div><span><b>${esc(m?.name.split(' ')[0] || 'Alguien')}</b> ${esc(a.text)}</span><small class="muted">${timeAgo(a.at)}</small></div></li>`;
  }).join('') || '<li class="muted">La actividad del equipo aparecerá acá.</li>';

  const charts = s.tasks.length ? `<section class="grid-2">
    <div class="card"><div class="card-h"><h3>Completadas por día</h3><span class="muted sm">Últimos 7 días</span></div><div class="bars">${bars}</div></div>
    <div class="card"><div class="card-h"><h3>Estado del trabajo</h3></div>
      <div class="donut-wrap"><svg viewBox="0 0 100 100" class="donut"><circle cx="50" cy="50" r="40" fill="none" stroke="var(--line)" stroke-width="13"/>${segs}<text x="50" y="48" text-anchor="middle" class="d-n">${s.tasks.length}</text><text x="50" y="61" text-anchor="middle" class="d-l">tareas</text></svg><ul class="legend">${legend}</ul></div></div>
  </section>` : '';

  return `${pageHead(`${greet}, ${esc(u.name.split(' ')[0])} 👋`, `Esto es lo que pasa en <b>${esc(s.workspace)}</b>.`, newTaskBtn())}
  ${onboarding}
  <section class="kpis">
    ${kpi('target', 'Tareas abiertas', open.length, '', `${mine.length} asignadas a vos`)}
    ${kpi('check', 'Completadas (7 días)', done7.length, 'good')}
    ${kpi('alert', 'Vencidas', overdue.length, overdue.length ? 'bad' : '', overdue.length ? 'Requieren atención' : 'Todo al día')}
    ${kpi('zap', 'Progreso global', pct, 'accent', `<div class="meter slim"><div style="width:${pct}%"></div></div>`, '%')}
  </section>
  ${charts}
  <section class="grid-3">
    <div class="card"><div class="card-h"><h3>Mis tareas</h3><a href="#/list" class="link sm">Ver todas</a></div>
      ${mine.length ? `<ul class="task-list">${mine.slice(0, 6).map(taskRow).join('')}</ul>` : `<p class="empty-sm">${s.tasks.length ? '🎉 No tenés tareas pendientes.' : 'Las tareas que te asignen aparecerán acá.'}</p>`}</div>
    <div class="card"><div class="card-h"><h3>Carga del equipo</h3><span class="muted sm">Tareas abiertas</span></div>${loadHtml}
      <div class="card-h sp"><h3>Proyectos</h3><a href="#/projects" class="link sm">Gestionar</a></div>${projHtml}</div>
    <div class="card"><div class="card-h"><h3>Actividad reciente</h3></div><ul class="activity">${act}</ul></div>
  </section>`;
}

function taskRow(t) {
  const p = project(t.projectId);
  return `<li class="task-row" data-action="open-task" data-id="${t.id}">${canWrite() ? check(t) : ''}<div class="grow"><div class="t-title">${esc(t.title)}</div><div class="t-sub"><span class="dot" style="background:${p?.color}"></span>${esc(p?.name || '')}</div></div>${dueChip(t)}</li>`;
}

// ================= TABLERO =================
export function board(projectId = '') {
  const s = getState();
  if (!s.projects.length) return pageHead('Tablero', '') + emptyState('folder', 'Todavía no hay proyectos', 'Creá un proyecto para empezar a organizar tareas.', canWrite() ? `<button class="btn primary" data-action="new-project">${icon('plus', 16)} Crear proyecto</button>` : '');
  const p = project(projectId);
  const tasks = filtered(projectId);
  const cols = STATUSES.map((st) => {
    const items = tasks.filter((t) => t.status === st.id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    return `<div class="col" data-col="${st.id}" style="--cc:${st.color}">
      <div class="col-h"><span class="dot" style="background:${st.color}"></span><b>${st.name}</b><span class="count">${items.length}</span></div>
      <div class="col-body" data-drop="${st.id}">${items.map(card).join('') || '<div class="col-empty">Soltá tareas acá</div>'}</div>
      ${canWrite() ? `<input class="quick-add" data-quick="${st.id}" placeholder="+ Añadir tarea" autocomplete="off" aria-label="Añadir tarea en ${st.name}">` : ''}</div>`;
  }).join('');
  const total = s.tasks.filter((t) => !projectId || t.projectId === projectId).length;
  return `${pageHead(p ? esc(p.name) : 'Tablero', p ? esc(p.desc || '') : 'Todos los proyectos', newTaskBtn(`data-project="${projectId}"`))}
  ${filterBar(projectId, true)}
  ${total === 0 ? `<div class="hint-bar">${icon('zap', 16)} Escribí un título en cualquier columna y presioná <kbd>Enter</kbd> para crear tu primera tarea.</div>` : ''}
  <div class="board">${cols}</div>`;
}

function card(t) {
  const p = project(t.projectId), a = member(t.assignee);
  const sd = t.subtasks.filter((x) => x.done).length, n = t.subtasks.length, open = expanded.has(t.id);
  const subs = open ? `<div class="subs-mini" data-action="stop">
      <ul>${t.subtasks.map((x, i) => `<li><label class="chk sm"><input type="checkbox" data-action="sub-check" data-id="${t.id}" data-i="${i}" ${x.done ? 'checked' : ''} ${canWrite() ? '' : 'disabled'}><span class="${x.done ? 'done' : ''}">${esc(x.t)}</span></label></li>`).join('')}</ul>
      ${canWrite() ? `<input class="sub-add" data-subadd="${t.id}" placeholder="+ Agregar subtarea" autocomplete="off">` : ''}</div>` : '';
  return `<article class="tcard ${t.status === 'done' ? 'is-done' : ''}" data-id="${t.id}" data-action="open-task" tabindex="0">
    <div class="tc-top"><span class="prio p-${t.priority}" title="${prioName(t.priority)}"></span><span class="tc-proj"><i class="dot" style="background:${p?.color}"></i>${esc(p?.name || '')}</span></div>
    <div class="tc-row">${canWrite() ? check(t) : ''}<div class="tc-title">${esc(t.title)}</div></div>
    ${n ? `<div class="tc-progress"><div class="meter slim"><div style="width:${(sd / n) * 100}%"></div></div></div>` : ''}
    ${t.labels.length ? `<div class="labels">${t.labels.slice(0, 3).map(labelChip).join('')}</div>` : ''}
    <div class="tc-foot"><div class="meta">${dueChip(t)}${n ? `<button class="chip chip-btn ${open ? 'on' : ''}" data-action="toggle-subs" data-id="${t.id}" title="Ver subtareas">${icon('subtask', 12)}${sd}/${n}</button>` : canWrite() ? `<button class="chip chip-btn ghost-chip" data-action="toggle-subs" data-id="${t.id}" title="Agregar subtareas">${icon('plus', 12)} Subtareas</button>` : ''}${t.comments.length ? `<span class="chip">${icon('msg', 12)}${t.comments.length}</span>` : ''}</div>${avatar(a, 24)}</div>
    ${subs}</article>`;
}

// ================= LISTA =================
export function list() {
  const s = getState();
  const dir = F.dir;
  const key = {
    title: (t) => t.title.toLowerCase(), status: (t) => STATUSES.findIndex((x) => x.id === t.status),
    prio: (t) => -PRIORITIES.findIndex((x) => x.id === t.priority), due: (t) => t.due || '9999',
    assignee: (t) => member(t.assignee)?.name || 'zzz', project: (t) => project(t.projectId)?.name || '',
  }[F.sort] || ((t) => t.due || '9999');
  const rows = filtered().sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0) * dir);
  const th = (k, l) => `<th><button class="th-btn ${F.sort === k ? 'on' : ''}" data-action="sort" data-key="${k}">${l}${F.sort === k ? (dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`;
  const body = rows.map((t) => {
    const st = STATUSES.find((x) => x.id === t.status), p = project(t.projectId), a = member(t.assignee);
    return `<tr data-action="open-task" data-id="${t.id}" tabindex="0" class="${t.status === 'done' ? 'is-done' : ''}">
      <td class="cell-title">${canWrite() ? check(t) : ''}<span class="t-name">${esc(t.title)}</span>${t.labels.slice(0, 2).map(labelChip).join('')}</td>
      <td><span class="status-pill" style="--c:${st.color}">${st.name}</span></td>
      <td><span class="prio-tag"><span class="prio p-${t.priority}"></span>${prioName(t.priority)}</span></td>
      <td><span class="who">${avatar(a, 22)}${esc(a?.name || 'Sin asignar')}</span></td>
      <td><span class="dot" style="background:${p?.color}"></span> ${esc(p?.name || '')}</td>
      <td>${t.due ? dueChip(t) : '<span class="muted">—</span>'}</td></tr>`;
  }).join('');
  const empty = s.tasks.length
    ? emptyState('search', 'No hay tareas que coincidan', 'Probá limpiar los filtros.', `<button class="btn" data-action="clear-filters">Limpiar filtros</button>`)
    : emptyState('list', 'Todavía no hay tareas', 'Creá la primera y aparecerá acá.', canWrite() ? `<button class="btn primary" data-action="new-task">${icon('plus', 16)} Nueva tarea</button>` : '');
  return `${pageHead('Lista de tareas', `${rows.length} de ${s.tasks.length} tareas`, newTaskBtn())}
  ${filterBar('', false)}
  <div class="card table-wrap">${rows.length ? `<table class="table"><thead><tr>${th('title', 'Tarea')}${th('status', 'Estado')}${th('prio', 'Prioridad')}${th('assignee', 'Responsable')}${th('project', 'Proyecto')}${th('due', 'Vence')}</tr></thead><tbody>${body}</tbody></table>` : empty}</div>`;
}

// ================= CALENDARIO =================
export function dayEvents(key, tasks) {
  const ev = [];
  tasks.forEach((t) => { if (t.due === key) ev.push({ k: 'due', t }); });
  if (F.show.created) tasks.forEach((t) => { if (t.createdAt && iso(new Date(t.createdAt)) === key) ev.push({ k: 'created', t }); });
  if (F.show.done) tasks.forEach((t) => { if (t.completedAt && iso(new Date(t.completedAt)) === key) ev.push({ k: 'done', t }); });
  return ev;
}
export const evChip = (e) => {
  const t = e.t, c = project(t.projectId)?.color;
  const cls = e.k === 'created' ? 'ev-created' : e.k === 'done' ? 'ev-done' : `${t.status === 'done' ? 'done' : ''} ${isOverdue(t) ? 'late' : ''}`;
  const pre = e.k === 'created' ? '＋ ' : e.k === 'done' ? '✓ ' : '';
  return `<button class="ev ${cls}" style="--c:${c}" data-action="open-task" data-id="${t.id}" title="${e.k === 'due' ? 'Vence' : e.k === 'created' ? 'Creada' : 'Completada'}: ${esc(t.title)}">${pre}${esc(t.title)}</button>`;
};
export function calendar() {
  const first = new Date(F.cal), y = first.getFullYear(), m = first.getMonth();
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(y, m, 1 - offset);
  const tasks = filtered();
  const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;
  const dueMonth = tasks.filter((t) => t.due.startsWith(prefix));
  const lateMonth = dueMonth.filter(isOverdue).length;
  const noDue = tasks.filter((t) => !t.due && t.status !== 'done').length;
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), key = iso(d);
    const ev = dayEvents(key, tasks);
    return `<div class="day ${d.getMonth() !== m ? 'out' : ''} ${key === today() ? 'today' : ''}" ${canWrite() ? `data-action="new-task-day" data-date="${key}" title="Crear tarea para este día"` : ''}>
      <div class="day-top"><span class="day-n">${d.getDate()}</span>${canWrite() ? `<span class="day-add">${icon('plus', 12)}</span>` : ''}</div>
      ${ev.slice(0, 3).map(evChip).join('')}
      ${ev.length > 3 ? `<button class="more" data-action="day-more" data-date="${key}">+${ev.length - 3} más</button>` : ''}</div>`;
  }).join('');
  const title = first.toLocaleDateString('es', { month: 'long', year: 'numeric' });
  const sub = `${dueMonth.length} ${dueMonth.length === 1 ? 'vencimiento' : 'vencimientos'} este mes${lateMonth ? ` · <b class="bad-t">${lateMonth} vencidas</b>` : ''}${noDue ? ` · ${noDue} sin fecha` : ''}`;
  const tog = (k, l) => `<button class="lg-toggle ${F.show[k] ? 'on' : ''}" data-action="cal-toggle" data-k="${k}" aria-pressed="${F.show[k]}">${l}</button>`;
  return `${pageHead('Calendario', sub,
    `<div class="seg"><button class="icon-btn" data-action="cal-prev" aria-label="Mes anterior">${icon('chevL')}</button><button class="btn sm" data-action="cal-today">Hoy</button><button class="icon-btn" data-action="cal-next" aria-label="Mes siguiente">${icon('chevR')}</button></div>`)}
  <div class="toolbar">
    <label class="input-ic">${icon('search', 16)}<input id="f-q" data-filter="q" type="search" placeholder="Filtrar tareas…" value="${esc(F.q)}"></label>
    <select data-filter="assignee" aria-label="Responsable"><option value="">Todo el equipo</option><option value="none" ${F.assignee === 'none' ? 'selected' : ''}>Sin asignar</option>${getState().members.map((mm) => `<option value="${mm.id}" ${F.assignee === mm.id ? 'selected' : ''}>${esc(mm.name)}</option>`).join('')}</select>
    <div class="lg"><span class="lg-item"><i class="lg-due"></i>Vencimientos</span>${tog('created', 'Creadas')}${tog('done', 'Completadas')}</div>
  </div>
  <div class="card cal"><div class="cal-title">${title}</div><div class="cal-head">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => `<span>${d}</span>`).join('')}</div><div class="cal-grid">${cells}</div></div>`;
}

// ================= EQUIPO =================
export function team() {
  const s = getState(), u = me();
  const cards = s.members.map((m) => {
    const mine = s.tasks.filter((t) => t.assignee === m.id);
    const open = mine.filter((t) => t.status !== 'done'), late = open.filter(isOverdue);
    return `<div class="card member">
      <div class="m-top">${avatar(m, 48)}<div class="grow"><b>${esc(m.name)}${m.id === u.id ? ' <span class="chip">Vos</span>' : ''}</b><div class="muted sm ellipsis">${esc(m.email)}</div></div>
      ${isAdmin() && m.id !== u.id ? `<button class="icon-btn" data-action="edit-member" data-id="${m.id}" aria-label="Gestionar ${esc(m.name)}">${icon('edit', 16)}</button>` : ''}</div>
      <div class="m-role"><span class="status-pill" style="--c:${m.role === 'admin' ? '#6366f1' : m.role === 'viewer' ? '#94a3b8' : '#10b981'}">${roleName(m.role)}</span></div>
      <div class="m-stats"><div><b>${open.length}</b><span>Abiertas</span></div><div><b>${mine.length - open.length}</b><span>Hechas</span></div><div class="${late.length ? 'bad' : ''}"><b>${late.length}</b><span>Vencidas</span></div></div></div>`;
  }).join('');
  return `${pageHead('Equipo', `${s.members.length} ${s.members.length === 1 ? 'persona' : 'personas'} en ${esc(s.workspace)}`, `<button class="btn primary" data-action="invite">${icon('plus', 16)} Invitar personas</button>`)}
  ${s.members.length === 1 ? `<div class="hint-bar">${icon('team', 16)} Estás solo por ahora. Tocá <b>Invitar personas</b> y compartí el enlace para trabajar en equipo.</div>` : ''}
  <div class="cards-grid">${cards}</div>`;
}

// ================= PROYECTOS =================
export function projects() {
  const s = getState();
  const cards = s.projects.map((p) => {
    const ts = s.tasks.filter((t) => t.projectId === p.id), d = ts.filter((t) => t.status === 'done').length;
    const pc = ts.length ? Math.round((d / ts.length) * 100) : 0;
    const people = [...new Set(ts.map((t) => t.assignee).filter(Boolean))].map(member).filter(Boolean);
    return `<div class="card proj"><div class="proj-band" style="background:${p.color}"></div>
      <div class="proj-body"><div class="m-top"><h3 class="grow">${esc(p.name)}</h3>${canWrite() ? `<button class="icon-btn" data-action="edit-project" data-id="${p.id}" aria-label="Editar proyecto">${icon('edit', 16)}</button>` : ''}</div>
      <p class="muted">${esc(p.desc || 'Sin descripción')}</p>
      <div class="proj-prog"><div class="meter"><div style="width:${pc}%;background:${p.color}"></div></div><b>${pc}%</b></div>
      <div class="muted sm">${d} de ${ts.length} tareas completadas</div>
      <div class="proj-foot"><div class="stack">${people.slice(0, 5).map((m) => avatar(m, 26)).join('')}</div><a class="btn sm" href="#/board/${p.id}">Abrir tablero</a></div></div></div>`;
  }).join('');
  return `${pageHead('Proyectos', 'Agrupá el trabajo por objetivo', canWrite() ? `<button class="btn primary" data-action="new-project">${icon('plus', 16)} Nuevo proyecto</button>` : '')}
  ${s.projects.length ? `<div class="cards-grid">${cards}</div>` : emptyState('folder', 'Sin proyectos', 'Creá tu primer proyecto para empezar.')}`;
}

// ================= MIS EQUIPOS =================
export function teams() {
  const s = getState();
  const cards = s.workspaces.map((w) => {
    const cur = w.id === s.wsId, admin = w.role === 'admin';
    return `<div class="card ws-card ${cur ? 'cur' : ''}">
      <div class="m-top"><span class="ws-dot lg">${esc(w.name[0].toUpperCase())}</span><div class="grow"><b class="ellipsis">${esc(w.name)}</b><div class="muted sm">${w.count} ${w.count === 1 ? 'persona' : 'personas'}</div></div>${cur ? '<span class="chip on-chip">Actual</span>' : ''}</div>
      <div class="m-role"><span class="status-pill" style="--c:${admin ? '#6366f1' : w.role === 'viewer' ? '#94a3b8' : '#10b981'}">${roleName(w.role)}</span></div>
      <div class="ws-actions"><button class="btn sm ${cur ? '' : 'primary'}" data-action="ws-open" data-id="${w.id}">${cur ? 'Ir al dashboard' : 'Abrir'}</button><button class="btn sm" data-action="ws-invite" data-id="${w.id}">${icon('team', 14)} Invitar</button>${admin ? `<button class="btn ghost sm" data-action="ws-rename" data-id="${w.id}">${icon('edit', 14)} Renombrar</button>` : ''}</div>
      <div class="ws-danger"><button class="link-danger" data-action="ws-leave" data-id="${w.id}">Salir del equipo</button>${admin ? `<button class="link-danger" data-action="ws-delete" data-id="${w.id}">Eliminar equipo</button>` : ''}</div></div>`;
  }).join('');
  return `${pageHead('Mis equipos', 'Los espacios de trabajo a los que pertenecés', `<button class="btn" data-action="join-ws">${icon('team', 16)} Unirme con código</button><button class="btn primary" data-action="new-ws">${icon('plus', 16)} Crear equipo</button>`)}
  <div class="cards-grid">${cards}</div>`;
}

// ================= PERFIL =================
export function profile() {
  const s = getState(), u = me();
  const mine = s.tasks.filter((t) => t.assignee === u.id), done = mine.filter((t) => t.status === 'done').length;
  return `${pageHead('Perfil', 'Tu cuenta personal en Cadence')}
  <div class="settings">
  <section class="card profile-head">
    <div class="pf-avatar">${avatar(u, 96)}</div>
    <div class="grow"><h2>${esc(u.name)}</h2><div class="muted">${esc(u.email)}</div>
      <div class="pf-stats"><span class="chip">${s.workspaces.length} ${s.workspaces.length === 1 ? 'equipo' : 'equipos'}</span><span class="chip">${mine.length - done} abiertas</span><span class="chip">${done} completadas</span></div>
      <div class="row-actions pf-actions"><button class="btn primary sm" data-action="avatar-pick">${icon('upload', 14)} ${u.avatar ? 'Cambiar foto' : 'Subir foto'}</button>${u.avatar ? '<button class="btn sm" data-action="avatar-remove">Quitar foto</button>' : ''}</div>
      <p class="muted sm">JPG, PNG o WebP. Se recorta en cuadrado automáticamente.</p>
      <input type="file" id="avatar-file" accept="image/jpeg,image/png,image/webp" hidden></div>
  </section>
  <section class="card"><h3>Datos personales</h3>
    <form data-form="profile" class="form-grid">
      <label>Nombre<input name="name" value="${esc(u.name)}" required maxlength="60"></label>
      <label>Email<input value="${esc(u.email)}" disabled></label>
      <div class="span2"><label>Color del avatar <span class="muted">(se usa cuando no hay foto)</span></label><div class="swatches">${swatches(u.color)}</div></div>
      <p class="form-msg span2" data-msg></p>
      <div class="span2"><button class="btn primary" type="submit">Guardar cambios</button></div></form></section>
  <section class="card"><h3>Contraseña</h3>
    <form data-form="password" class="form-grid">
      <label class="span2">Contraseña actual<input name="current" type="password" required autocomplete="current-password"></label>
      <label>Nueva contraseña<input name="next" type="password" required minlength="6" autocomplete="new-password"></label>
      <label>Repetir nueva contraseña<input name="again" type="password" required minlength="6" autocomplete="new-password"></label>
      <p class="form-msg span2" data-msg></p>
      <div class="span2"><button class="btn primary" type="submit">Cambiar contraseña</button></div></form></section>
  <section class="card"><h3>Sesión</h3><p class="muted">Cerrá sesión en este dispositivo.</p><button class="btn" data-action="logout">${icon('logout', 16)} Cerrar sesión</button></section>
  <section class="card danger-zone"><h3>Eliminar cuenta</h3><p class="muted">Se elimina tu cuenta y tu perfil de forma permanente. Si sos el único admin de un equipo con más personas, el admin pasa a otra persona; los equipos donde estás solo se eliminan.</p><button class="btn danger" data-action="delete-account">Eliminar mi cuenta</button></section>
  </div>`;
}

// ================= AJUSTES =================
export function settings() {
  const s = getState();
  const th = (id, l, ic) => `<button class="theme-opt ${s.theme === id ? 'on' : ''}" data-action="set-theme" data-theme="${id}">${icon(ic, 18)}<span>${l}</span></button>`;
  return `${pageHead('Ajustes', 'Preferencias de la aplicación')}
  <div class="settings">
  <section class="card"><h3>Apariencia</h3><div class="theme-row">${th('light', 'Claro', 'sun')}${th('dark', 'Oscuro', 'moon')}${th('system', 'Sistema', 'settings')}</div></section>
  <section class="card"><h3>Cuenta y equipos</h3><p class="muted">Gestioná tu foto, contraseña y los equipos a los que pertenecés.</p>
    <div class="row-actions"><a class="btn" href="#/profile">${icon('team', 16)} Mi perfil</a><a class="btn" href="#/teams">${icon('folder', 16)} Mis equipos</a></div></section>
  <section class="card"><h3>Atajos de teclado</h3><p class="muted">Trabajá más rápido sin tocar el mouse.</p><button class="btn" data-action="shortcuts"><kbd>?</kbd> Ver atajos</button></section>
  <section class="card"><h3>Datos del equipo</h3><p class="muted">Descargá una copia de las tareas y proyectos de <b>${esc(s.workspace)}</b>.</p>
    <div class="row-actions"><button class="btn" data-action="export">${icon('download', 16)} Exportar JSON</button></div></section>
  </div>`;
}

export const swatches = (sel) => COLORS.map((c) => `<label class="swatch"><input type="radio" name="color" value="${c}" ${c === sel ? 'checked' : ''}><i style="background:${c}"></i></label>`).join('');
export { ROLES, logo };
