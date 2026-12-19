-- Optional, self-reported setup context. Existing profile ownership policies apply.
-- Legacy onboarding and all existing classes, enrollment and tasks remain intact.
alter table public.asikon_profiles
  add column onboarding_progress text not null default '' check (char_length(onboarding_progress) <= 360),
  add column onboarding_goal text not null default '' check (char_length(onboarding_goal) <= 360);
