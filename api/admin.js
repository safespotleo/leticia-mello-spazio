import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  dbAdmin, json, erro, ipHash, limitar, protegerEscrita, corpo,
  texto, inteiro, dinheiro, booleano, uuid, Invalido, falhaInterna,
} from './_lib/core.js';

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
};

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
    preco: dinheiro(b.preco, 'Preço'),
    a_partir: booleano(b.a_partir),
    duracao_min: inteiro(b.duracao_min, 'Duração (min)', 5, 720, { opcional: true }),
    ativo: b.ativo === undefined ? true : booleano(b.ativo),
    ordem: inteiro(b.ordem ?? 0, 'Ordem', 0, 9999),
  };
}

async function servicos(sql, req, res, q) {
  if (req.method === 'GET') {
    const rows = await sql`select * from servicos order by ordem, nome`;
    return json(res, 200, { servicos: rows.map((s) => ({ ...s, preco: s.preco === null ? null : Number(s.preco) })) });
  }
  if (req.method === 'POST') {
    const s = lerServico(corpo(req));
    const r = await sql`
      insert into servicos (categoria, nome, descricao, preco, a_partir, duracao_min, ativo, ordem)
      values (${s.categoria}, ${s.nome}, ${s.descricao}, ${s.preco}, ${s.a_partir}, ${s.duracao_min}, ${s.ativo}, ${s.ordem})
      returning id`;
    return json(res, 201, { ok: true, id: r[0].id });
  }
  if (req.method === 'PUT') {
    const b = corpo(req);
    const id = uuid(b.id);
    const s = lerServico(b);
    const r = await sql`
      update servicos set categoria=${s.categoria}, nome=${s.nome}, descricao=${s.descricao}, preco=${s.preco},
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
    const rows = await sql`select chave, valor from config`;
    return json(res, 200, { config: Object.fromEntries(rows.map((r) => [r.chave, r.valor])) });
  }
  if (req.method === 'PUT') {
    const b = corpo(req);
    const pares = [];
    for (const [chave, regra] of Object.entries(CONFIG_EDITAVEL)) {
      if (b[chave] === undefined) continue;
      let v = texto(b[chave], regra.rotulo, 0, regra.max, { multilinha: !!regra.multilinha });
      if (chave === 'whatsapp') {
        v = v.replace(/\D/g, '');
        if (v.length < 12) throw new Invalido('WhatsApp: use o formato 55 + DDD + número, ex.: 5543999999999.');
      }
      if (chave === 'instagram') v = v.replace(/^@/, '').replace(/[^A-Za-z0-9._]/g, '');
      if (chave === 'robo_nome' && !v) throw new Invalido('Nome do robô: preencha este campo.');
      pares.push([chave, v]);
    }
    for (const [chave, v] of pares) {
      await sql`insert into config (chave, valor, publico) values (${chave}, ${v}, true)
                on conflict (chave) do update set valor = excluded.valor`;
    }
    return json(res, 200, { ok: true });
  }
  return erro(res, 405, 'Método não permitido.');
}

async function agendamentos(sql, req, res, q) {
  if (req.method === 'GET') {
    // Retenção (LGPD): pedidos com mais de 12 meses são apagados automaticamente.
    await sql`delete from agendamentos where criado_em < now() - interval '365 days'`;
    await sql`delete from limites where janela_inicio < now() - interval '1 day'`;
    const rows = await sql`
      select id, nome, whatsapp, servico, to_char(data, 'YYYY-MM-DD') as data, horario, observacao, status, criado_em
      from agendamentos order by criado_em desc limit 300`;
    return json(res, 200, { agendamentos: rows });
  }
  if (req.method === 'PUT') {
    const b = corpo(req);
    const id = uuid(b.id);
    const status = String(b.status || '');
    if (!['pendente', 'confirmado', 'cancelado', 'concluido'].includes(status)) throw new Invalido('Status inválido.');
    await sql`update agendamentos set status=${status} where id=${id}`;
    return json(res, 200, { ok: true });
  }
  if (req.method === 'DELETE') {
    const id = uuid(q.get('id'));
    await sql`delete from agendamentos where id=${id}`;
    return json(res, 200, { ok: true });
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
      case 'senha':
        return await senha(sql, req, res, user);
      default:
        return erro(res, 404, 'Rota não encontrada.');
    }
  } catch (e) {
    return falhaInterna(res, e);
  }
}
