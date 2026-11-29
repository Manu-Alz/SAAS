-- Cadence · migración 002: foto de perfil, protección del último admin y borrado de cuenta.
-- Ejecutar una sola vez en Supabase → SQL Editor (o vía migración).

-- 1) Foto de perfil
alter table public.profiles add column if not exists avatar_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create policy avatars_select_own on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_update_own on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 2) Un equipo nunca puede quedarse sin admin (salvo que se elimine el equipo entero)
create or replace function public.protect_last_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin'
     and (tg_op = 'DELETE' or new.role <> 'admin')
     and exists (select 1 from public.workspaces w where w.id = old.workspace_id)
     and not exists (select 1 from public.workspace_members m
                     where m.workspace_id = old.workspace_id and m.role = 'admin' and m.user_id <> old.user_id) then
    raise exception 'last_admin';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function public.protect_last_admin() from public, anon, authenticated;
drop trigger if exists protect_last_admin on public.workspace_members;
create trigger protect_last_admin before update or delete on public.workspace_members
  for each row execute function public.protect_last_admin();

-- 3) Borrar mi cuenta (traspasa o elimina equipos donde soy el único admin)
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare r record; me uuid := auth.uid();
begin
  if me is null then raise exception 'not authenticated'; end if;
  for r in select workspace_id from public.workspace_members where user_id = me and role = 'admin' loop
    if not exists (select 1 from public.workspace_members where workspace_id = r.workspace_id and role = 'admin' and user_id <> me) then
      if not exists (select 1 from public.workspace_members where workspace_id = r.workspace_id and user_id <> me) then
        delete from public.workspaces where id = r.workspace_id;
      else
        update public.workspace_members set role = 'admin'
        where workspace_id = r.workspace_id
          and user_id = (select user_id from public.workspace_members where workspace_id = r.workspace_id and user_id <> me order by joined_at limit 1);
      end if;
    end if;
  end loop;
  delete from auth.users where id = me;
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
