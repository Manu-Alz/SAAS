// Estado + persistencia (localStorage). Sin backend: todo vive en el navegador.
import { iso, addDays } from './util.js';

const KEY = 'cadence.v1';
const subs = new Set();
let state = blank();

export const STATUSES = [
  { id: 'todo', name: 'Por hacer', color: '#64748b' },
  { id: 'doing', name: 'En curso', color: '#3b82f6' },
  { id: 'review', name: 'En revisión', color: '#f59e0b' },
  { id: 'done', name: 'Hecho', color: '#10b981' },
];
export const PRIORITIES = [
  { id: 'low', name: 'Baja' },
  { id: 'med', name: 'Media' },
  { id: 'high', name: 'Alta' },
  { id: 'urgent', name: 'Urgente' },
];
export const ROLES = ['Admin', 'Miembro', 'Invitado'];
export const COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#f59e0b', '#10b981', '#06b6d4', '#3b82f6'];

export const uid = () => Math.random().toString(36).slice(2, 10);
function blank() {
  return { meId: null, workspace: '', theme: 'system', members: [], projects: [], tasks: [], activity: [] };
}

export const getState = () => state;
export const me = () => state.members.find((m) => m.id === state.meId) || null;
export const member = (id) => state.members.find((m) => m.id === id) || null;
export const project = (id) => state.projects.find((p) => p.id === id) || null;
export const taskById = (id) => state.tasks.find((t) => t.id === id) || null;
export const subscribe = (fn) => (subs.add(fn), () => subs.delete(fn));

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = { ...blank(), ...JSON.parse(raw) };
  } catch (e) { state = blank(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* cuota/privado */ }
}
export function mutate(fn) { fn(state); save(); subs.forEach((f) => f()); }
export function replaceState(next) { state = { ...blank(), ...next }; save(); subs.forEach((f) => f()); }
export function resetAll() { state = blank(); save(); subs.forEach((f) => f()); }

export function log(text, taskId = null) {
  state.activity.unshift({ id: uid(), by: state.meId, text, taskId, at: new Date().toISOString() });
  state.activity.length = Math.min(state.activity.length, 120);
}

export function setStatus(task, status) {
  if (task.status === status) return;
  const was = task.status;
  task.status = status;
  task.completedAt = status === 'done' ? new Date().toISOString() : null;
  const name = STATUSES.find((s) => s.id === status).name;
  log(status === 'done' ? `completó «${task.title}»` : `movió «${task.title}» a ${name}`, task.id);
  return was;
}

export function nextOrder(status) {
  const o = state.tasks.filter((t) => t.status === status).map((t) => t.order ?? 0);
  return o.length ? Math.max(...o) + 1 : 0;
}

// ---------- Alta de workspace ----------
export function createWorkspace({ name, email, workspace, demo }) {
  state = blank();
  state.workspace = workspace || 'Mi equipo';
  const owner = { id: uid(), name, email, role: 'Admin', color: COLORS[0] };
  state.members.push(owner);
  state.meId = owner.id;
  if (demo) seedDemo(owner);
  else {
    state.projects.push({ id: uid(), name: 'Mi primer proyecto', color: COLORS[1], desc: 'Empezá creando tareas.' });
  }
  save(); subs.forEach((f) => f());
}

function seedDemo(owner) {
  const people = [
    ['Lucía Fernández', 'lucia@ejemplo.com', 'Admin', COLORS[2]],
    ['Mateo Silva', 'mateo@ejemplo.com', 'Miembro', COLORS[5]],
    ['Valentina Cruz', 'vale@ejemplo.com', 'Miembro', COLORS[4]],
    ['Diego Ramos', 'diego@ejemplo.com', 'Miembro', COLORS[6]],
  ].map(([name, email, role, color]) => ({ id: uid(), name, email, role, color }));
  const team = [owner, ...people];
  state.members.push(...people);

  const P = [
    { id: uid(), name: 'Lanzamiento web', color: COLORS[0], desc: 'Nuevo sitio y campaña de lanzamiento.' },
    { id: uid(), name: 'App móvil', color: COLORS[5], desc: 'Versión 2.0 de la aplicación.' },
    { id: uid(), name: 'Operaciones', color: COLORS[4], desc: 'Procesos internos y soporte.' },
  ];
  state.projects.push(...P);

  const T = (p, title, status, priority, who, due, labels, subs, doneAgo, desc = '') => {
    const t = {
      id: uid(), projectId: P[p].id, title, desc, status, priority,
      assignee: who === null ? null : team[who].id,
      due: due === null ? '' : iso(addDays(due)),
      labels, subtasks: subs.map(([t, d]) => ({ id: uid(), t, done: d })),
      comments: [], createdAt: new Date(Date.now() - 864e5 * 9).toISOString(),
      completedAt: null, order: state.tasks.filter((x) => x.status === status).length,
    };
    if (status === 'done') t.completedAt = new Date(Date.now() - 864e5 * (doneAgo ?? 1)).toISOString();
    state.tasks.push(t);
    return t;
  };

  T(0, 'Definir arquitectura de la información', 'done', 'high', 1, -5, ['UX'], [['Mapa del sitio', true], ['Wireframes', true]], 5);
  T(0, 'Diseñar landing principal', 'done', 'high', 2, -3, ['Diseño'], [], 3);
  T(0, 'Redactar textos del home', 'review', 'med', 3, 1, ['Contenido'], [['Borrador', true], ['Revisión legal', false]], null, 'Tono cercano y directo. Máximo 120 palabras por sección.');
  T(0, 'Implementar formulario de contacto', 'doing', 'high', 0, 2, ['Dev'], [['Validaciones', true], ['Envío por email', false], ['Antispam', false]]);
  T(0, 'Configurar analítica y eventos', 'doing', 'med', 4, 4, ['Dev', 'Datos'], []);
  T(0, 'Campaña de email de lanzamiento', 'todo', 'urgent', 3, -1, ['Marketing'], [['Segmentar lista', false], ['Diseñar plantilla', false]]);
  T(0, 'Optimizar rendimiento (Lighthouse > 90)', 'todo', 'med', 1, 8, ['Dev'], []);

  T(1, 'Rediseño del onboarding', 'doing', 'high', 2, 3, ['UX', 'Diseño'], [['Investigación', true], ['Prototipo', false]]);
  T(1, 'Notificaciones push', 'todo', 'med', 1, 10, ['Dev'], []);
  T(1, 'Corregir crash en Android 12', 'review', 'urgent', 4, 0, ['Bug'], [['Reproducir', true], ['Parche', true], ['QA', false]]);
  T(1, 'Modo oscuro', 'done', 'low', 0, -6, ['Diseño'], [], 2);
  T(1, 'Pruebas de usabilidad (5 usuarios)', 'todo', 'med', null, 12, ['UX'], []);

  T(2, 'Renovar contrato de hosting', 'todo', 'high', 0, 5, ['Admin'], []);
  T(2, 'Documentar proceso de soporte', 'doing', 'low', 3, 6, ['Docs'], [['Flujo de tickets', true], ['SLA', false]]);
  T(2, 'Auditoría de accesos', 'done', 'med', 4, -2, ['Seguridad'], [], 1);
  T(2, 'Plan de capacitación Q1', 'done', 'low', 2, -4, ['RRHH'], [], 4);

  log('creó el espacio de trabajo');
}
