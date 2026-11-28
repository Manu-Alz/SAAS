// Modales: tarea, proyecto, miembro, paleta de comandos.
import { getState, mutate, me, member, project, taskById, STATUSES, PRIORITIES, ROLES, COLORS, uid, log, setStatus, nextOrder } from './store.js';
import { esc, icon, avatar, openModal, closeModal, modalBody, confirmBox, toast, timeAgo, labelChip } from './util.js';
import { swatches } from './views.js';

const opt = (list, sel, nameKey = 'name') => list.map((o) => `<option value="${o.id}" ${o.id === sel ? 'selected' : ''}>${esc(o[nameKey])}</option>`).join('');

// ---------------- TAREA ----------------
export function openTask(id, defaults = {}) {
  const s = getState();
  const existing = id ? taskById(id) : null;
  const draft = existing ? structuredClone(existing) : {
    id: null, projectId: defaults.projectId || s.projects[0]?.id, title: '', desc: '', status: defaults.status || 'todo',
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
        mutate((st) => { st.tasks = st.tasks.filter((t) => t.id !== existing.id); log(`eliminó «${existing.title}»`); });
        closeModal(w); toast('Tarea eliminada');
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
    mutate((st) => {
      if (existing) {
        const t = st.tasks.find((x) => x.id === existing.id);
        const newComments = draft.comments.length - t.comments.length;
        if (draft.status !== t.status) setStatus(t, draft.status);
        Object.assign(t, { title: draft.title.trim(), desc: draft.desc, priority: draft.priority, assignee: draft.assignee, projectId: draft.projectId, due: draft.due, labels: draft.labels, subtasks: draft.subtasks, comments: draft.comments });
        if (newComments > 0) log(`comentó en «${t.title}»`, t.id);
      } else {
        const t = { ...draft, id: uid(), title: draft.title.trim(), createdAt: new Date().toISOString(), completedAt: draft.status === 'done' ? new Date().toISOString() : null, order: nextOrder(draft.status) };
        st.tasks.push(t); log(`creó «${t.title}»`, t.id);
      }
    });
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
        mutate((st) => { st.projects = st.projects.filter((x) => x.id !== p.id); st.tasks = st.tasks.filter((t) => t.projectId !== p.id); log(`eliminó el proyecto «${p.name}»`); });
        closeModal(w); location.hash = '#/projects'; toast('Proyecto eliminado');
      }
    }
  });
  w.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target), data = { name: f.get('name').trim(), desc: f.get('desc').trim(), color: f.get('color') };
    if (!data.name) return;
    mutate((st) => {
      if (p) Object.assign(st.projects.find((x) => x.id === p.id), data);
      else { st.projects.push({ id: uid(), ...data }); log(`creó el proyecto «${data.name}»`); }
    });
    closeModal(w); toast(p ? 'Proyecto actualizado' : 'Proyecto creado');
  });
  setTimeout(() => w.querySelector('[name=name]').focus(), 30);
}

// ---------------- MIEMBRO ----------------
export function openMember(id) {
  const m = id ? member(id) : null;
  const w = openModal(`<form class="modal-pad">
    <h3>${m ? 'Editar persona' : 'Agregar persona'}</h3>
    <label>Nombre completo<input name="name" value="${esc(m?.name || '')}" required autocomplete="off"></label>
    <label>Email<input name="email" type="email" value="${esc(m?.email || '')}" required></label>
    <label>Rol<select name="role">${ROLES.map((r) => `<option ${m?.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
    <div class="modal-actions">${m && m.id !== me().id ? `<button type="button" class="btn danger-ghost" data-x="del">Quitar</button>` : '<span></span>'}<div><button type="button" class="btn" data-x="close">Cancelar</button> <button class="btn primary" type="submit">Guardar</button></div></div></form>`);
  w.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'close') closeModal(w);
    if (b.dataset.x === 'del' && await confirmBox(`«${m.name}» dejará el equipo y sus tareas quedarán sin asignar.`, 'Quitar')) {
      mutate((st) => { st.members = st.members.filter((x) => x.id !== m.id); st.tasks.forEach((t) => { if (t.assignee === m.id) t.assignee = null; }); });
      closeModal(w); toast('Persona quitada');
    }
  });
  w.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target), data = { name: f.get('name').trim(), email: f.get('email').trim(), role: f.get('role') };
    mutate((st) => {
      if (m) Object.assign(st.members.find((x) => x.id === m.id), data);
      else { st.members.push({ id: uid(), ...data, color: COLORS[st.members.length % COLORS.length] }); log(`agregó a ${data.name} al equipo`); }
    });
    closeModal(w); toast(m ? 'Cambios guardados' : 'Persona agregada');
  });
  setTimeout(() => w.querySelector('[name=name]').focus(), 30);
}

// ---------------- PALETA DE COMANDOS ----------------
export function openPalette(go) {
  const s = getState();
  const nav = [['Dashboard', '#/dashboard', 'home'], ['Tablero', '#/board', 'board'], ['Lista de tareas', '#/list', 'list'], ['Calendario', '#/calendar', 'calendar'], ['Equipo', '#/team', 'team'], ['Proyectos', '#/projects', 'folder'], ['Ajustes', '#/settings', 'settings']]
    .map(([label, hash, ic]) => ({ label, hint: 'Ir a', ic, run: () => (location.hash = hash) }));
  const actions = [
    { label: 'Nueva tarea', hint: 'Acción', ic: 'plus', run: () => openTask(null) },
    { label: 'Nuevo proyecto', hint: 'Acción', ic: 'folder', run: () => openProject(null) },
    { label: 'Agregar persona', hint: 'Acción', ic: 'team', run: () => openMember(null) },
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
