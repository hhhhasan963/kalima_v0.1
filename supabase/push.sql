-- رموز أجهزة الإشعارات. شغّله مرة واحدة في SQL Editor.
create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);
alter table public.push_tokens enable row level security;
drop policy if exists push_own_select on public.push_tokens;
create policy push_own_select on public.push_tokens for select to authenticated using (user_id = auth.uid());
drop policy if exists push_own_delete on public.push_tokens;
create policy push_own_delete on public.push_tokens for delete to authenticated using (user_id = auth.uid());

-- الجهاز المشترك: الرمز ينتقل إلى آخر من سجّل الدخول
create or replace function public.register_push_token(p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  insert into push_tokens (token, user_id) values (p_token, auth.uid())
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
end $$;
revoke all on function public.register_push_token(text) from public, anon;
grant execute on function public.register_push_token(text) to authenticated;
