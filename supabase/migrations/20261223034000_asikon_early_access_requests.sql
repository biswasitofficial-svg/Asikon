begin;
create table public.asikon_early_access_requests(
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 email text not null check (char_length(email) between 5 and 254 and email = lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
 mobile text not null check (mobile ~ '^([+])?[0-9]{8,15}$'),
 whatsapp text check (whatsapp is null or whatsapp ~ '^([+])?[0-9]{8,15}$'),
 consent boolean not null check (consent),
 status text not null default 'pending' check (status in ('pending','approved','declined'))
);
alter table public.asikon_early_access_requests enable row level security;
revoke all on public.asikon_early_access_requests from public,anon,authenticated;
grant insert(email,mobile,whatsapp,consent) on public.asikon_early_access_requests to anon,authenticated;
create policy request_submission_only on public.asikon_early_access_requests for insert to anon,authenticated
with check (consent and status = 'pending');
-- No SELECT, UPDATE or DELETE grants/policies for public clients.
grant all on public.asikon_early_access_requests to service_role;
comment on table public.asikon_early_access_requests is 'Private contact details for consented manual early-access requests only. Not research data.';
commit;
