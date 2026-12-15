import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  dbAdmin, json, erro, ipHash, limitar, protegerEscrita, corpo,
  texto, inteiro, dinheiro, booleano, uuid, Invalido, falhaInterna, celularBR, dataISO,
} from './_lib/core.js';
import {
  configWhats, validarUrlServidor, statusWhats, conectarWhats, desconectarWhats, enviarWhats, montarMensagem,
} from './_lib/whatsapp.js';

const COOKIE = '__Host-lm_sid';
const SESSAO_HORAS = 8;
// Hash fixo usado quando o usuário não existe, para o tempo de resposta não revelar isso.
const HASH_FALSO = '$2b$12$n2j7rL.ZoFXss/3Flfr78uUHuB/4B4Ea7q5lp1qdbxPhbFtkgp5km';

const CONFIG_EDITAVEL = {
  whatsapp: { max: 13, rotulo: 'WhatsApp' },
  instagram: { max: 60, rotulo: 'Instagram' },
  endereco: { max: 200, rotulo: 'Endereço' },
  horario: { max: 400, rotulo: 'Horário de atendimento', multilinha: true },
  cnpj: { max: 20, rotulo: 'CNPJ' },
  robo_nome: { max: 30, rotulo: 'Nome do robô' },
  robo_saudacao: { max: 600, rotulo: 'Mensagem de boas-vindas', multilinha: true },
  robo_fallback: { max: 600, rotulo: 'Resposta quando não entender', multilinha: true },
  pix_chave: { max: 77, rotulo: 'Chave Pix' },
  pix_nome: { max: 25, rotulo: 'Nome de quem recebe o Pix' },
  pix_cidade: { max: 15, rotulo: 'Cidade do Pix' },
  sinal_percentual: { max: 3, rotulo: 'Sinal (%)' },
  wa_mensagem: { max: 700, rotulo: 'Mensagem de confirmação', multilinha: true },
  wa_auto: { max: 5, rotulo: 'Envio automático' },
};
const CONFIG_PRIVADA = new Set(['wa_mensagem', 'wa_auto']);
const sem = (v) => String(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

function lerCookie(req, nome) {
  const raw = String(req.headers.cookie || '');
  for (const parte of raw.split(';')) {
    const i = parte.indexOf('=');
    if (i > -1 && parte.slice(0, i).trim() === nome) return parte.slice(i + 1).trim();
  }
  return null;
}

async function sessao(sql, req) {
  const token = lerCookie(req, COOKIE);
  if (!token || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const rows = await sql`
    select u.id, u.usuario, u.senha_padrao
    from sessoes s join admin_usuarios u on u.id = s.usuario_id
    where s.token_hash = ${sha(token)} and s.expira_em > now()`;
  return rows[0] || null;
}

function definirCookie(res, token, maxAge) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`
  );
}

/* ------------------------------------------------------------------ */

async function login(sql, req, res) {
  if (req.method !== 'POST') return erro(res, 405, 'Método não permitido.');
  const b = corpo(req);
  const usuario = texto(b.usuario, 'Usuário', 1, 40).toLowerCase();
  const senha = typeof b.senha === 'string' ? b.senha.slice(0, 200) : '';
  const ip = ipHash(req);

  const okIp = await limitar(sql, `login:ip:${ip}`, 8, 900);
  const okUser = await limitar(sql, `login:user:${sha(usuario)}`, 10, 900);
  if (!okIp || !okUser) {
    return erro(res, 429, 'Muitas tentativas de login. Espere 15 minutos e tente de novo.');
  }

  const rows = await sql`select id, senha_hash from admin_usuarios where usuario = ${usuario}`;
  const user = rows[0];
  const confere = await bcrypt.compare(senha, user ? user.senha_hash : HASH_FALSO);
  if (!user || !confere) return erro(res, 401, 'Usuário ou senha incorretos.');

  const token = crypto.randomBytes(32).toString('base64url');
  await sql`delete from sessoes where expira_em < now()`;
  await sql`
    insert into sessoes (token_hash, usuario_id, expira_em)
    values (${sha(token)}, ${user.id}, now() + make_interval(hours => ${SESSAO_HORAS}::int))`;
  definirCookie(res, token, SESSAO_HORAS * 3600);
  return json(res, 200, { ok: true });
}

async function logout(sql, req, res) {
  const token = lerCookie(req, COOKIE);
  if (token) await sql`delete from sessoes where token_hash = ${sha(token)}`;
  definirCookie(res, '', 0);
  return json(res, 200, { ok: true });
}

/* ------------------------------------------------------------------ */

function lerServico(b) {
  return {
    categoria: texto(b.categoria, 'Categoria', 1, 60),
    nome: texto(b.nome, 'Nome do serviço', 1, 100),
    descricao: texto(b.descricao, 'Descrição', 0, 400, { multilinha: true }),
    preco: dinheiro(b.preco, 'Preço à vista'),
    preco_credito: dinheiro(b.preco_credito, 'Preço no crédito'),
    pagamento_obs: texto(b.pagamento_obs, 'Observação de pagamento', 0, 120),
    a_partir: booleano(b.a_partir),
    duracao_min: inteiro(b.duracao_min, 'Duração (min)', 5, 720, { opcional: true }),
    ativo: b.ativo === undefined ? true : booleano(b.ativo),
    ordem: inteiro(b.ordem ?? 0, 'Ordem', 0, 9999),
  };
}

async function servicos(sql, req, res, q) {
  if (req.method === 'GET') {
    const rows = await sql`select * from servicos order by ordem, nome`;
    return json(res, 200, { servicos: rows.map((s) => ({ ...s, preco: s.preco === null ? null : Number(s.preco), preco_credito: s.preco_credito === null ? null : Number(s.preco_credito) })) });
  }
  if (req.method === 'POST') {
    const s = lerServico(corpo(req));
    const r = await sql`
      insert into servicos (categoria, nome, descricao, preco, preco_credito, pagamento_obs, a_partir, duracao_min, ativo, ordem)
      values (${s.categoria}, ${s.nome}, ${s.descricao}, ${s.preco}, ${s.preco_credito}, ${s.pagamento_obs}, ${s.a_partir}, ${s.duracao_min}, ${s.ativo}, ${s.ordem})
      returning id`;
    return json(res, 201, { ok: true, id: r[0].id });
  }
  if (req.method === 'PUT') {
    const b = corpo(req);
    const id = uuid(b.id);
    const s = lerServico(b);
    const r = await sql`
      update servicos set categoria=${s.categoria}, nome=${s.nome}, descricao=${s.descricao}, preco=${s.preco}, preco_credito=${s.preco_credito}, pagamento_obs=${s.pagamento_obs},
        a_partir=${s.a_partir}, duracao_min=${s.duracao_min}, ativo=${s.ativo}, ordem=${s.ordem}, atualizado_em=now()
      where id=${id} returning id`;
    if (!r.length) return erro(res, 404, 'Serviço não encontrado.');
    return json(res, 200, { ok: true });
  }
  if (req.method === 'DELETE') {
    const id = uuid(q.get('id'));
    await sql`delete from servicos where id=${id}`;
    return json(res, 200, { ok: true });
  }
  return erro(res, 405, 'Método não permitido.');
}

function lerResposta(b) {
  const palavras = texto(b.palavras, 'Palavras-chave', 0, 600)
    .split(',').map((p) => p.trim()).filter(Boolean).join(', ');
  return {
    titulo: texto(b.titulo, 'Pergunta / título', 1, 80),
    palavras,
    resposta: texto(b.resposta, 'Resposta', 1, 1200, { multilinha: true }),
    botao_rapido: booleano(b.botao_rapido),
    ativo: b.ativo === undefined ? true : booleano(b.ativo),
    ordem: inteiro(b.ordem ?? 0, 'Ordem', 0, 9999),
  };
}

async function robo(sql, req, res, q) {
  if (req.method === 'GET') {
    const rows = await sql`select * from robo_respostas order by ordem, titulo`;
    return json(res, 200, { respostas: rows });
  }
  if (req.method === 'POST') {
    const r0 = lerResposta(corpo(req));
    const r = await sql`
      insert into robo_respostas (titulo, palavras, resposta, botao_rapido, ativo, ordem)
      values (${r0.titulo}, ${r0.palavras}, ${r0.resposta}, ${r0.botao_rapido}, ${r0.ativo}, ${r0.ordem}) returning id`;
    return json(res, 201, { ok: true, id: r[0].id });
  }
  if (req.method === 'PUT') {
    const b = corpo(req);
    const id = uuid(b.id);
    const r0 = lerResposta(b);
    const r = await sql`
      update robo_respostas set titulo=${r0.titulo}, palavras=${r0.palavras}, resposta=${r0.resposta},
        botao_rapido=${r0.botao_rapido}, ativo=${r0.ativo}, ordem=${r0.ordem}, atualizado_em=now()
      where id=${id} returning id`;
    if (!r.length) return erro(res, 404, 'Resposta não encontrada.');
    return json(res, 200, { ok: true });
  }
  if (req.method === 'DELETE') {
    const id = uuid(q.get('id'));
    await sql`delete from robo_respostas where id=${id}`;
    return json(res, 200, { ok: true });
  }
  return erro(res, 405, 'Método não permitido.');
}

async function config(sql, req, res) {
  if (req.method === 'GET') {
    const rows = await sql`select chave, valor from config where chave not in ('wa_api_key', 'wa_api_url')`;
    return json(res, 200, { config: Object.fromEntries(rows.map((r) => [r.chave, r.valor])) });
  }
  if (req.method === 'PUT') {
    const b = corpo(req);
    const pares = [];
    for (const [chave, regra] of Object.entries(CONFIG_EDITAVEL)) {
      if (b[chave] === undefined) continue;
      let v = chave === 'wa_auto' ? String(booleano(b[chave])) : texto(String(b[chave]), regra.rotulo, 0, regra.max, { multilinha: !!regra.multilinha });
      if (chave === 'whatsapp') {
        v = v.replace(/\D/g, '');
        if (v.length < 12) throw new Invalido('WhatsApp: use o formato 55 + DDD + número, ex.: 5543999999999.');
      }
      if (chave === 'instagram') v = v.replace(/^@/, '').replace(/[^A-Za-z0-9._]/g, '');
      if (chave === 'robo_nome' && !v) throw new Invalido('Nome do robô: preencha este campo.');
      if (chave === 'sinal_percentual') v = String(inteiro(v, 'Sinal (%)', 0, 100));
      if (chave === 'pix_chave' && !v) throw new Invalido('Chave Pix: preencha a chave que vai receber os sinais.');
      if (chave === 'pix_nome' || chave === 'pix_cidade') v = sem(v).toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim();
      pares.push([chave, v]);
    }
    for (const [chave, v] of pares) {
      const publico = !CONFIG_PRIVADA.has(chave);
      await sql`insert into config (chave, valor, publico) values (${chave}, ${v}, ${publico})
                on conflict (chave) do update set valor = excluded.valor`;
    }
    return json(res, 200, { ok: true });
  }
  return erro(res, 405, 'Método não permitido.');
}

const STATUS = ['pendente', 'confirmado', 'cancelado', 'concluido'];

async function enviarConfirmacao(sql, a) {
  const cfg = await configWhats(sql);
  if (!cfg.url) return { enviado: false, motivo: 'Conecte o WhatsApp no painel para enviar a confirmação automaticamente.' };
  if (!cfg.auto) return { enviado: false, motivo: 'Envio automático desligado.' };
  try {
    await enviarWhats(cfg, a.whatsapp, montarMensagem(cfg.mensagem, a));
    await sql`update agendamentos set whatsapp_enviado_em = now(), whatsapp_erro = '' where id = ${a.id}`;
    return { enviado: true };
  } catch (e) {
    const motivo = e instanceof Invalido ? e.message : 'Falha ao enviar pelo WhatsApp.';
    await sql`update agendamentos set whatsapp_erro = ${motivo.slice(0, 300)} where id = ${a.id}`;
    return { enviado: false, motivo };
  }
}

async function agendamentos(sql, req, res, q) {
  if (req.method === 'GET') {
    // Retenção (LGPD): comprovantes saem 90 dias após o atendimento; pedidos, após 12 meses.
    await sql`delete from comprovantes c using agendamentos a where c.agendamento_id = a.id and a.data < current_date - 90`;
    await sql`delete from agendamentos where criado_em < now() - interval '365 days'`;
    await sql`delete from limites where janela_inicio < now() - interval '1 day'`;
    const rows = await sql`
      select a.id, a.nome, a.whatsapp, a.servico, to_char(a.data, 'YYYY-MM-DD') as data, a.horario, a.observacao, a.status,
             a.criado_em, a.valor_servico, a.valor_sinal, a.valor_final, a.origem, a.whatsapp_enviado_em, a.whatsapp_erro,
             c.tipo as comprovante_tipo
      from agendamentos a left join comprovantes c on c.agendamento_id = a.id
      order by a.criado_em desc limit 400`;
    const num = (v) => (v === null ? null : Number(v));
    return json(res, 200, { agendamentos: rows.map((r) => ({ ...r, valor_servico: num(r.valor_servico), valor_sinal: num(r.valor_sinal), valor_final: num(r.valor_final) })) });
  }
  if (req.method === 'POST') {
    // atendimento lançado à mão (cliente de balcão, WhatsApp, Instagram...)
    const b = corpo(req);
    const status = String(b.status || 'concluido');
    if (!['confirmado', 'concluido'].includes(status)) throw new Invalido('Status inválido.');
    const valor = dinheiro(b.valor, 'Valor');
    const horario = String(b.horario || '');
    if (!/^[0-2]\d:[0-5]\d$/.test(horario)) throw new Invalido('Horário: use o formato 14:30.');
    const id = crypto.randomUUID();
    await sql`
      insert into agendamentos (id, nome, whatsapp, servico, data, horario, observacao, status, origem, valor_servico, valor_final)
      values (${id}, ${texto(b.nome, 'Nome', 2, 80)}, ${celularBR(b.whatsapp)}, ${texto(b.servico, 'Serviço', 1, 120)},
              ${dataISO(b.data)}, ${horario}, ${texto(b.observacao, 'Observação', 0, 500, { multilinha: true })},
              ${status}, 'manual', ${valor}, ${status === 'concluido' ? valor : null})`;
    return json(res, 201, { ok: true, id });
  }
  if (req.method === 'PUT') {
    const b = corpo(req);
    const id = uuid(b.id);
    const atual = (await sql`select * from agendamentos where id = ${id}`)[0];
    if (!atual) return erro(res, 404, 'Pedido não encontrado.');
    const status = b.status === undefined ? atual.status : String(b.status);
    if (!STATUS.includes(status)) throw new Invalido('Status inválido.');
    let valorFinal = atual.valor_final;
    if (b.valor_final !== undefined) valorFinal = dinheiro(b.valor_final, 'Valor cobrado');
    if (status === 'concluido' && valorFinal === null) valorFinal = atual.valor_servico;
    await sql`update agendamentos set status = ${status}, valor_final = ${valorFinal}, atualizado_em = now() where id = ${id}`;
    let whatsapp = null;
    if (status === 'confirmado' && atual.status !== 'confirmado') {
      whatsapp = await enviarConfirmacao(sql, { ...atual, data: atual.data instanceof Date ? atual.data.toISOString().slice(0, 10) : String(atual.data).slice(0, 10) });
    }
    return json(res, 200, { ok: true, whatsapp });
  }
  if (req.method === 'DELETE') {
    const id = uuid(q.get('id'));
    await sql`delete from agendamentos where id=${id}`;
    return json(res, 200, { ok: true });
  }
  return erro(res, 405, 'Método não permitido.');
}

async function comprovante(sql, req, res, q) {
  if (req.method !== 'GET') return erro(res, 405, 'Método não permitido.');
  const id = uuid(q.get('id'));
  const r = (await sql`select tipo, encode(dados, 'base64') as b64 from comprovantes where agendamento_id = ${id}`)[0];
  if (!r) return erro(res, 404, 'Comprovante não encontrado.');
  const buf = Buffer.from(r.b64, 'base64');
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[r.tipo];
  res.statusCode = 200;
  res.setHeader('Content-Type', r.tipo);
  res.setHeader('Content-Length', buf.length);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', `${r.tipo === 'application/pdf' ? 'attachment' : 'inline'}; filename="comprovante-${id.slice(0, 8)}.${ext}"`);
  return res.end(buf);
}

async function dashboard(sql, req, res) {
  if (req.method !== 'GET') return erro(res, 405, 'Método não permitido.');
  const [resumo] = await sql`
    with b as (
      select *, coalesce(valor_final, valor_servico, 0) as total,
        case when status = 'concluido' then coalesce(valor_final, valor_servico, 0)
             when status = 'confirmado' then coalesce(valor_sinal, 0) else 0 end as recebido,
        date_trunc('month', data) = date_trunc('month', (now() at time zone 'America/Sao_Paulo')::date) as neste_mes,
        date_trunc('month', data) = date_trunc('month', (now() at time zone 'America/Sao_Paulo')::date - interval '1 month') as mes_passado
      from agendamentos)
    select
      coalesce(sum(recebido) filter (where neste_mes), 0) as recebido_mes,
      coalesce(sum(recebido) filter (where mes_passado), 0) as recebido_mes_passado,
      coalesce(sum(coalesce(valor_sinal, 0)) filter (where neste_mes and status in ('confirmado', 'concluido')), 0) as sinais_mes,
      coalesce(sum(greatest(coalesce(valor_servico, 0) - coalesce(valor_sinal, 0), 0)) filter (where status = 'confirmado' and data >= (now() at time zone 'America/Sao_Paulo')::date), 0) as a_receber,
      count(*) filter (where neste_mes and status = 'concluido') as atendimentos_mes,
      count(*) filter (where mes_passado and status = 'concluido') as atendimentos_mes_passado,
      count(*) filter (where status = 'pendente') as pendentes,
      count(*) filter (where status = 'confirmado' and data >= (now() at time zone 'America/Sao_Paulo')::date) as confirmados_futuros,
      count(distinct whatsapp) filter (where status in ('confirmado', 'concluido')) as clientes,
      coalesce(avg(total) filter (where status = 'concluido' and neste_mes), 0) as ticket_medio
    from b`;
  const [novos] = await sql`
    select count(*) as novos from (
      select whatsapp, min(data) as primeira from agendamentos where status in ('confirmado', 'concluido') group by whatsapp
    ) x where date_trunc('month', primeira) = date_trunc('month', (now() at time zone 'America/Sao_Paulo')::date)`;
  const meses = await sql`
    select to_char(m, 'YYYY-MM') as mes,
      coalesce(sum(case when a.status = 'concluido' then coalesce(a.valor_final, a.valor_servico, 0)
                        when a.status = 'confirmado' then coalesce(a.valor_sinal, 0) else 0 end), 0) as recebido,
      count(a.id) filter (where a.status = 'concluido') as atendimentos
    from generate_series(date_trunc('month', (now() at time zone 'America/Sao_Paulo')::date) - interval '5 months',
                         date_trunc('month', (now() at time zone 'America/Sao_Paulo')::date), interval '1 month') m
    left join agendamentos a on date_trunc('month', a.data) = m
    group by m order by m`;
  const topo = await sql`
    select servico, count(*) as qtd, coalesce(sum(coalesce(valor_final, valor_servico, 0)), 0) as valor
    from agendamentos
    where status in ('confirmado', 'concluido') and data >= (now() at time zone 'America/Sao_Paulo')::date - 90
    group by servico order by qtd desc, valor desc limit 6`;
  const proximos = await sql`
    select id, nome, servico, to_char(data, 'YYYY-MM-DD') as data, horario, whatsapp
    from agendamentos
    where status = 'confirmado' and data between (now() at time zone 'America/Sao_Paulo')::date and (now() at time zone 'America/Sao_Paulo')::date + 7
    order by data, horario limit 10`;
  const n = (v) => Number(v || 0);
  return json(res, 200, {
    resumo: Object.fromEntries(Object.entries({ ...resumo, ...novos }).map(([k, v]) => [k, n(v)])),
    meses: meses.map((m) => ({ mes: m.mes, recebido: n(m.recebido), atendimentos: n(m.atendimentos) })),
    servicos: topo.map((t) => ({ servico: t.servico, qtd: n(t.qtd), valor: n(t.valor) })),
    proximos,
  });
}

async function clientes(sql, req, res, q) {
  if (req.method === 'GET') {
    const w = q.get('whatsapp');
    if (w) {
      const tel = celularBR(w);
      const hist = await sql`
        select id, servico, to_char(data, 'YYYY-MM-DD') as data, horario, status, valor_servico, valor_sinal, valor_final, origem
        from agendamentos where whatsapp = ${tel} order by data desc, horario desc`;
      const nota = (await sql`select notas from clientes where whatsapp = ${tel}`)[0];
      const num = (v) => (v === null ? null : Number(v));
      return json(res, 200, { historico: hist.map((h) => ({ ...h, valor_servico: num(h.valor_servico), valor_sinal: num(h.valor_sinal), valor_final: num(h.valor_final) })), notas: nota ? nota.notas : '' });
    }
    const rows = await sql`
      select a.whatsapp,
        (array_agg(a.nome order by a.criado_em desc))[1] as nome,
        count(*) filter (where a.status in ('confirmado', 'concluido')) as atendimentos,
        coalesce(sum(case when a.status = 'concluido' then coalesce(a.valor_final, a.valor_servico, 0)
                          when a.status = 'confirmado' then coalesce(a.valor_sinal, 0) else 0 end), 0) as total,
        to_char(max(a.data) filter (where a.status = 'concluido'), 'YYYY-MM-DD') as ultimo,
        to_char(min(a.data) filter (where a.status = 'confirmado' and a.data >= current_date), 'YYYY-MM-DD') as proximo,
        to_char(min(a.data) filter (where a.status in ('confirmado', 'concluido')), 'YYYY-MM-DD') as primeiro,
        coalesce(max(c.notas), '') as notas
      from agendamentos a left join clientes c on c.whatsapp = a.whatsapp
      group by a.whatsapp order by max(a.criado_em) desc limit 1000`;
    return json(res, 200, { clientes: rows.map((r) => ({ ...r, atendimentos: Number(r.atendimentos), total: Number(r.total) })) });
  }
  if (req.method === 'PUT') {
    const b = corpo(req);
    const tel = celularBR(b.whatsapp);
    const notas = texto(b.notas, 'Anotações', 0, 2000, { multilinha: true });
    await sql`insert into clientes (whatsapp, notas) values (${tel}, ${notas})
              on conflict (whatsapp) do update set notas = excluded.notas, atualizado_em = now()`;
    return json(res, 200, { ok: true });
  }
  return erro(res, 405, 'Método não permitido.');
}

async function whatsapp(sql, req, res) {
  const cfg = await configWhats(sql);
  if (req.method === 'GET') {
    let st = { configurado: false, estado: 'SEM_SERVIDOR' };
    if (cfg.url) { try { st = await statusWhats(cfg); } catch (e) { st = { configurado: true, estado: 'OFFLINE', erro: e.message }; } }
    return json(res, 200, {
      ...st, origem: cfg.origem, servidor: cfg.url ? new URL(cfg.url).host : '', tem_chave: !!cfg.chave,
      auto: cfg.auto, mensagem: cfg.mensagem,
    });
  }
  if (req.method === 'PUT') {
    const b = corpo(req);
    if (cfg.origem === 'servidor' && (b.url !== undefined || b.chave !== undefined)) throw new Invalido('O servidor está definido nas variáveis da Vercel.');
    if (b.url !== undefined) {
      const url = b.url === '' ? '' : validarUrlServidor(b.url);
      await sql`update config set valor = ${url} where chave = 'wa_api_url'`;
    }
    if (typeof b.chave === 'string' && b.chave !== '') {
      await sql`update config set valor = ${texto(b.chave, 'Chave do servidor', 1, 200)} where chave = 'wa_api_key'`;
    }
    return json(res, 200, { ok: true });
  }
  if (req.method === 'POST') {
    const b = corpo(req);
    if (!(await limitar(sql, `wa:${b.acao}`, 20, 60))) return erro(res, 429, 'Muitas tentativas. Espere um minuto.');
    if (b.acao === 'conectar') { await conectarWhats(cfg); return json(res, 200, { ok: true }); }
    if (b.acao === 'desconectar') { await desconectarWhats(cfg); return json(res, 200, { ok: true }); }
    if (b.acao === 'teste') {
      const numero = celularBR(b.numero, 'Número de teste');
      await enviarWhats(cfg, numero, 'Teste do Spazio Letícia Mello: o WhatsApp do site está conectado e enviando mensagens.');
      return json(res, 200, { ok: true });
    }
    throw new Invalido('Ação inválida.');
  }
  return erro(res, 405, 'Método não permitido.');
}

async function senha(sql, req, res, user) {
  if (req.method !== 'POST') return erro(res, 405, 'Método não permitido.');
  const b = corpo(req);
  const atual = typeof b.atual === 'string' ? b.atual.slice(0, 200) : '';
  const nova = typeof b.nova === 'string' ? b.nova : '';
  if (!(await limitar(sql, `senha:${user.id}`, 5, 900))) return erro(res, 429, 'Muitas tentativas. Espere 15 minutos.');
  const rows = await sql`select senha_hash from admin_usuarios where id=${user.id}`;
  if (!(await bcrypt.compare(atual, rows[0].senha_hash))) return erro(res, 400, 'A senha atual não confere.');
  if (nova.length < 10 || nova.length > 128 || !/[A-Za-z]/.test(nova) || !/\d/.test(nova)) {
    throw new Invalido('Nova senha: use de 10 a 128 caracteres, com letras e números.');
  }
  if (nova.toLowerCase() === 'admin' || nova === atual) throw new Invalido('Escolha uma senha diferente da atual.');
  const hash = await bcrypt.hash(nova, 12);
  await sql`update admin_usuarios set senha_hash=${hash}, senha_padrao=false, atualizado_em=now() where id=${user.id}`;
  // Derruba as outras sessões abertas com a senha antiga.
  const token = lerCookie(req, COOKIE);
  await sql`delete from sessoes where usuario_id=${user.id} and token_hash <> ${sha(token)}`;
  return json(res, 200, { ok: true });
}

/* ------------------------------------------------------------------ */

export default async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const url = new URL(req.url, 'http://x');
  const rota = url.searchParams.get('r') || '';

  if (req.method !== 'GET' && !protegerEscrita(req, res)) return;

  try {
    const sql = dbAdmin();

    if (rota === 'login') return await login(sql, req, res);
    if (rota === 'logout') return await logout(sql, req, res);

    if (!(await limitar(sql, `adm:${ipHash(req)}`, 120, 60))) {
      return erro(res, 429, 'Muitas requisições. Aguarde um minuto.');
    }
    const user = await sessao(sql, req);
    if (!user) return erro(res, 401, 'Sessão expirada. Entre de novo.');

    switch (rota) {
      case 'me':
        return json(res, 200, { usuario: user.usuario, senha_padrao: user.senha_padrao });
      case 'servicos':
        return await servicos(sql, req, res, url.searchParams);
      case 'robo':
        return await robo(sql, req, res, url.searchParams);
      case 'config':
        return await config(sql, req, res);
      case 'agendamentos':
        return await agendamentos(sql, req, res, url.searchParams);
      case 'comprovante':
        return await comprovante(sql, req, res, url.searchParams);
      case 'dashboard':
        return await dashboard(sql, req, res);
      case 'clientes':
        return await clientes(sql, req, res, url.searchParams);
      case 'whatsapp':
        return await whatsapp(sql, req, res);
      case 'senha':
        return await senha(sql, req, res, user);
      default:
        return erro(res, 404, 'Rota não encontrada.');
    }
  } catch (e) {
    return falhaInterna(res, e);
  }
}
