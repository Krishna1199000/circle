-- Fix: saving any onboarding answer failed with "column reference value is ambiguous".
-- jsonb_array_elements*() return a column named "value", the same as this function's parameter, and
-- PL/pgSQL plans the whole IF condition even when its branch doesn't apply. Same logic as migration 0002,
-- with the parameter taking precedence on name clashes.

create or replace function private.save_answer_base(question_key text, value jsonb)
returns void language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare
  me uuid := auth.uid();
  q public.onboarding_questions;
  field text;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select * into q from public.onboarding_questions where key = question_key and active;
  if q.id is null then raise exception 'unknown_question'; end if;

  -- Shape validation
  if q.type in ('text', 'date', 'single') and jsonb_typeof(value) <> 'string' then
    raise exception 'invalid_answer';
  elsif q.type = 'multi' and (jsonb_typeof(value) <> 'array' or jsonb_array_length(value) = 0) then
    raise exception 'invalid_answer';
  elsif q.type = 'slider' and jsonb_typeof(value) <> 'number' then
    raise exception 'invalid_answer';
  end if;

  -- Text answers are required unless the question is marked optional (e.g. Instagram)
  if q.type = 'text' and char_length(trim(value #>> '{}')) = 0
     and coalesce((q.meta->>'optional')::boolean, false) = false then
    raise exception 'invalid_answer';
  end if;

  -- Instagram: plain username, normalised ("@Name" → "name"). Empty means "skipped".
  if q.meta->>'profile_field' = 'instagram_handle' then
    value := to_jsonb(lower(regexp_replace(trim(value #>> '{}'), '^@', '')));
    if value #>> '{}' <> '' and value #>> '{}' !~ '^[a-z0-9._]{1,30}$' then
      raise exception 'invalid_handle';
    end if;
  end if;

  if q.type = 'single' and not exists (
    select 1 from jsonb_array_elements(q.options) o where o->>'value' = value #>> '{}'
  ) then
    raise exception 'invalid_answer';
  end if;

  if q.type = 'multi' and exists (
    select 1 from jsonb_array_elements_text(value) v
    where not exists (select 1 from jsonb_array_elements(q.options) o where o->>'value' = v)
  ) then
    raise exception 'invalid_answer';
  end if;

  if q.type = 'slider' and (
    (value)::text::numeric < coalesce((q.meta->>'min')::numeric, 1)
    or (value)::text::numeric > coalesce((q.meta->>'max')::numeric, 5)
  ) then
    raise exception 'invalid_answer';
  end if;

  -- Mirror into profile columns where the question maps to one
  field := q.meta->>'profile_field';
  if field = 'first_name' then
    update public.profiles set first_name = trim(value #>> '{}') where id = me;
  elsif field = 'full_name' then
    update public.profiles set full_name = trim(value #>> '{}') where id = me;
  elsif field = 'city' then
    update public.profiles set city = trim(value #>> '{}') where id = me;
  elsif field = 'dob' then
    update public.profiles set dob = (value #>> '{}')::date where id = me;  -- 18+ trigger fires here
  elsif field = 'gender' then
    update public.profiles set gender = value #>> '{}' where id = me;
  elsif field = 'interested_in' then
    update public.profiles set interested_in = array(select jsonb_array_elements_text(value)) where id = me;
  elsif field = 'instagram_handle' then
    update public.profiles set instagram_handle = nullif(value #>> '{}', '') where id = me;
  end if;

  insert into public.user_answers (user_id, question_id, answer, updated_at)
  values (me, q.id, value, now())
  on conflict (user_id, question_id) do update set answer = excluded.answer, updated_at = now();
end $$;

revoke all on function private.save_answer_base(text, jsonb) from public, anon, authenticated;
