-- Harden the student chat data boundary without changing or deleting existing conversations.
-- Sessions are directly manageable by their owner; messages are read-only to clients
-- and are written only through the authenticated tutor RPC workflow.
alter table public.asikon_conversation_sessions enable row level security;
alter table public.asikon_messages enable row level security;

revoke all on table public.asikon_conversation_sessions from public, anon;
revoke all on table public.asikon_messages from public, anon;
revoke insert, update, delete on table public.asikon_messages from authenticated;
grant select on table public.asikon_conversation_sessions, public.asikon_messages to authenticated;
grant insert, update, delete on table public.asikon_conversation_sessions to authenticated;

-- Replace the broad session write policy with explicit owner-scoped operations.
drop policy if exists write_own on public.asikon_conversation_sessions;
drop policy if exists chat_sessions_insert_own on public.asikon_conversation_sessions;
drop policy if exists chat_sessions_update_own on public.asikon_conversation_sessions;
drop policy if exists chat_sessions_delete_own on public.asikon_conversation_sessions;

create policy chat_sessions_insert_own
  on public.asikon_conversation_sessions for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy chat_sessions_update_own
  on public.asikon_conversation_sessions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy chat_sessions_delete_own
  on public.asikon_conversation_sessions for delete to authenticated
  using (user_id = (select auth.uid()));

-- Explicitly ensure message reads are owner-scoped. No client write policy is created.
drop policy if exists chat_messages_select_own on public.asikon_messages;
create policy chat_messages_select_own
  on public.asikon_messages for select to authenticated
  using (user_id = (select auth.uid()));

-- The save finalizer is security-definer; its own auth.uid()/service_role guard
-- is the authorization boundary. Keep direct execution unavailable to anon/public.
revoke all on function public.asikon_finish_ai_request(uuid,uuid,text,boolean) from public, anon;
grant execute on function public.asikon_finish_ai_request(uuid,uuid,text,boolean) to authenticated, service_role;

create index if not exists asikon_messages_owner_session_created
  on public.asikon_messages(user_id, session_id, created_at desc);
