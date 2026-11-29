// Estado en memoria + capa de datos Supabase (auth, RLS, realtime). Actualizaciones optimistas.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { toast, avatarBlob } from './util.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

export const STATUSES = [
  { id: 'todo', name: 'Por hacer', color: '#64748b' },
  { id: 'doing', name: 'En curso', color: '#3b82f6' },
  { id: 'review', name: 'En revisión', color: '#f59e0b' },
  { id: 'done', name: 'Hecho', color: '#10b981' },
];
export const PRIORITIES = [
  { id: 'low', name: 'Baja' }, { id: 'med', name: 'Media' }, { id: 'high', name: 'Alta' }, { id: 'urgent', name: 'Urgente' },
];
export const ROLES = [{ id: 'admin', name: 'Admin' }, { id: 'member', name: 'Miembro' }, { id: 'viewer', name: 'Solo lectura' }];
export const roleName = (id) => ROLES.find((r) => r.id === id)?.name || id;
export const COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#f59e0b', '#10b981', '#06b6d4', '#3b82f6'];
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2, 12));

const subs = new Set();
const state = {
  phase: 'boot', // boot | anon | recovery | loading | nows | ready | error
  user: null, profile: null, workspaces: [], wsId: null, workspace: '', inviteCode: '', myRole: 'member',
  members: [], projects: [], tasks: [], activity: [],
  theme: (() => { try { return localStorage.getItem('cadence.theme') || 'system'; } catch { return 'system'; } })(),
};
let channel = null;

export const getState = () => state;
export const subscribe = (fn) => (subs.add(fn), () => subs.delete(fn));
const notify = () => subs.forEach((f) => f());
const setPhase = (p) => { state.phase = p; notify(); };

export const me = () => state.members.find((m) => m.id === state.user?.id)
  || (state.user ? { id: state.user.id, name: state.profile?.name || state.user.email, email: state.user.email, color: state.profile?.color || COLORS[0], avatar: state.profile?.avatar_url || '', role: state.myRole } : null);
export const member = (id) => state.members.find((m) => m.id === id) || null;
export const project = (id) => state.projects.find((p) => p.id === id) || null;
export const taskById = (id) => state.tasks.find((t) => t.id === id) || null;
export const isAdmin = () => state.myRole === 'admin';
export const canWrite = () => state.myRole !== 'viewer';

export function setTheme(t) {
  state.theme = t;
  try { localStorage.setItem('cadence.theme', t); } catch { /* */ }
  notify();
}

// ---------- mapeos fila <-> cliente ----------
const rowToTask = (r) => ({
  id: r.id, projectId: r.project_id, title: r.title, desc: r.description || '', status: r.status, priority: r.priority,
  assignee: r.assignee, due: r.due || '', labels: r.labels || [], subtasks: r.subtasks || [], comments: r.comments || [],
  order: r.position ?? 0, createdAt: r.created_at, completedAt: r.completed_at,
});
const KEYMAP = { projectId: 'project_id', desc: 'description', order: 'position', completedAt: 'completed_at' };
function patchToRow(p) {
  const row = {};
  for (const [k, v] of Object.entries(p)) {
    if (k === 'id' || k === 'createdAt') continue;
    row[KEYMAP[k] || k] = k === 'due' ? (v || null) : v;
  }
  return row;
}
const rowToProject = (r) => ({ id: r.id, name: r.name, desc: r.description || '', color: r.color });
const rowToActivity = (r) => ({ id: r.id, by: r.user_id, text: r.text, taskId: r.task_id, at: r.created_at });

const fail = async (e, msg = 'No se pudo guardar el cambio') => {
  console.error(e);
  toast(e?.message?.includes('row-level security') ? 'No tenés permisos para hacer esto' : msg, 'err');
  if (state.wsId) await loadWorkspaceData(state.wsId, true);
};

// ---------- Auth ----------
export async function init() {
  sb.auth.onAuthStateChange((event, session) => {
    setTimeout(async () => {
      if (event === 'PASSWORD_RECOVERY') { state.user = session.user; setPhase('recovery'); return; }
      if (event === 'SIGNED_OUT') { clearData(); setPhase('anon'); return; }
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
        if (!session) { if (event === 'INITIAL_SESSION') setPhase('anon'); return; }
        if (state.user?.id === session.user.id && state.phase !== 'boot') return;
        if (state.phase === 'recovery') return;
        await bootUser(session.user);
      }
    }, 0);
  });
}

function clearData() {
  if (channel) sb.removeChannel(channel);
  channel = null;
  Object.assign(state, { user: null, profile: null, workspaces: [], wsId: null, workspace: '', inviteCode: '', members: [], projects: [], tasks: [], activity: [] });
}

export const retry = () => (state.user ? bootUser(state.user) : init());

async function bootUser(user) {
  try { await bootUserInner(user); }
  catch (e) { console.error(e); setPhase('error'); }
}

async function bootUserInner(user) {
  state.user = user; setPhase('loading');
  const { data: prof } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  state.profile = prof;
  const pending = sessionStorage.getItem('cadence.join');
  if (pending) { sessionStorage.removeItem('cadence.join'); await joinWorkspace(pending, true); }
  await loadWorkspaces();
  if (!state.workspaces.length) { setPhase('nows'); return; }
  const saved = localStorage.getItem('cadence.ws');
  await selectWorkspace(state.workspaces.find((w) => w.id === saved)?.id || state.workspaces[0].id);
}

export async function signUp(name, email, password) {
  const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin + location.pathname } });
  if (error) throw error;
  return { needsConfirm: !data.session };
}
export async function signIn(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
}
export const signOut = () => sb.auth.signOut();
export async function sendReset(email) {
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  if (error) throw error;
}
export async function setNewPassword(password) {
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw error;
  await bootUser(state.user);
}

// ---------- Workspaces ----------
async function loadWorkspaces() {
  const { data, error } = await sb.from('workspace_members').select('role, workspaces(id, name, invite_code)').eq('user_id', state.user.id);
  if (error) { console.error(error); toast('No se pudieron cargar tus equipos', 'err'); return; }
  const { data: all } = await sb.from('workspace_members').select('workspace_id');
  const count = {}; (all || []).forEach((r) => { count[r.workspace_id] = (count[r.workspace_id] || 0) + 1; });
  state.workspaces = data.filter((r) => r.workspaces).map((r) => ({ id: r.workspaces.id, name: r.workspaces.name, code: r.workspaces.invite_code, role: r.role, count: count[r.workspaces.id] || 1 }));
}

export async function selectWorkspace(id) {
  const w = state.workspaces.find((x) => x.id === id); if (!w) return;
  state.wsId = id; state.workspace = w.name; state.inviteCode = w.code; state.myRole = w.role;
  try { localStorage.setItem('cadence.ws', id); } catch { /* */ }
  setPhase('loading');
  await loadWorkspaceData(id);
  subscribeRealtime(id);
  setPhase('ready');
}

async function loadWorkspaceData(id, silent = false) {
  const [p, t, m, a] = await Promise.all([
    sb.from('projects').select('*').eq('workspace_id', id).order('created_at'),
    sb.from('tasks').select('*').eq('workspace_id', id),
    sb.from('workspace_members').select('user_id, role').eq('workspace_id', id),
    sb.from('activity').select('*').eq('workspace_id', id).order('created_at', { ascending: false }).limit(40),
  ]);
  if (id !== state.wsId) return;
  const ids = (m.data || []).map((x) => x.user_id);
  const { data: profs } = ids.length ? await sb.from('profiles').select('*').in('id', ids) : { data: [] };
  state.projects = (p.data || []).map(rowToProject);
  state.tasks = (t.data || []).map(rowToTask);
  state.activity = (a.data || []).map(rowToActivity);
  state.members = (m.data || []).map((x) => {
    const pr = (profs || []).find((y) => y.id === x.user_id) || {};
    return { id: x.user_id, role: x.role, name: pr.name || pr.email || 'Usuario', email: pr.email || '', color: pr.color || COLORS[0], avatar: pr.avatar_url || '' };
  });
  state.myRole = state.members.find((x) => x.id === state.user.id)?.role || state.myRole;
  if (silent) notify();
}

function subscribeRealtime(id) {
  if (channel) sb.removeChannel(channel);
  const f = `workspace_id=eq.${id}`;
  const upsert = (arr, item) => { const i = arr.findIndex((x) => x.id === item.id); if (i >= 0) arr[i] = item; else arr.push(item); };
  let reloadT;
  channel = sb.channel(`ws:${id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: f }, (p) => {
      if (p.eventType === 'DELETE') state.tasks = state.tasks.filter((t) => t.id !== p.old.id);
      else upsert(state.tasks, rowToTask(p.new));
      notify();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projects', filter: f }, (p) => {
      if (p.eventType === 'DELETE') { state.projects = state.projects.filter((x) => x.id !== p.old.id); state.tasks = state.tasks.filter((t) => t.projectId !== p.old.id); }
      else upsert(state.projects, rowToProject(p.new));
      notify();
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity', filter: f }, (p) => {
      if (!state.activity.some((a) => a.id === p.new.id)) { state.activity.unshift(rowToActivity(p.new)); state.activity.length = Math.min(state.activity.length, 40); notify(); }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'workspace_members', filter: f }, () => {
      clearTimeout(reloadT); reloadT = setTimeout(() => loadWorkspaceData(id, true), 300);
    })
    .subscribe();
}

export async function createWorkspace(name) {
  const { data, error } = await sb.rpc('create_workspace', { p_name: name });
  if (error) throw error;
  await loadWorkspaces(); await selectWorkspace(data);
}
export async function joinWorkspace(code, quiet = false) {
  const { data, error } = await sb.rpc('join_workspace', { p_code: code });
  if (error) {
    if (!quiet) throw new Error(error.message.includes('invalid_code') ? 'El código no es válido' : error.message);
    toast('El código de invitación no es válido', 'err'); return;
  }
  if (!quiet) { await loadWorkspaces(); await selectWorkspace(data); }
  else localStorage.setItem('cadence.ws', data);
}
export async function renameWorkspace(name, id = state.wsId) {
  const { error } = await sb.from('workspaces').update({ name }).eq('id', id);
  if (error) return fail(error);
  const w = state.workspaces.find((x) => x.id === id); if (w) w.name = name;
  if (id === state.wsId) state.workspace = name;
  notify();
}
// Vuelve a verificar la contraseña del usuario (operaciones sensibles).
export async function reauth(password) {
  const { error } = await sb.auth.signInWithPassword({ email: state.user.email, password });
  if (error) throw new Error('Contraseña incorrecta');
}
export async function deleteWorkspace(id = state.wsId) {
  const { error } = await sb.from('workspaces').delete().eq('id', id);
  if (error) throw error;
  if (id === state.wsId) { localStorage.removeItem('cadence.ws'); await bootUser(state.user); }
  else { await loadWorkspaces(); notify(); }
}
export async function leaveWorkspace(id = state.wsId) {
  const { error } = await sb.from('workspace_members').delete().eq('workspace_id', id).eq('user_id', state.user.id);
  if (error) throw new Error(error.message.includes('last_admin') ? 'Sos el único admin de este equipo. Nombrá a otra persona como admin antes de salir, o eliminá el equipo.' : error.message);
  if (id === state.wsId) { localStorage.removeItem('cadence.ws'); await bootUser(state.user); }
  else { await loadWorkspaces(); notify(); }
}
export async function regenInvite(id = state.wsId) {
  const { data, error } = await sb.rpc('regenerate_invite_code', { p_ws: id });
  if (error) return fail(error);
  const w = state.workspaces.find((x) => x.id === id); if (w) w.code = data;
  if (id === state.wsId) state.inviteCode = data;
  notify();
}

// ---------- Actividad ----------
export async function log(text, taskId = null) {
  const row = { id: uid(), workspace_id: state.wsId, user_id: state.user.id, text, task_id: taskId };
  state.activity.unshift({ id: row.id, by: row.user_id, text, taskId, at: new Date().toISOString() });
  state.activity.length = Math.min(state.activity.length, 40);
  await sb.from('activity').insert(row);
}

// ---------- Tareas ----------
export function nextOrder(status) {
  const o = state.tasks.filter((t) => t.status === status).map((t) => t.order ?? 0);
  return o.length ? Math.max(...o) + 1 : 0;
}

export async function createTask(d) {
  const t = {
    id: uid(), projectId: d.projectId, title: d.title, desc: d.desc || '', status: d.status || 'todo', priority: d.priority || 'med',
    assignee: d.assignee || null, due: d.due || '', labels: d.labels || [], subtasks: d.subtasks || [], comments: d.comments || [],
    order: nextOrder(d.status || 'todo'), createdAt: new Date().toISOString(), completedAt: d.status === 'done' ? new Date().toISOString() : null,
  };
  state.tasks.push(t); notify();
  const { error } = await sb.from('tasks').insert({ ...patchToRow(t), id: t.id, workspace_id: state.wsId, created_at: t.createdAt });
  if (error) return fail(error);
  log(`creó «${t.title}»`, t.id);
  return t;
}

export async function updateTask(id, patch, logText) {
  const t = taskById(id); if (!t) return;
  if (patch.status && patch.status !== t.status) {
    patch.completedAt = patch.status === 'done' ? new Date().toISOString() : null;
    logText = logText || (patch.status === 'done' ? `completó «${t.title}»` : `movió «${t.title}» a ${STATUSES.find((s) => s.id === patch.status).name}`);
  }
  Object.assign(t, patch); notify();
  const { error } = await sb.from('tasks').update(patchToRow(patch)).eq('id', id);
  if (error) return fail(error);
  if (logText) log(logText, id);
}

export async function moveTask(id, status, orderedIds) {
  const t = taskById(id); if (!t) return;
  const changedStatus = t.status !== status;
  const updates = [];
  orderedIds.forEach((tid, i) => {
    const x = taskById(tid); if (!x) return;
    if (tid === id && changedStatus) { x.status = status; x.completedAt = status === 'done' ? new Date().toISOString() : null; updates.push([tid, { status, completed_at: x.completedAt, position: i }]); x.order = i; }
    else if (x.order !== i) { x.order = i; updates.push([tid, { position: i }]); }
  });
  notify();
  const res = await Promise.all(updates.map(([tid, row]) => sb.from('tasks').update(row).eq('id', tid)));
  const bad = res.find((r) => r.error); if (bad) return fail(bad.error);
  if (changedStatus) log(status === 'done' ? `completó «${t.title}»` : `movió «${t.title}» a ${STATUSES.find((s) => s.id === status).name}`, id);
}

export async function deleteTask(id) {
  const t = taskById(id); if (!t) return;
  state.tasks = state.tasks.filter((x) => x.id !== id); notify();
  const { error } = await sb.from('tasks').delete().eq('id', id);
  if (error) return fail(error);
  log(`eliminó «${t.title}»`);
}

// ---------- Proyectos ----------
export async function createProject(d) {
  const p = { id: uid(), name: d.name, desc: d.desc || '', color: d.color };
  state.projects.push(p); notify();
  const { error } = await sb.from('projects').insert({ id: p.id, workspace_id: state.wsId, name: p.name, description: p.desc, color: p.color });
  if (error) return fail(error);
  log(`creó el proyecto «${p.name}»`); return p;
}
export async function updateProject(id, d) {
  const p = project(id); if (!p) return;
  Object.assign(p, d); notify();
  const { error } = await sb.from('projects').update({ name: p.name, description: p.desc, color: p.color }).eq('id', id);
  if (error) return fail(error);
}
export async function deleteProject(id) {
  const p = project(id); if (!p) return;
  state.projects = state.projects.filter((x) => x.id !== id); state.tasks = state.tasks.filter((t) => t.projectId !== id); notify();
  const { error } = await sb.from('projects').delete().eq('id', id);
  if (error) return fail(error);
  log(`eliminó el proyecto «${p.name}»`);
}

// ---------- Equipo / perfil ----------
export async function setMemberRole(userId, role) {
  const m = member(userId); if (!m) return;
  m.role = role; notify();
  const { error } = await sb.from('workspace_members').update({ role }).eq('workspace_id', state.wsId).eq('user_id', userId);
  if (error) { if (error.message.includes('last_admin')) toast('El equipo necesita al menos un admin', 'err'); return fail(error, 'No se pudo cambiar el rol'); }
}
export async function removeMember(userId) {
  if (userId !== state.user.id) await sb.from('tasks').update({ assignee: null }).eq('workspace_id', state.wsId).eq('assignee', userId);
  const { error } = await sb.from('workspace_members').delete().eq('workspace_id', state.wsId).eq('user_id', userId);
  if (error) return error.message.includes('last_admin') ? toast('No se puede quitar al único admin', 'err') : fail(error);
  if (userId === state.user.id) { localStorage.removeItem('cadence.ws'); await bootUser(state.user); return; }
  state.members = state.members.filter((m) => m.id !== userId);
  state.tasks.forEach((t) => { if (t.assignee === userId) t.assignee = null; });
  notify();
}
export async function updateProfile(patch) {
  const { error } = await sb.from('profiles').update(patch).eq('id', state.user.id);
  if (error) throw error;
  Object.assign(state.profile || (state.profile = {}), patch);
  const m = state.members.find((x) => x.id === state.user.id);
  if (m) { if (patch.name) m.name = patch.name; if (patch.color) m.color = patch.color; if ('avatar_url' in patch) m.avatar = patch.avatar_url || ''; }
  notify();
}
export async function uploadAvatar(file) {
  const blob = await avatarBlob(file, 256);
  const path = `${state.user.id}/avatar.jpg`;
  const { error } = await sb.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' });
  if (error) throw new Error(/bucket|not found/i.test(error.message) ? 'El almacenamiento de fotos todavía no está configurado.' : error.message);
  const { data } = sb.storage.from('avatars').getPublicUrl(path);
  await updateProfile({ avatar_url: `${data.publicUrl}?v=${Date.now()}` });
}
export async function removeAvatar() {
  await sb.storage.from('avatars').remove([`${state.user.id}/avatar.jpg`]);
  await updateProfile({ avatar_url: null });
}
export async function changePassword(current, next) {
  await reauth(current);
  const { error } = await sb.auth.updateUser({ password: next });
  if (error) throw error;
}
export async function deleteAccount(password) {
  await reauth(password);
  await sb.storage.from('avatars').remove([`${state.user.id}/avatar.jpg`]);
  const { error } = await sb.rpc('delete_my_account');
  if (error) throw new Error(error.message.includes('function') ? 'Falta aplicar la migración de la base de datos.' : error.message);
  await sb.auth.signOut();
}

// ---------- Subtareas rápidas (sin abrir el editor) ----------
export function toggleSubtask(id, i, done) {
  const t = taskById(id); if (!t || !t.subtasks[i]) return;
  return updateTask(id, { subtasks: t.subtasks.map((x, k) => (k === i ? { ...x, done } : x)) });
}
export function addSubtask(id, text) {
  const t = taskById(id); if (!t) return;
  return updateTask(id, { subtasks: [...t.subtasks, { id: uid(), t: text, done: false }] });
}

// ---------- Onboarding ----------
export const isInvited = () => { try { return !!localStorage.getItem('cadence.invited.' + state.wsId); } catch { return false; } };
export function markInvited(id = state.wsId) { try { localStorage.setItem('cadence.invited.' + id, '1'); } catch { /* */ } notify(); }
