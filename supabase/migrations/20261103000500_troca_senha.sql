-- Bunker · troca de senha protegida: exige a senha atual e a data de nascimento do dono.
--
-- A conferência acontece no banco (não só na tela). A data de nascimento NÃO fica no código:
-- o dono grava a própria data uma vez, no SQL Editor:
--   update private.dono set nascimento = 'AAAA-MM-DD';
-- Cinco erros em 15 minutos travam novas tentativas por um tempo.

alter table private.dono add column if not exists nascimento date;

create table if not exists private.tentativas_senha (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  quando timestamptz not null default now(),
  acertou boolean not null
);
revoke all on private.tentativas_senha from public, anon, authenticated;

create or replace function public.bunker_trocar_senha(senha_atual text, nascimento date, senha_nova text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := (select auth.uid());
  hash_atual text;
  nasc_certo date;
  erros int;
begin
  if not private.e_dono() then
    raise exception 'acesso negado' using errcode = '42501';
  end if;

  select count(*) into erros from private.tentativas_senha t
  where t.user_id = quem and not t.acertou and t.quando > now() - interval '15 minutes';
  if erros >= 5 then
    raise exception 'Muitas tentativas erradas. Espere 15 minutos.' using errcode = 'P0001';
  end if;

  if length(coalesce(senha_nova, '')) < 8 then
    raise exception 'A senha nova precisa de pelo menos 8 caracteres.' using errcode = 'P0001';
  end if;

  select u.encrypted_password into hash_atual from auth.users u where u.id = quem;
  select d.nascimento into nasc_certo from private.dono d where d.user_id = quem;

  if nasc_certo is null then
    raise exception 'Data de nascimento ainda não cadastrada no banco (veja o passo a passo).' using errcode = 'P0001';
  end if;

  if hash_atual is null
     or extensions.crypt(coalesce(senha_atual, ''), hash_atual) <> hash_atual
     or nascimento is distinct from nasc_certo then
    insert into private.tentativas_senha (user_id, acertou) values (quem, false);
    raise exception 'Senha atual ou data de nascimento não conferem.' using errcode = 'P0001';
  end if;

  update auth.users
  set encrypted_password = extensions.crypt(senha_nova, extensions.gen_salt('bf')),
      updated_at = now()
  where id = quem;
  insert into private.tentativas_senha (user_id, acertou) values (quem, true);
end
$$;

revoke all on function public.bunker_trocar_senha(text, date, text) from public, anon;
grant execute on function public.bunker_trocar_senha(text, date, text) to authenticated;
