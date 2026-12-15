import { neon } from '@neondatabase/serverless';
import crypto from 'node:crypto';

let anonSql, adminSql;

/** Conexão com permissões mínimas (só lê dados públicos e cria agendamentos). */
export function dbPublico() {
  if (!anonSql) anonSql = neon(mustEnv('DATABASE_URL_ANON'));
  return anonSql;
}

/** Conexão do painel. Só usada depois de validar a sessão de admin. */
export function dbAdmin() {
  if (!adminSql) adminSql = neon(mustEnv('DATABASE_URL_ADMIN'));
  return adminSql;
}

function mustEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

export function json(res, status, body, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (!extraHeaders['Cache-Control']) res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

export function erro(res, status, mensagem) {
  return json(res, status, { ok: false, erro: mensagem });
}

/** Hash do IP com pepper secreto: serve para limitar abuso sem guardar o IP em si (LGPD). */
export function ipHash(req) {
  const raw =
    req.headers['x-real-ip'] ||
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'desconhecido';
  return crypto
    .createHmac('sha256', mustEnv('SESSION_PEPPER'))
    .update(String(raw))
    .digest('hex')
    .slice(0, 32);
}

/**
 * Bloqueia requisições de escrita vindas de outros sites (CSRF) e
 * exige JSON. Não enviamos cabeçalhos CORS: só a própria origem pode chamar.
 */
export function protegerEscrita(req, res) {
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const origin = req.headers.origin;
  if (!origin || !host || origin !== `https://${host}`) {
    erro(res, 403, 'Origem não permitida.');
    return false;
  }
  const ct = String(req.headers['content-type'] || '');
  if (req.method !== 'DELETE' && !ct.startsWith('application/json')) {
    erro(res, 415, 'Envie os dados em JSON.');
    return false;
  }
  return true;
}

/**
 * Limite de requisições por chave numa janela de tempo, guardado no banco
 * (funções serverless não compartilham memória). Retorna true se ainda pode.
 */
export async function limitar(sql, chave, max, janelaSeg) {
  const rows = await sql`
    insert into limites (chave, janela_inicio, contagem)
    values (${chave}, now(), 1)
    on conflict (chave) do update set
      contagem = case when limites.janela_inicio < now() - make_interval(secs => ${janelaSeg}::int)
                      then 1 else limites.contagem + 1 end,
      janela_inicio = case when limites.janela_inicio < now() - make_interval(secs => ${janelaSeg}::int)
                      then now() else limites.janela_inicio end
    returning contagem`;
  return rows[0].contagem <= max;
}

export function corpo(req) {
  const b = req.body;
  if (b && typeof b === 'object' && !Array.isArray(b)) return b;
  if (typeof b === 'string') {
    try {
      const p = JSON.parse(b);
      if (p && typeof p === 'object' && !Array.isArray(p)) return p;
    } catch {}
  }
  return {};
}

/* ---------- validação ---------- */
export class Invalido extends Error {}

export function texto(v, campo, min, max, { multilinha = false } = {}) {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') throw new Invalido(`${campo}: formato inválido.`);
  let s = v.normalize('NFC').trim();
  // remove caracteres de controle (mantém quebra de linha se permitido)
  s = multilinha ? s.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '') : s.replace(/[\u0000-\u001F\u007F]/g, ' ');
  if (s.length < min) throw new Invalido(min > 0 ? `${campo}: preencha este campo.` : `${campo}: inválido.`);
  if (s.length > max) throw new Invalido(`${campo}: use no máximo ${max} caracteres.`);
  return s;
}

export function inteiro(v, campo, min, max, { opcional = false } = {}) {
  if ((v === '' || v === null || v === undefined) && opcional) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new Invalido(`${campo}: use um número entre ${min} e ${max}.`);
  return n;
}

export function dinheiro(v, campo) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || n >= 100000) throw new Invalido(`${campo}: valor inválido.`);
  return Math.round(n * 100) / 100;
}

export function booleano(v) {
  return v === true || v === 'true' || v === 1;
}

export function uuid(v) {
  if (typeof v !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) {
    throw new Invalido('Identificador inválido.');
  }
  return v.toLowerCase();
}

export function falhaInterna(res, e) {
  if (e instanceof Invalido) return erro(res, 400, e.message);
  console.error('[api]', e && e.message);
  return erro(res, 500, 'Algo deu errado do nosso lado. Tente de novo em instantes.');
}
