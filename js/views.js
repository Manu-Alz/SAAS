// Vistas: cada una devuelve HTML. La interacción se maneja en app.js (delegación de eventos).
import { getState, me, member, project, STATUSES, PRIORITIES, COLORS } from './store.js';
import { esc, icon, avatar, labelChip, today, iso, addDays, parseDate, diffDays, relDue, timeAgo, fmtShort } from './util.js';

export const F = { q: '', assignee: '', prio: '', sort: 'due', dir: 1, cal: new Date(new Date().getFullYear(), new Date().getMonth(), 1) };

const prioName = (id) => PRIORITIES.find((p) => p.id === id)?.name || id;
const isOverdue = (t) => t.due && t.status !== 'done' && t.due < today();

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
  return `<div class="toolbar">
    <label class="input-ic">${icon('search', 16)}<input id="f-q" data-filter="q" type="search" placeholder="Filtrar tareas…" value="${esc(F.q)}"></label>
    ${withProject ? `<select data-route-project aria-label="Proyecto"><option value="">Todos los proyectos</option>${s.projects.map((p) => `<option value="${p.id}" ${p.id === projectId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>` : ''}
    <select data-filter="assignee" aria-label="Responsable"><option value="">Todos</option><option value="none" ${F.assignee === 'none' ? 'selected' : ''}>Sin asignar</option>${s.members.map((m) => `<option value="${m.id}" ${F.assignee === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
    <select data-filter="prio" aria-label="Prioridad"><option value="">Cualquier prioridad</option>${PRIORITIES.map((p) => `<option value="${p.id}" ${F.prio === p.id ? 'selected' : ''}>${p.name}</option>`).join('')}</select>
    ${(F.q || F.assignee || F.prio) ? `<button class="btn ghost sm" data-action="clear-filters">Limpiar</button>` : ''}
  </div>`;
}

function pageHead(title, sub, actions = '') {
  return `<header class="page-head"><div><h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div><div class="head-actions">${actions}</div></header>`;
}

const dueChip = (t) => t.due ? `<span class="chip ${isOverdue(t) ? 'bad' : diffDays(t.due) <= 1 && t.status !== 'done' ? 'warn' : ''}" title="Vence ${esc(t.due)}">${icon('clock', 12)}${relDue(t.due)}</span>` : '';

// ================= DASHBOARD =================
export function dashboard() {
  const s = getState(), u = me();
  const open = s.tasks.filter((t) => t.status !== 'done');
  const overdue = open.filter(isOverdue);
  const since = iso(addDays(-6));
  const done7 = s.tasks.filter((t) => t.completedAt && iso(new Date(t.completedAt)) >= since);
  const pct = s.tasks.length ? Math.round(((s.tasks.length - open.length) / s.tasks.length) * 100) : 0;
  const mine = open.filter((t) => t.assignee === u.id).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1);

  const hour = new Date().getHours();
  const greet = hour < 6 ? 'Buenas noches' : hour < 13 ? 'Buen día' : hour < 20 ? 'Buenas tardes' : 'Buenas noches';

  const kpi = (ic, label, val, tone = '', hint = '') => `<div class="card kpi ${tone}"><div class="kpi-ic">${icon(ic, 20)}</div><div><div class="kpi-val">${val}</div><div class="kpi-label">${label}</div>${hint ? `<div class="kpi-hint">${hint}</div>` : ''}</div></div>`;

  // barras últimos 7 días
  const days = Array.from({ length: 7 }, (_, i) => addDays(i - 6));
  const counts = days.map((d) => done7.filter((t) => iso(new Date(t.completedAt)) === iso(d)).length);
  const max = Math.max(1, ...counts);
  const bars = days.map((d, i) => `<div class="bar-col"><span class="bar-n">${counts[i] || ''}</span><div class="bar" style="height:${(counts[i] / max) * 100}%" title="${counts[i]} completadas"></div><span class="bar-l">${d.toLocaleDateString('es', { weekday: 'short' }).replace('.', '')}</span></div>`).join('');

  // dona por estado
  const C = 2 * Math.PI * 40; let off = 0;
  const total = s.tasks.length || 1;
  const segs = STATUSES.map((st) => {
    const n = s.tasks.filter((t) => t.status === st.id).length, len = (n / total) * C;
    const el = n ? `<circle cx="50" cy="50" r="40" fill="none" stroke="${st.color}" stroke-width="13" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 50 50)"/>` : '';
    off += len; return el;
  }).join('');
  const legend = STATUSES.map((st) => `<li><i style="background:${st.color}"></i>${st.name}<b>${s.tasks.filter((t) => t.status === st.id).length}</b></li>`).join('');

  // carga por miembro
  const load = s.members.map((m) => {
    const o = open.filter((t) => t.assignee === m.id);
    return { m, n: o.length, bad: o.filter(isOverdue).length };
  }).sort((a, b) => b.n - a.n);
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
  }).join('') || '<li class="muted">Sin actividad todavía.</li>';

  return `${pageHead(`${greet}, ${esc(u.name.split(' ')[0])} 👋`, `Esto es lo que pasa en <b>${esc(s.workspace)}</b> hoy.`,
    `<button class="btn primary" data-action="new-task">${icon('plus', 16)} Nueva tarea</button>`)}
  <section class="kpis">
    ${kpi('target', 'Tareas abiertas', open.length, '', `${mine.length} asignadas a vos`)}
    ${kpi('check', 'Completadas (7 días)', done7.length, 'good')}
    ${kpi('alert', 'Vencidas', overdue.length, overdue.length ? 'bad' : '', overdue.length ? 'Requieren atención' : 'Todo al día')}
    ${kpi('zap', 'Progreso global', pct + '%', 'accent', `<div class="meter slim"><div style="width:${pct}%"></div></div>`)}
  </section>
  <section class="grid-2">
    <div class="card"><div class="card-h"><h3>Completadas por día</h3><span class="muted sm">Últimos 7 días</span></div><div class="bars">${bars}</div></div>
    <div class="card"><div class="card-h"><h3>Estado del trabajo</h3></div>
      <div class="donut-wrap"><svg viewBox="0 0 100 100" class="donut"><circle cx="50" cy="50" r="40" fill="none" stroke="var(--line)" stroke-width="13"/>${segs}<text x="50" y="48" text-anchor="middle" class="d-n">${s.tasks.length}</text><text x="50" y="61" text-anchor="middle" class="d-l">tareas</text></svg><ul class="legend">${legend}</ul></div></div>
  </section>
  <section class="grid-3">
    <div class="card"><div class="card-h"><h3>Mis tareas</h3><a href="#/list" class="link sm" data-mine>Ver todas</a></div>
      ${mine.length ? `<ul class="task-list">${mine.slice(0, 6).map(taskRow).join('')}</ul>` : '<p class="empty-sm">🎉 No tenés tareas pendientes.</p>'}</div>
    <div class="card"><div class="card-h"><h3>Carga del equipo</h3><span class="muted sm">Tareas abiertas</span></div>${loadHtml}
      <div class="card-h sp"><h3>Proyectos</h3></div>${projHtml}</div>
    <div class="card"><div class="card-h"><h3>Actividad reciente</h3></div><ul class="activity">${act}</ul></div>
  </section>`;
}

function taskRow(t) {
  const p = project(t.projectId);
  return `<li class="task-row" data-action="open-task" data-id="${t.id}"><span class="prio p-${t.priority}" title="Prioridad ${prioName(t.priority)}"></span><div class="grow"><div class="t-title">${esc(t.title)}</div><div class="t-sub"><span class="dot" style="background:${p?.color}"></span>${esc(p?.name || '')}</div></div>${dueChip(t)}</li>`;
}

// ================= TABLERO =================
export function board(projectId = '') {
  const s = getState();
  const p = project(projectId);
  const tasks = filtered(projectId);
  const cols = STATUSES.map((st) => {
    const items = tasks.filter((t) => t.status === st.id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    return `<div class="col" data-col="${st.id}">
      <div class="col-h"><span class="dot" style="background:${st.color}"></span><b>${st.name}</b><span class="count">${items.length}</span><button class="icon-btn" data-action="new-task" data-status="${st.id}" aria-label="Agregar tarea en ${st.name}">${icon('plus', 16)}</button></div>
      <div class="col-body" data-drop="${st.id}">${items.map(card).join('') || '<div class="col-empty">Soltá tareas acá</div>'}</div></div>`;
  }).join('');
  return `${pageHead(p ? esc(p.name) : 'Tablero', p ? esc(p.desc || '') : 'Todos los proyectos del espacio', `<button class="btn primary" data-action="new-task" data-project="${projectId}">${icon('plus', 16)} Nueva tarea</button>`)}
  ${filterBar(projectId, true)}<div class="board">${cols}</div>`;
}

function card(t) {
  const p = project(t.projectId), a = member(t.assignee);
  const sd = t.subtasks.filter((x) => x.done).length;
  return `<article class="tcard" draggable="true" data-id="${t.id}" data-action="open-task" tabindex="0">
    <div class="tc-top"><span class="prio p-${t.priority}" title="${prioName(t.priority)}"></span><span class="tc-proj"><i class="dot" style="background:${p?.color}"></i>${esc(p?.name || '')}</span></div>
    <div class="tc-title">${esc(t.title)}</div>
    ${t.labels.length ? `<div class="labels">${t.labels.slice(0, 3).map(labelChip).join('')}</div>` : ''}
    <div class="tc-foot"><div class="meta">${dueChip(t)}${t.subtasks.length ? `<span class="chip">${icon('subtask', 12)}${sd}/${t.subtasks.length}</span>` : ''}${t.comments.length ? `<span class="chip">${icon('msg', 12)}${t.comments.length}</span>` : ''}</div>${avatar(a, 24)}</div></article>`;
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
    return `<tr data-action="open-task" data-id="${t.id}" tabindex="0">
      <td class="cell-title"><span class="prio p-${t.priority}"></span><span>${esc(t.title)}</span>${t.labels.slice(0, 2).map(labelChip).join('')}</td>
      <td><span class="status-pill" style="--c:${st.color}">${st.name}</span></td>
      <td>${prioName(t.priority)}</td>
      <td><span class="who">${avatar(a, 22)}${esc(a?.name || 'Sin asignar')}</span></td>
      <td><span class="dot" style="background:${p?.color}"></span> ${esc(p?.name || '')}</td>
      <td>${t.due ? dueChip(t) : '<span class="muted">—</span>'}</td></tr>`;
  }).join('');
  return `${pageHead('Lista de tareas', `${rows.length} de ${s.tasks.length} tareas`, `<button class="btn primary" data-action="new-task">${icon('plus', 16)} Nueva tarea</button>`)}
  ${filterBar('', false)}
  <div class="card table-wrap">${rows.length ? `<table class="table"><thead><tr>${th('title', 'Tarea')}${th('status', 'Estado')}${th('prio', 'Prioridad')}${th('assignee', 'Responsable')}${th('project', 'Proyecto')}${th('due', 'Vence')}</tr></thead><tbody>${body}</tbody></table>` : emptyState('No hay tareas que coincidan', 'Probá limpiar los filtros o crear una nueva tarea.')}</div>`;
}

function emptyState(t, d) { return `<div class="empty"><div class="empty-ic">${icon('search', 28)}</div><h3>${t}</h3><p class="muted">${d}</p></div>`; }

// ================= CALENDARIO =================
export function calendar() {
  const first = new Date(F.cal), y = first.getFullYear(), m = first.getMonth();
  const offset = (first.getDay() + 6) % 7; // lunes primero
  const start = new Date(y, m, 1 - offset);
  const tasks = filtered();
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), key = iso(d);
    const ts = tasks.filter((t) => t.due === key);
    return `<div class="day ${d.getMonth() !== m ? 'out' : ''} ${key === today() ? 'today' : ''}" data-action="new-task-day" data-date="${key}">
      <span class="day-n">${d.getDate()}</span>
      ${ts.slice(0, 3).map((t) => `<button class="ev ${t.status === 'done' ? 'done' : ''} ${isOverdue(t) ? 'late' : ''}" style="--c:${project(t.projectId)?.color}" data-action="open-task" data-id="${t.id}">${esc(t.title)}</button>`).join('')}
      ${ts.length > 3 ? `<span class="more">+${ts.length - 3} más</span>` : ''}</div>`;
  }).join('');
  const title = first.toLocaleDateString('es', { month: 'long', year: 'numeric' });
  return `${pageHead('Calendario', 'Fechas de vencimiento de tus tareas',
    `<div class="seg"><button class="icon-btn" data-action="cal-prev" aria-label="Mes anterior">${icon('chevL')}</button><button class="btn sm" data-action="cal-today">Hoy</button><button class="icon-btn" data-action="cal-next" aria-label="Mes siguiente">${icon('chevR')}</button></div>`)}
  ${filterBar('', false)}
  <div class="card cal"><div class="cal-title">${title}</div><div class="cal-head">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => `<span>${d}</span>`).join('')}</div><div class="cal-grid">${cells}</div></div>`;
}

// ================= EQUIPO =================
export function team() {
  const s = getState(), u = me();
  const cards = s.members.map((m) => {
    const mine = s.tasks.filter((t) => t.assignee === m.id);
    const open = mine.filter((t) => t.status !== 'done'), late = open.filter(isOverdue);
    return `<div class="card member">
      <div class="m-top">${avatar(m, 48)}<div class="grow"><b>${esc(m.name)}${m.id === u.id ? ' <span class="chip">Vos</span>' : ''}</b><div class="muted sm">${esc(m.email)}</div></div>
      <button class="icon-btn" data-action="edit-member" data-id="${m.id}" aria-label="Editar ${esc(m.name)}">${icon('edit', 16)}</button></div>
      <div class="m-role"><span class="status-pill" style="--c:${m.role === 'Admin' ? '#6366f1' : '#64748b'}">${m.role}</span></div>
      <div class="m-stats"><div><b>${open.length}</b><span>Abiertas</span></div><div><b>${mine.length - open.length}</b><span>Hechas</span></div><div class="${late.length ? 'bad' : ''}"><b>${late.length}</b><span>Vencidas</span></div></div></div>`;
  }).join('');
  return `${pageHead('Equipo', `${s.members.length} personas en ${esc(s.workspace)}`, `<button class="btn primary" data-action="new-member">${icon('plus', 16)} Agregar persona</button>`)}<div class="cards-grid">${cards}</div>`;
}

// ================= PROYECTOS =================
export function projects() {
  const s = getState();
  const cards = s.projects.map((p) => {
    const ts = s.tasks.filter((t) => t.projectId === p.id), d = ts.filter((t) => t.status === 'done').length;
    const pc = ts.length ? Math.round((d / ts.length) * 100) : 0;
    const people = [...new Set(ts.map((t) => t.assignee).filter(Boolean))].map(member).filter(Boolean);
    return `<div class="card proj"><div class="proj-band" style="background:${p.color}"></div>
      <div class="proj-body"><div class="m-top"><h3 class="grow">${esc(p.name)}</h3><button class="icon-btn" data-action="edit-project" data-id="${p.id}" aria-label="Editar proyecto">${icon('edit', 16)}</button></div>
      <p class="muted">${esc(p.desc || 'Sin descripción')}</p>
      <div class="proj-prog"><div class="meter"><div style="width:${pc}%;background:${p.color}"></div></div><b>${pc}%</b></div>
      <div class="muted sm">${d} de ${ts.length} tareas completadas</div>
      <div class="proj-foot"><div class="stack">${people.slice(0, 5).map((m) => avatar(m, 26)).join('')}</div><a class="btn sm" href="#/board/${p.id}">Abrir tablero</a></div></div></div>`;
  }).join('');
  return `${pageHead('Proyectos', 'Agrupá el trabajo por objetivo', `<button class="btn primary" data-action="new-project">${icon('plus', 16)} Nuevo proyecto</button>`)}<div class="cards-grid">${cards}</div>`;
}

// ================= AJUSTES =================
export function settings() {
  const s = getState(), u = me();
  const th = (id, l, ic) => `<button class="theme-opt ${s.theme === id ? 'on' : ''}" data-action="set-theme" data-theme="${id}">${icon(ic, 18)}<span>${l}</span></button>`;
  return `${pageHead('Ajustes', 'Personalizá tu espacio de trabajo')}
  <div class="settings">
  <section class="card"><h3>Perfil y espacio</h3>
    <form data-form="profile" class="form-grid">
      <label>Tu nombre<input name="name" value="${esc(u.name)}" required></label>
      <label>Email<input name="email" type="email" value="${esc(u.email)}" required></label>
      <label class="span2">Nombre del espacio de trabajo<input name="workspace" value="${esc(s.workspace)}" required></label>
      <div class="span2"><button class="btn primary" type="submit">Guardar cambios</button></div></form></section>
  <section class="card"><h3>Apariencia</h3><div class="theme-row">${th('light', 'Claro', 'sun')}${th('dark', 'Oscuro', 'moon')}${th('system', 'Sistema', 'settings')}</div></section>
  <section class="card"><h3>Datos</h3>
    <p class="muted">Cadence guarda todo en este navegador (localStorage). Exportá un respaldo para moverlo a otro dispositivo o compartirlo.</p>
    <div class="row-actions"><button class="btn" data-action="export">${icon('download', 16)} Exportar JSON</button><button class="btn" data-action="import">${icon('upload', 16)} Importar JSON</button></div></section>
  <section class="card danger-zone"><h3>Zona de peligro</h3><p class="muted">Borra todos los datos de este navegador y vuelve a la pantalla de bienvenida.</p><button class="btn danger" data-action="reset">Borrar todo</button></section>
  </div>`;
}

export const swatches = (sel) => COLORS.map((c) => `<label class="swatch"><input type="radio" name="color" value="${c}" ${c === sel ? 'checked' : ''}><i style="background:${c}"></i></label>`).join('');
