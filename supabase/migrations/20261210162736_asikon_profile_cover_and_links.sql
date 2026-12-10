alter table public.asikon_profiles
  add column cover_path text check (cover_path like (id::text || '/cover/%')),
  add column social_links jsonb not null default '{}'::jsonb
    check (jsonb_typeof(social_links) = 'object' and octet_length(social_links::text) <= 4096);
