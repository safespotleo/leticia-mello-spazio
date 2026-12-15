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

/* ---------- WhatsApp brasileiro ---------- */
const DDDS = new Set([11,12,13,14,15,16,17,18,19,21,22,24,27,28,31,32,33,34,35,37,38,41,42,43,44,45,46,47,48,49,51,53,54,55,61,62,63,64,65,66,67,68,69,71,73,74,75,77,79,81,82,83,84,85,86,87,88,89,91,92,93,94,95,96,97,98,99]);

/**
 * Aceita celular com ou sem 55 e devolve 55 + DDD + 9 dígitos.
 * Recusa DDD inexistente, número fixo e sequências repetidas (ex.: 99999-9999).
 */
export function celularBR(v, campo = 'WhatsApp') {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('55')) d = d.slice(2);
  if (d.length !== 11) throw new Invalido(`${campo}: digite DDD + número de celular com 9 dígitos, ex.: (43) 99607-1424.`);
  const ddd = Number(d.slice(0, 2));
  const num = d.slice(2);
  if (!DDDS.has(ddd)) throw new Invalido(`${campo}: o DDD ${d.slice(0, 2)} não existe. Confira o número.`);
  if (num[0] !== '9') throw new Invalido(`${campo}: informe um celular (começa com 9 depois do DDD).`);
  if (/^(\d)\1+$/.test(num.slice(1))) throw new Invalido(`${campo}: esse número não parece real. Confira.`);
  return `55${d}`;
}

export function dataISO(v, campo = 'Data') {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Invalido(`${campo}: data inválida.`);
  const d = new Date(`${v}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw new Invalido(`${campo}: data inválida.`);
  return v;
}

export function hojeSP() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}
