-- Onboarding gets shorter: "And who would you like to meet?" and "What brings you to Circle?" are
-- no longer asked. Answers already given stay saved.
--
-- Without the first question, new people would have an empty preference, and matching treats an
-- empty preference as "wants no one", which would hide them from everyone. So an empty preference
-- now means "everyone", and that's the default. (Compatibility already scores a missing intent as 0.)

update public.onboarding_questions set active = false where key in ('interested_in', 'intent');

alter table public.profiles alter column interested_in set default '{everyone}';
update public.profiles set interested_in = '{everyone}' where coalesce(cardinality(interested_in), 0) = 0;

create or replace function private.wants(pref text[], g text)
returns boolean language sql immutable as $$
  select g is not null and (
    coalesce(cardinality(pref), 0) = 0
    or 'everyone' = any (pref)
    or (g = 'woman' and 'women' = any (pref))
    or (g = 'man' and 'men' = any (pref))
  )
$$;
