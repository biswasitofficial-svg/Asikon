-- Encrypted per-user BYOK credentials. Plain API keys never enter Postgres.
create table if not exists asikon_private.user_ai_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null check (provider in ('gemini','openai','groq')),
  model text not null check (length(model) between 1 and 120),
  ciphertext text not null,
  iv text not null,
  key_version integer not null default 1,
  updated_at timestamptz not null default now()
);
revoke all on asikon_private.user_ai_credentials from public, anon, authenticated;

create or replace function public.asikon_save_ai_credential(
  p_provider text,p_model text,p_ciphertext text,p_iv text
) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_provider not in ('gemini','openai','groq') or length(p_model) not between 1 and 120
   or length(p_ciphertext) not between 1 and 12000 or length(p_iv) not between 1 and 100 then
   raise exception 'Invalid AI credential';
 end if;
 insert into asikon_private.user_ai_credentials(user_id,provider,model,ciphertext,iv)
 values(auth.uid(),p_provider,p_model,p_ciphertext,p_iv)
 on conflict(user_id) do update set provider=excluded.provider,model=excluded.model,
 ciphertext=excluded.ciphertext,iv=excluded.iv,key_version=1,updated_at=now();
 return jsonb_build_object('saved',true,'provider',p_provider,'model',p_model);
end $$;
create or replace function public.asikon_get_ai_credential()
returns jsonb language sql stable security definer set search_path='' as $$
 select case when auth.uid() is null then null else
  (select jsonb_build_object('provider',provider,'model',model,'ciphertext',ciphertext,'iv',iv,'key_version',key_version,'updated_at',updated_at)
   from asikon_private.user_ai_credentials where user_id=auth.uid()) end;
$$;
create or replace function public.asikon_delete_ai_credential()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 delete from asikon_private.user_ai_credentials where user_id=auth.uid();
 return jsonb_build_object('deleted',true);
end $$;
revoke all on function public.asikon_save_ai_credential(text,text,text,text) from public,anon;
revoke all on function public.asikon_get_ai_credential() from public,anon;
revoke all on function public.asikon_delete_ai_credential() from public,anon;
grant execute on function public.asikon_save_ai_credential(text,text,text,text) to authenticated;
grant execute on function public.asikon_get_ai_credential() to authenticated;
grant execute on function public.asikon_delete_ai_credential() to authenticated;
