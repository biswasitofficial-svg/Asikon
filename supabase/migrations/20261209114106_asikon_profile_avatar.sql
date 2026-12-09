alter table public.asikon_profiles
  add column if not exists avatar_path text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'asikon_profiles_avatar_path_owner'
      and conrelid = 'public.asikon_profiles'::regclass
  ) then
    alter table public.asikon_profiles
      add constraint asikon_profiles_avatar_path_owner
      check (
        avatar_path is null
        or avatar_path like (id::text || '/profile/%')
      );
  end if;
end
$$;

comment on column public.asikon_profiles.avatar_path is
  'Private Supabase Storage object path for the student profile picture.';
