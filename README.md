# Cadence

Flujo de trabajo para equipos: tareas, tablero kanban, lista, calendario, dashboards, equipos y proyectos.
Frontend 100 % estático (HTML + CSS + JS modular, sin build) publicado en **GitHub Pages**, con backend en **Supabase**
(Auth, Postgres con RLS, Realtime y Storage).

## Funciones
- **Dashboard** con KPIs, gráficos, carga por persona, actividad y guía de primeros pasos.
- **Tablero kanban** con arrastre (mouse y táctil), añadir rápido, subtareas en la tarjeta y filtro «Mis tareas».
- **Lista** ordenable y **Calendario** con vencimientos, creadas y completadas.
- **Equipos**: crear, unirse con enlace/código, cambiar entre equipos, renombrar, salir y eliminar (con contraseña).
- **Perfil**: foto, nombre, color, cambio de contraseña y eliminación de cuenta.
- **Video promocional** (`promo.html`, animación de 40 s en HTML) con botón «Ver el video» en la portada.
- Roles (admin, miembro, solo lectura), tiempo real entre usuarios, modo claro/oscuro, atajos (`Ctrl+K`, `N`, `?`).

## Estructura
```
index.html, 404.html
css/        estilos (styles → v2 → v3 → v4)
js/         app.js (UI y eventos) · store.js (datos/Supabase) · views.js · modals.js · util.js · config.js
supabase/   migraciones SQL adicionales
```

## Backend (Supabase)
- `js/config.js` guarda la URL y la clave **publicable** (segura de exponer; la protección real es RLS).
- Esquema inicial: tablas `profiles`, `workspaces`, `workspace_members`, `projects`, `tasks`, `activity`, funciones
  `create_workspace`, `join_workspace`, `regenerate_invite_code` y políticas RLS por equipo.
- **`supabase/002_perfil_equipos.sql`**: foto de perfil (bucket `avatars`), protección del último admin y borrado de cuenta.
  Hay que ejecutarlo una vez en *SQL Editor*.
- En *Authentication → URL Configuration* poné la URL de Pages como *Site URL* y en *Redirect URLs*.
- En *Authentication → Providers → Email* decidí si exigir confirmación de email (el correo gratuito de Supabase tiene
  un límite bajo de envíos por hora; para producción configurá un SMTP propio).

## Publicar
*Settings → Pages → Deploy from a branch → `main` / `(root)`*.

## Desarrollo local
Servir la carpeta por HTTP (los módulos ES no funcionan con `file://`), por ejemplo `npx serve .`
