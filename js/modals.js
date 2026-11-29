// Modales: tarea, proyecto, miembro, paleta de comandos.
import { getState, me, member, project, taskById, STATUSES, PRIORITIES, ROLES, COLORS, uid, canWrite, isAdmin, createTask, updateTask, deleteTask, createProject, updateProject, deleteProject, setMemberRole, removeMember, regenInvite, markInvited, reauth, deleteWorkspace, deleteAccount } from './store.js';
import { esc, icon, avatar, openModal, closeModal, modalBody, confirmBox, toast, timeAgo, labelChip, copyText } from './util.js';
import { swatches, dayEvents, evChip, filtered } from './views.js';

const opt = (list, sel, nameKey = 'name') => list.map((o) => `<option value="${o.id}" ${o.id === sel ? 'selected' : ''}>${esc(o[nameKey])}</option>`).join('');

// ---------------- TAREA ----------------
export function openTask(id, defaults = {}) {
  const s = getState();
  const existing = id ? taskById(id) : null;
  const draft = existing ? structuredClone(existing) : {
    id: null, projectId: defaults.projectId || s.projects[0]?.id, title: defaults.title || '', desc: '', status: defaults.status || 'todo',
    priority: 'med', assignee: defaults.assignee ?? me().id, due: defaults.due || '', labels: [], subtasks: [], comments: [],
  };
  const w = openModal('', { wide: true });
  const root = modalBody(w);

  const render = () => {
    const done = draft.subtasks.filter((x) => x.done).length;
    root.innerHTML = `<form class="task-modal" data-tm-form>
      <div class="tm-head"><span class="muted sm">${existing ? 'Editar tarea' : 'Nueva tarea'}</span><button type="button" class="icon-btn" data-tm="close" aria-label="Cerrar">${icon('x')}</button></div>
      <div class="tm-grid">
        <div class="tm-main">
          <input name="title" class="title-input" placeholder="¿Qué hay que hacer?" value="${esc(draft.title)}" autocomplete="off" maxlength="160">
          <label class="field-l">Descripción</label>
          <textarea name="desc" rows="4" placeholder="Agregá contexto, criterios de aceptación…">${esc(draft.desc)}</textarea>
          <label class="field-l">Subtareas ${draft.subtasks.length ? `<span class="muted">(${done}/${draft.subtasks.length})</span>` : ''}</label>
          ${draft.subtasks.length ? `<div class="meter slim"><div style="width:${(done / draft.subtasks.length) * 100}%"></div></div>` : ''}
          <ul class="subs">${draft.subtasks.map((x, i) => `<li><label class="chk"><input type="checkbox" data-tm="sub-toggle" data-i="${i}" ${x.done ? 'checked' : ''}><span class="${x.done ? 'done' : ''}">${esc(x.t)}</span></label><button type="button" class="icon-btn" data-tm="sub-del" data-i="${i}" aria-label="Quitar subtarea">${icon('x', 14)}</button></li>`).join('')}</ul>
          <div class="inline-add"><input name="newsub" placeholder="Agregar subtarea y presionar Enter" autocomplete="off"><button type="button" class="btn sm" data-tm="sub-add">Agregar</button></div>
          <label class="field-l">Comentarios</label>
          <ul class="comments">${draft.comments.map((c) => `<li>${avatar(member(c.by), 28)}<div><b>${esc(member(c.by)?.name || 'Alguien')}</b> <small class="muted">${timeAgo(c.at)}</small><p>${esc(c.text)}</p></div></li>`).join('') || '<li class="muted sm">Todavía no hay comentarios.</li>'}</ul>
          <div class="inline-add"><input name="newcomment" placeholder="Escribí un comentario…" autocomplete="off"><button type="button" class="btn sm" data-tm="comment">Comentar</button></div>
        </div>
        <aside class="tm-side">
          <label>Estado<select name="status">${opt(STATUSES, draft.status)}</select></label>
          <label>Prioridad<select name="priority">${opt(PRIORITIES, draft.priority)}</select></label>
          <label>Responsable<select name="assignee"><option value="">Sin asignar</option>${opt(s.members, draft.assignee)}</select></label>
          <label>Proyecto<select name="projectId">${opt(s.projects, draft.projectId)}</select></label>
          <label>Vencimiento<input type="date" name="due" value="${esc(draft.due)}"></label>
          <label>Etiquetas<input name="labels" value="${esc(draft.labels.join(', '))}" placeholder="Dev, Diseño…"></label>
          ${draft.labels.length ? `<div class="labels">${draft.labels.map(labelChip).join('')}</div>` : ''}
        </aside>
      </div>
      <div class="tm-foot">${existing ? `<button type="button" class="btn danger-ghost" data-tm="delete">${icon('trash', 16)} Eliminar</button>` : '<span></span>'}
        <div><button type="button" class="btn" data-tm="close">Cancelar</button> <button type="submit" class="btn primary">${existing ? 'Guardar' : 'Crear tarea'}</button></div></div>
    </form>`;
    if (!canWrite()) root.querySelectorAll('input,select,textarea,button[type=submit],.tm-foot [data-tm=delete]').forEach((x) => { x.disabled = true; });
  };
  const q = (n) => root.querySelector(`[name="${n}"]`);
  const sync = () => {
    if (!q('title')) return;
    draft.title = q('title').value; draft.desc = q('desc').value; draft.status = q('status').value;
    draft.priority = q('priority').value; draft.assignee = q('assignee').value || null; draft.projectId = q('projectId').value;
    draft.due = q('due').value; draft.labels = q('labels').value.split(',').map((x) => x.trim()).filter(Boolean);
  };
  const refocus = (name) => { render(); q(name)?.focus(); };

  const addSub = () => { sync(); const v = q('newsub').value.trim(); if (!v) return; draft.subtasks.push({ id: uid(), t: v, done: false }); refocus('newsub'); };
  const addComment = () => { sync(); const v = q('newcomment').value.trim(); if (!v) return; draft.comments.push({ id: uid(), by: me().id, text: v, at: new Date().toISOString() }); refocus('newcomment'); };

  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-tm]'); if (!b) return;
    const a = b.dataset.tm;
    if (a === 'close') closeModal(w);
    else if (a === 'sub-add') addSub();
    else if (a === 'comment') addComment();
    else if (a === 'sub-toggle') { sync(); draft.subtasks[+b.dataset.i].done = b.checked; render(); }
    else if (a === 'sub-del') { sync(); draft.subtasks.splice(+b.dataset.i, 1); render(); }
    else if (a === 'delete') {
      if (await confirmBox(`Se eliminará «${existing.title}» de forma permanente.`)) {
        closeModal(w); deleteTask(existing.id); toast('Tarea eliminada');
      }
    }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA') return;
    if (e.target.name === 'newsub') { e.preventDefault(); addSub(); }
    else if (e.target.name === 'newcomment') { e.preventDefault(); addComment(); }
    else if (e.target.name === 'title') e.preventDefault();
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault(); sync();
    if (!draft.title.trim()) { q('title').classList.add('err'); q('title').focus(); toast('Poné un título a la tarea', 'err'); return; }
    if (existing) {
      const newComments = draft.comments.length - existing.comments.length;
      updateTask(existing.id, { title: draft.title.trim(), desc: draft.desc, status: draft.status, priority: draft.priority, assignee: draft.assignee, projectId: draft.projectId, due: draft.due, labels: draft.labels, subtasks: draft.subtasks, comments: draft.comments }, newComments > 0 ? `comentó en «${draft.title.trim()}»` : null);
    } else createTask({ ...draft, title: draft.title.trim() });
    closeModal(w); toast(existing ? 'Cambios guardados' : 'Tarea creada');
  });
  render();
  setTimeout(() => q('title')?.focus(), 30);
}

// ---------------- PROYECTO ----------------
export function openProject(id) {
  const p = id ? project(id) : null;
  const w = openModal(`<form class="modal-pad" data-pf>
    <h3>${p ? 'Editar proyecto' : 'Nuevo proyecto'}</h3>
    <label>Nombre<input name="name" value="${esc(p?.name || '')}" required maxlength="60" autocomplete="off"></label>
    <label>Descripción<textarea name="desc" rows="3" maxlength="200">${esc(p?.desc || '')}</textarea></label>
    <label>Color</label><div class="swatches">${swatches(p?.color || COLORS[0])}</div>
    <div class="modal-actions">${p ? `<button type="button" class="btn danger-ghost" data-x="del">${icon('trash', 16)} Eliminar</button>` : '<span></span>'}<div><button type="button" class="btn" data-x="close">Cancelar</button> <button class="btn primary" type="submit">Guardar</button></div></div></form>`);
  w.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'close') closeModal(w);
    if (b.dataset.x === 'del') {
      const n = getState().tasks.filter((t) => t.projectId === p.id).length;
      if (await confirmBox(`Se eliminará «${p.name}» y sus ${n} tareas.`)) {
        closeModal(w); location.hash = '#/projects'; deleteProject(p.id); toast('Proyecto eliminado');
      }
    }
  });
  w.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target), data = { name: f.get('name').trim(), desc: f.get('desc').trim(), color: f.get('color') };
    if (!data.name) return;
    if (p) updateProject(p.id, data); else createProject(data);
    closeModal(w); toast(p ? 'Proyecto actualizado' : 'Proyecto creado');
  });
  setTimeout(() => w.querySelector('[name=name]').focus(), 30);
}

// ---------------- MIEMBRO (solo admins) ----------------
export function openMember(id) {
  const m = member(id); if (!m) return;
  const w = openModal(`<form class="modal-pad">
    <div class="m-top">${avatar(m, 44)}<div><h3>${esc(m.name)}</h3><div class="muted sm">${esc(m.email)}</div></div></div>
    <label>Rol en el equipo<select name="role">${ROLES.map((r) => `<option value="${r.id}" ${m.role === r.id ? 'selected' : ''}>${r.name}</option>`).join('')}</select></label>
    <p class="muted sm">Admin: gestiona el equipo. Miembro: crea y edita tareas. Solo lectura: puede ver pero no modificar.</p>
    <div class="modal-actions"><button type="button" class="btn danger-ghost" data-x="del">Quitar del equipo</button><div><button type="button" class="btn" data-x="close">Cancelar</button> <button class="btn primary" type="submit">Guardar</button></div></div></form>`);
  w.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'close') closeModal(w);
    if (b.dataset.x === 'del' && await confirmBox(`«${m.name}» dejará el equipo y sus tareas quedarán sin asignar.`, 'Quitar')) {
      closeModal(w); removeMember(m.id); toast('Persona quitada');
    }
  });
  w.addEventListener('submit', (e) => {
    e.preventDefault();
    setMemberRole(m.id, new FormData(e.target).get('role'));
    closeModal(w); toast('Rol actualizado');
  });
}

// ---------------- INVITAR ----------------
export function openInvite(id) {
  const ws = () => getState().workspaces.find((x) => x.id === (id || getState().wsId)) || { id: getState().wsId, name: getState().workspace, code: getState().inviteCode, role: getState().myRole };
  const link = () => `${location.origin}${location.pathname}#/join/${ws().code}`;
  const w = openModal('');
  const root = modalBody(w);
  const render = () => {
    root.innerHTML = `<div class="modal-pad"><div class="tm-head tight"><h3>Invitar a ${esc(ws().name)}</h3><button class="icon-btn" data-x="close" aria-label="Cerrar">${icon('x')}</button></div>
      <p class="muted">Compartí este enlace. Quien lo abra, crea su cuenta (o inicia sesión) y entra directo al equipo.</p>
      <div class="copy-row"><input readonly value="${esc(link())}" aria-label="Enlace de invitación"><button class="btn primary" data-x="copy-link">${icon('check', 16)} Copiar</button></div>
      <div class="muted sm">O compartí solo el código: <b class="code">${esc(ws().code)}</b> <button class="btn ghost sm" data-x="copy-code">Copiar</button></div>
      ${ws().role === 'admin' ? `<div class="modal-actions"><button class="btn danger-ghost" data-x="regen">Generar enlace nuevo</button><span class="muted sm">El anterior dejará de funcionar.</span></div>` : ''}</div>`;
  };
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    const x = b.dataset.x;
    if (x === 'close') closeModal(w);
    else if (x === 'copy-link') { copyText(link()); markInvited(ws().id); }
    else if (x === 'copy-code') { copyText(ws().code); markInvited(ws().id); }
    else if (x === 'regen' && await confirmBox('El enlace actual dejará de funcionar para nuevas personas.', 'Generar nuevo')) { await regenInvite(ws().id); render(); toast('Enlace renovado'); }
  });
  render();
}

// ---------------- PALETA DE COMANDOS ----------------
export function openPalette(go) {
  const s = getState();
  const nav = [['Dashboard', '#/dashboard', 'home'], ['Tablero', '#/board', 'board'], ['Lista de tareas', '#/list', 'list'], ['Calendario', '#/calendar', 'calendar'], ['Equipo', '#/team', 'team'], ['Proyectos', '#/projects', 'folder'], ['Mis equipos', '#/teams', 'folder'], ['Mi perfil', '#/profile', 'team'], ['Ajustes', '#/settings', 'settings']]
    .map(([label, hash, ic]) => ({ label, hint: 'Ir a', ic, run: () => (location.hash = hash) }));
  const actions = [
    ...(canWrite() ? [
      { label: 'Nueva tarea', hint: 'Acción', ic: 'plus', run: () => openTask(null) },
      { label: 'Nuevo proyecto', hint: 'Acción', ic: 'folder', run: () => openProject(null) }] : []),
    { label: 'Invitar personas', hint: 'Acción', ic: 'team', run: () => openInvite() },
  ];
  const w = openModal(`<div class="palette"><div class="pal-in">${icon('search')}<input placeholder="Buscar tareas, ir a una vista, crear…" autocomplete="off"><kbd>Esc</kbd></div><ul class="pal-list"></ul></div>`);
  w.classList.add('top');
  const input = w.querySelector('input'), ul = w.querySelector('ul');
  let items = [], idx = 0;
  const paint = () => {
    const q = input.value.trim().toLowerCase();
    const tasks = q ? s.tasks.filter((t) => t.title.toLowerCase().includes(q)).slice(0, 6).map((t) => ({ label: t.title, hint: STATUSES.find((x) => x.id === t.status).name, ic: 'subtask', run: () => openTask(t.id) })) : [];
    items = [...tasks, ...[...actions, ...nav].filter((i) => !q || i.label.toLowerCase().includes(q))];
    idx = Math.min(idx, Math.max(0, items.length - 1));
    ul.innerHTML = items.map((i, n) => `<li class="${n === idx ? 'on' : ''}" data-n="${n}">${icon(i.ic, 16)}<span class="grow">${esc(i.label)}</span><small>${esc(i.hint)}</small></li>`).join('') || '<li class="muted">Sin resultados</li>';
  };
  const run = (n) => { const it = items[n]; if (!it) return; closeModal(w); it.run(); };
  input.addEventListener('input', () => { idx = 0; paint(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); idx = (idx + 1) % items.length; paint(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); idx = (idx - 1 + items.length) % items.length; paint(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(idx); }
  });
  ul.addEventListener('click', (e) => { const li = e.target.closest('li[data-n]'); if (li) run(+li.dataset.n); });
  paint(); input.focus();
}

// ---------------- DÍA DEL CALENDARIO ----------------
export function openDay(key) {
  const ev = dayEvents(key, filtered());
  const title = new Date(key + 'T00:00').toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  const group = (k, label) => {
    const items = ev.filter((e) => e.k === k);
    return items.length ? `<div class="day-group"><div class="field-l">${label}</div><div class="day-list">${items.map(evChip).join('')}</div></div>` : '';
  };
  const w = openModal(`<div class="modal-pad"><div class="tm-head tight"><h3 class="cap">${esc(title)}</h3><button class="icon-btn" data-x="close" aria-label="Cerrar">${icon('x')}</button></div>
    ${group('due', 'Vencen')}${group('created', 'Creadas')}${group('done', 'Completadas')}
    ${ev.length ? '' : '<p class="muted">No hay nada para este día.</p>'}
    ${canWrite() ? `<div class="modal-actions"><span></span><button class="btn primary" data-x="new">${icon('plus', 16)} Nueva tarea para este día</button></div>` : ''}</div>`);
  w.addEventListener('click', (e) => {
    const b = e.target.closest('[data-x]');
    if (b?.dataset.x === 'close') closeModal(w);
    else if (b?.dataset.x === 'new') { closeModal(w); openTask(null, { due: key }); }
    else if (e.target.closest('.ev')) { const id = e.target.closest('.ev').dataset.id; closeModal(w); openTask(id); }
  });
}

// ---------------- ACCIONES DESTRUCTIVAS (piden contraseña) ----------------
function dangerModal({ title, text, phrase, cta, onConfirm }) {
  const w = openModal(`<form class="modal-pad danger-modal"><div class="danger-ic">${icon('alert', 26)}</div><h3>${esc(title)}</h3>
    <p class="muted">${text}</p>
    <label>Escribí <b class="code">${esc(phrase)}</b> para confirmar<input name="phrase" autocomplete="off" placeholder="${esc(phrase)}"></label>
    <label>Tu contraseña<input name="password" type="password" required autocomplete="current-password"></label>
    <p class="form-msg" data-msg></p>
    <div class="modal-actions"><span></span><div><button type="button" class="btn" data-x="close">Cancelar</button> <button class="btn danger" type="submit" disabled>${esc(cta)}</button></div></div></form>`);
  const form = w.querySelector('form'), btn = form.querySelector('[type=submit]');
  form.phrase.addEventListener('input', () => { btn.disabled = form.phrase.value.trim() !== phrase; });
  w.querySelector('[data-x=close]').onclick = () => closeModal(w);
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); if (form.phrase.value.trim() !== phrase) return;
    btn.disabled = true; btn.classList.add('loading');
    try { await reauth(form.password.value); await onConfirm(); closeModal(w); }
    catch (err) { form.querySelector('[data-msg]').textContent = err.message || 'No se pudo completar la acción'; btn.disabled = false; btn.classList.remove('loading'); }
  });
  setTimeout(() => form.phrase.focus(), 30);
}

export function openDeleteWorkspace(id) {
  const ws = getState().workspaces.find((x) => x.id === id); if (!ws) return;
  dangerModal({
    title: `Eliminar «${ws.name}»`, phrase: ws.name, cta: 'Eliminar equipo',
    text: `Se borrarán <b>para siempre</b> todos los proyectos, tareas y comentarios, y ${ws.count === 1 ? 'vas a perder el acceso' : `las ${ws.count} personas perderán el acceso`}. No se puede deshacer.`,
    onConfirm: async () => { await deleteWorkspace(id); toast('Equipo eliminado'); },
  });
}

export function openDeleteAccount() {
  dangerModal({
    title: 'Eliminar mi cuenta', phrase: 'ELIMINAR', cta: 'Eliminar cuenta',
    text: 'Tu cuenta y tu perfil se borrarán <b>para siempre</b>. Los equipos donde seas el único admin pasarán a otra persona, o se eliminarán si estás solo. No se puede deshacer.',
    onConfirm: async () => { await deleteAccount(document.querySelector('.danger-modal [name=password]').value); toast('Cuenta eliminada'); },
  });
}

// ---------------- ATAJOS ----------------
export function openShortcuts() {
  const rows = [['Ctrl', 'K', 'Buscar tareas o ir a cualquier sección'], ['N', '', 'Nueva tarea'], ['?', '', 'Mostrar esta ayuda'], ['Esc', '', 'Cerrar ventanas o cancelar un arrastre'], ['Enter', '', 'Crear la tarea escrita al pie de una columna'], ['Arrastrar', '', 'Mover tareas entre columnas (en celular: mantené pulsado)']];
  const w = openModal(`<div class="modal-pad"><div class="tm-head tight"><h3>Atajos de teclado</h3><button class="icon-btn" data-x="close" aria-label="Cerrar">${icon('x')}</button></div>
    <ul class="shortcuts">${rows.map(([a, b, d]) => `<li><span><kbd>${a}</kbd>${b ? ` <kbd>${b}</kbd>` : ''}</span><span class="muted">${d}</span></li>`).join('')}</ul></div>`);
  w.addEventListener('click', (e) => { if (e.target.closest('[data-x=close]')) closeModal(w); });
}
