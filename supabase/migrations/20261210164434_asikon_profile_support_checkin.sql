alter table public.asikon_profiles
  add column support_checkin jsonb
  check (
    support_checkin is null or (
      jsonb_typeof(support_checkin) = 'object'
      and octet_length(support_checkin::text) <= 1024
    )
  );
