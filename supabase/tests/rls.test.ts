// Testes de segurança do banco: aplicam as migrations reais num PostgreSQL embutido (PGlite)
// com um esquema `auth` mínimo que imita o do Supabase (auth.uid() e auth.jwt() lendo os
// claims da requisição), e tentam ler/gravar como anônimo, como outro usuário e como o dono.
// Desde 03/11/2026 o bunker entra só com senha: o segundo fator deixou de ser exigido. Não substituem os testes no Supabase real, mas exercitam as mesmas políticas.

import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { pacoteBloco1 } from '../../src/bunker/treino/importacao'
import { EXERCICIOS, FICHAS } from '../../src/bunker/treino/bloco1'

const DONO = '11111111-1111-4111-8111-111111111111'
const INTRUSO = '22222222-2222-4222-8222-222222222222'

const AUTH_SUPABASE_MINIMO = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  create table auth.users (id uuid primary key, email text, encrypted_password text, updated_at timestamptz);
  create table auth.sessions (
    id uuid primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    created_at timestamptz default now(),
    updated_at timestamptz default now(),
    refreshed_at timestamp,
    not_after timestamptz,
    user_agent text,
    ip inet
  );
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
  $$;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(auth.jwt() ->> 'sub', '')::uuid
  $$;
  grant execute on function auth.jwt() to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  -- Supabase concede tudo em public por padrão; as migrations precisam retirar o que não deve existir.
  alter default privileges in schema public grant all on tables to anon, authenticated;
`

let db: PGlite

async function como<T>(
  papel: 'anon' | 'authenticated',
  claims: Record<string, unknown>,
  fn: () => Promise<T>,
): Promise<T> {
  await db.exec(`reset role; select set_config('request.jwt.claims', '${JSON.stringify(claims)}', false);`)
  await db.exec(`set role ${papel};`)
  try {
    return await fn()
  } finally {
    await db.exec('reset role;')
  }
}

const SESSAO_ATUAL = '33333333-3333-4333-8333-333333333333'
const SESSAO_OUTRA = '44444444-4444-4444-8444-444444444444'
const SESSAO_INTRUSO = '55555555-5555-4555-8555-555555555555'

const dono2fa = { sub: DONO, role: 'authenticated', aal: 'aal2', session_id: SESSAO_ATUAL }
const donoSoSenha = { sub: DONO, role: 'authenticated', aal: 'aal1', session_id: SESSAO_ATUAL }
const intruso2fa = { sub: INTRUSO, role: 'authenticated', aal: 'aal2', session_id: SESSAO_INTRUSO }

const TABELAS = [
  'treino_exercicios',
  'treino_planos',
  'treino_fichas',
  'treino_itens',
  'treino_sessoes',
  'treino_series',
  'corpo_pesos',
  'corpo_metas',
  'diario_categorias',
  'diario_registros',
  'notas',
  'pacientes',
  'paciente_evolucoes',
  'paciente_arquivos',
  'cirurgias',
  'compromissos',
  'projeto_nos',
  'arquivos_pessoais',
  'rascunho_pacientes',
  'rascunho_evolucoes',
]

beforeAll(async () => {
  db = new PGlite()
  await db.exec(AUTH_SUPABASE_MINIMO)
  const pasta = join(import.meta.dirname, '..', 'migrations')
  for (const arquivo of readdirSync(pasta).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(pasta, arquivo), 'utf8'))
  }
  await db.exec(`
    insert into auth.users (id, email) values ('${DONO}', 'dono@exemplo.test'), ('${INTRUSO}', 'intruso@exemplo.test');
    insert into private.dono (user_id) values ('${DONO}');
    insert into auth.sessions (id, user_id, user_agent, ip) values
      ('${SESSAO_ATUAL}', '${DONO}', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari', '177.10.0.1'),
      ('${SESSAO_OUTRA}', '${DONO}', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/130.0', '177.10.0.2'),
      ('${SESSAO_INTRUSO}', '${INTRUSO}', 'curl/8.0', '10.0.0.9');
  `)
  // Um registro do dono, gravado com MFA.
  await como('authenticated', dono2fa, () =>
    db.exec(`
      insert into public.treino_exercicios (nome, grupo) values ('Supino reto com barra', 'Peitoral');
      insert into public.diario_registros (texto) values ('Registro fictício de teste');
      insert into public.corpo_pesos (kg) values (69);
    `),
  )
}, 60_000)

afterAll(async () => {
  await db?.close()
})

describe('RLS do bunker', () => {
  it('todas as tabelas do bunker têm RLS ligada e forçada', async () => {
    const r = await db.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      `select relname, relrowsecurity, relforcerowsecurity from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r'`,
    )
    const nomes = r.rows.map((x) => x.relname).sort()
    expect(nomes).toEqual([...TABELAS].sort())
    for (const t of r.rows) {
      expect(t.relrowsecurity, t.relname).toBe(true)
      expect(t.relforcerowsecurity, t.relname).toBe(true)
    }
  })

  it('o dono com MFA lê os próprios dados', async () => {
    const r = await como('authenticated', dono2fa, () => db.query('select nome from public.treino_exercicios'))
    expect(r.rows).toHaveLength(1)
  })

  it('anônimo não tem nem permissão de tabela', async () => {
    for (const t of TABELAS) {
      await expect(como('anon', { role: 'anon' }, () => db.query(`select * from public.${t}`)), t).rejects.toThrow(
        /permission denied/,
      )
    }
  })

  it('o dono entra só com senha (aal1): lê e grava', async () => {
    const r = await como('authenticated', donoSoSenha, () => db.query('select nome from public.treino_exercicios'))
    expect(r.rows).toHaveLength(1)
    await como('authenticated', donoSoSenha, () =>
      db.query(`insert into public.notas (titulo, conteudo) values ('Geral', 'anotação de teste')`),
    )
    const n = await como('authenticated', donoSoSenha, () => db.query('select conteudo from public.notas'))
    expect(n.rows).toHaveLength(1)
  })

  it('outro usuário com MFA, que não é o dono, não lê nada', async () => {
    for (const t of TABELAS) {
      const r = await como('authenticated', intruso2fa, () => db.query(`select * from public.${t}`))
      expect(r.rows, t).toHaveLength(0)
    }
  })

  it('outro usuário não consegue gravar registros em nome do dono nem em nome próprio', async () => {
    await expect(
      como('authenticated', intruso2fa, () =>
        db.query(`insert into public.corpo_pesos (user_id, kg, medido_em) values ('${DONO}', 70, '2026-01-01')`),
      ),
    ).rejects.toThrow(/row-level security/)
    await expect(
      como('authenticated', intruso2fa, () => db.query(`insert into public.corpo_pesos (kg) values (70)`)),
    ).rejects.toThrow(/row-level security/)
  })

  it('outro usuário não altera nem apaga dados do dono (afeta zero linhas)', async () => {
    const up = await como('authenticated', intruso2fa, () => db.query(`update public.corpo_pesos set kg = 1`))
    expect(up.affectedRows ?? 0).toBe(0)
    const del = await como('authenticated', intruso2fa, () => db.query(`delete from public.diario_registros`))
    expect(del.affectedRows ?? 0).toBe(0)
    const r = await como('authenticated', dono2fa, () => db.query<{ kg: string }>('select kg from public.corpo_pesos'))
    expect(Number(r.rows[0].kg)).toBe(69)
  })

  it('o dono não consegue transferir um registro para outro usuário', async () => {
    const r = como('authenticated', dono2fa, () =>
      db.query(`update public.diario_registros set user_id = '${INTRUSO}'`),
    )
    await expect(r).rejects.toThrow(/row-level security/)
  })

  it('a tabela de dono é inacessível pela API', async () => {
    await expect(
      como('authenticated', dono2fa, () => db.query('select * from private.dono')),
    ).rejects.toThrow(/permission denied/)
    await expect(
      como('authenticated', intruso2fa, () => db.query(`insert into private.dono (user_id) values ('${INTRUSO}')`)),
    ).rejects.toThrow(/permission denied/)
  })

  it('só pode existir um dono', async () => {
    await expect(db.query(`insert into private.dono (user_id) values ('${INTRUSO}')`)).rejects.toThrow(/duplicate key/)
  })

  it('importar o Bloco 1 grava o plano inteiro de uma vez', async () => {
    const pacote = JSON.stringify(pacoteBloco1()).replace(/'/g, "''")
    await como('authenticated', dono2fa, () => db.query(`select public.treino_importar_plano('${pacote}'::jsonb)`))
    const r = await como('authenticated', dono2fa, () =>
      db.query<{ fichas: number; itens: number; exercicios: number; metas: number }>(`
        select (select count(*)::int from public.treino_fichas) as fichas,
               (select count(*)::int from public.treino_itens) as itens,
               (select count(*)::int from public.treino_exercicios) as exercicios,
               (select count(*)::int from public.corpo_metas) as metas`),
    )
    expect(r.rows[0]).toEqual({
      fichas: 4,
      itens: FICHAS.reduce((s, f) => s + f.itens.length, 0),
      exercicios: EXERCICIOS.length,
      metas: 1,
    })
  })

  it('importar o plano como intruso é recusado', async () => {
    const pacote = JSON.stringify(pacoteBloco1()).replace(/'/g, "''")
    for (const claims of [intruso2fa]) {
      await expect(
        como('authenticated', claims, () => db.query(`select public.treino_importar_plano('${pacote}'::jsonb)`)),
      ).rejects.toThrow(/acesso negado/)
    }
    await expect(
      como('anon', { role: 'anon' }, () => db.query(`select public.treino_importar_plano('{}'::jsonb)`)),
    ).rejects.toThrow(/permission denied/)
  })

  it('a busca do diário funciona em português', async () => {
    const r = await como('authenticated', dono2fa, () =>
      db.query(`select id from public.diario_registros where busca @@ websearch_to_tsquery('portuguese', 'registros')`),
    )
    expect(r.rows).toHaveLength(1)
  })

  it('o dono cadastra paciente, evolução e imagem; o intruso não vê nem altera', async () => {
    await como('authenticated', donoSoSenha, () =>
      db.exec(`
        insert into public.pacientes (id, nome, nascimento, telefone)
          values ('66666666-6666-4666-8666-666666666666', 'Paciente Fictício', '1980-05-02', '41 99999-0000');
        insert into public.paciente_evolucoes (id, paciente_id, tipo, texto, hospital, cidade, codigo_atendimento)
          values ('77777777-7777-4777-8777-777777777777', '66666666-6666-4666-8666-666666666666', 'cirurgia', 'Placa volar',
                  'Hospital Fictício', 'Curitiba', 'A-123');
        insert into public.paciente_arquivos (paciente_id, evolucao_id, caminho)
          values ('66666666-6666-4666-8666-666666666666', '77777777-7777-4777-8777-777777777777', 'x/y/z.jpg');
      `),
    )
    const r = await como('authenticated', donoSoSenha, () =>
      db.query<{ n: number }>('select count(*)::int as n from public.paciente_arquivos'),
    )
    expect(r.rows[0].n).toBe(1)
    await como('authenticated', donoSoSenha, () =>
      db.exec(`
        insert into public.cirurgias (data, subarea, residencia, descricao) values ('2026-10-01', 'joelho', true, 'patela');
        insert into public.cirurgias (subarea, evolucao_id, paciente_id)
          values ('trauma', '77777777-7777-4777-8777-777777777777', '66666666-6666-4666-8666-666666666666');
      `),
    )
    const c = await como('authenticated', intruso2fa, () => db.query('select * from public.cirurgias'))
    expect(c.rows).toHaveLength(0)
    const up = await como('authenticated', intruso2fa, () => db.query(`update public.pacientes set nome = 'invadido'`))
    expect(up.affectedRows ?? 0).toBe(0)
    await expect(
      como('authenticated', intruso2fa, () =>
        db.query(`insert into public.paciente_evolucoes (paciente_id, texto) values ('66666666-6666-4666-8666-666666666666', 'x')`),
      ),
    ).rejects.toThrow(/row-level security/)
  })

  it('trocar a senha: intruso e anônimo são barrados antes de qualquer conferência', async () => {
    await expect(
      como('authenticated', intruso2fa, () => db.query(`select public.bunker_trocar_senha('x', '2000-01-01', 'senha-nova-longa')`)),
    ).rejects.toThrow(/acesso negado/)
    await expect(
      como('anon', { role: 'anon' }, () => db.query(`select public.bunker_trocar_senha('x', '2000-01-01', 'senha-nova-longa')`)),
    ).rejects.toThrow(/permission denied/)
  })

  it('trocar a senha: sem data de nascimento cadastrada, o dono é avisado; senha curta é recusada', async () => {
    await expect(
      como('authenticated', donoSoSenha, () => db.query(`select public.bunker_trocar_senha('x', '2000-01-01', 'curta')`)),
    ).rejects.toThrow(/pelo menos 8/)
    await expect(
      como('authenticated', donoSoSenha, () => db.query(`select public.bunker_trocar_senha('x', '2000-01-01', 'senha-nova-longa')`)),
    ).rejects.toThrow(/nascimento ainda não cadastrada/)
  })

  it('o dono vê só os próprios aparelhos e sabe qual é o atual', async () => {
    const r = await como('authenticated', donoSoSenha, () =>
      db.query<{ id: string; atual: boolean; navegador: string }>('select id, atual, navegador from public.bunker_aparelhos()'),
    )
    expect(r.rows.map((x) => x.id).sort()).toEqual([SESSAO_ATUAL, SESSAO_OUTRA].sort())
    expect(r.rows.find((x) => x.id === SESSAO_ATUAL)?.atual).toBe(true)
    expect(r.rows.find((x) => x.id === SESSAO_OUTRA)?.atual).toBe(false)
  })

  it('o intruso não vê aparelhos e não desconecta o dono', async () => {
    const r = await como('authenticated', intruso2fa, () => db.query('select * from public.bunker_aparelhos()'))
    expect(r.rows).toHaveLength(0)
    await expect(
      como('authenticated', intruso2fa, () => db.query(`select public.bunker_desconectar('${SESSAO_OUTRA}')`)),
    ).rejects.toThrow(/acesso negado/)
    await expect(como('anon', { role: 'anon' }, () => db.query('select * from public.bunker_aparelhos()'))).rejects.toThrow(
      /permission denied/,
    )
  })

  it('o dono desconecta outro aparelho', async () => {
    await como('authenticated', donoSoSenha, () => db.query(`select public.bunker_desconectar('${SESSAO_OUTRA}')`))
    const r = await db.query<{ id: string }>('select id from auth.sessions order by id')
    expect(r.rows.map((x) => x.id)).toEqual([SESSAO_ATUAL, SESSAO_INTRUSO])
  })
})
