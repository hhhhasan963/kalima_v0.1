-- V0.61: حذف الطالب لحسابه بنفسه. يشترط جلسة أُنشئت برمز بريد خلال آخر 10 دقائق
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  if exists (select 1 from public.teachers where user_id = v_uid) then
    raise exception 'هذا حساب معلم ولا يُحذف من التطبيق';
  end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a
                  where a->>'method' in ('otp','magiclink')
                    and (a->>'timestamp')::bigint > extract(epoch from now()) - 600) then
    raise exception 'otp_required';
  end if;
  delete from public.quiz_attempts where user_id = v_uid;
  delete from public.question_stats where user_id = v_uid;
  delete from public.progress where user_id = v_uid;
  delete from auth.users where id = v_uid;
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
