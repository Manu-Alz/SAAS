# Cadence

Flujo de trabajo para equipos: tareas, tablero kanban, lista, calendario, dashboards, equipo y proyectos.
App 100 % estática (HTML + CSS + JS modular, sin build) pensada para **GitHub Pages**.

## Funciones
- **Dashboard** con KPIs, tareas completadas por día, estado global, carga por persona, progreso por proyecto y actividad.
- **Tablero kanban** con arrastrar y soltar, filtros y subtareas.
- **Lista** ordenable, **Calendario** mensual (clic en un día para crear una tarea con esa fecha).
- **Equipo** y **Proyectos** con métricas, notificaciones de vencimientos, modo claro/oscuro/sistema.
- Paleta de comandos (`Ctrl/⌘ + K`), atajo `N` para nueva tarea, diseño responsive.
- Exportar/importar respaldo JSON.

## Datos
Todo se guarda en `localStorage` del navegador (sin backend, sin cuentas reales). Para multiusuario real habría que
conectar un backend (p. ej. Supabase/Firebase) reemplazando `js/store.js`.

## Publicar en GitHub Pages
1. Subí estos archivos a la rama `main`.
2. En el repo: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**.
3. Abrí `https://<usuario>.github.io/<repo>/`.

## Desarrollo local
```
npx serve .
```
(los módulos ES requieren servir por HTTP, no abrir el archivo directo).
