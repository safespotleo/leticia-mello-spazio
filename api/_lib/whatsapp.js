// Conector de WhatsApp por QR Code, compatível com a API do WAHA (WhatsApp HTTP API).
// A chave do servidor nunca vai para o navegador: o painel fala só com esta API.
import { Invalido } from './core.js';

const TEMPO_LIMITE = 7000;

/** Lê as configurações: variáveis de ambiente têm prioridade sobre o que foi salvo no painel. */
export async function configWhats(sql) {
  const rows = await sql`select chave, valor from config where chave like 'wa\\_%'`;
  const c = Object.fromEntries(rows.map((r) => [r.chave, r.valor]));
  const envUrl = process.env.WAHA_URL || '';
  return {
    url: (envUrl || c.wa_api_url || '').replace(/\/+$/, ''),
    chave: process.env.WAHA_API_KEY || c.wa_api_key || '',
    origem: envUrl ? 'servidor' : c.wa_api_url ? 'painel' : '',
    sessao: c.wa_sessao || 'leticia-mello',
    auto: c.wa_auto !== 'false',
    mensagem: c.wa_mensagem || '',
  };
}

/** Só endereços https públicos: evita que o servidor seja usado para acessar redes internas. */
export function validarUrlServidor(v) {
  let u;
  try { u = new URL(String(v || '').trim()); } catch { throw new Invalido('Endereço do servidor inválido.'); }
  if (u.protocol !== 'https:') throw new Invalido('Use um endereço https:// para o servidor do WhatsApp.');
  if (u.username || u.password) throw new Invalido('Não coloque usuário ou senha no endereço.');
  const h = u.hostname.toLowerCase();
  const privado =
    h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') ||
    /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^0\./.test(h) || h === '[::1]' || /^\[?f[cd]/.test(h);
  if (privado) throw new Invalido('Use o endereço público do servidor (não pode ser localhost ou rede interna).');
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
}

async function chamar(cfg, metodo, caminho, corpo, { aceitar = 'application/json' } = {}) {
  if (!cfg.url) throw new Invalido('Conector de WhatsApp ainda não configurado.');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TEMPO_LIMITE);
  try {
    const r = await fetch(`${cfg.url}${caminho}`, {
      method: metodo,
      headers: { Accept: aceitar, ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...(cfg.chave ? { 'X-Api-Key': cfg.chave } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: ctrl.signal,
      redirect: 'error',
    });
    const txt = await r.text();
    let dados = null;
    try { dados = txt ? JSON.parse(txt) : null; } catch { dados = null; }
    return { status: r.status, ok: r.ok, dados };
  } catch (e) {
    throw new Invalido(e.name === 'AbortError' ? 'O servidor do WhatsApp não respondeu a tempo.' : 'Não foi possível falar com o servidor do WhatsApp.');
  } finally {
    clearTimeout(t);
  }
}

export async function statusWhats(cfg) {
  if (!cfg.url) return { configurado: false, estado: 'SEM_SERVIDOR' };
  const r = await chamar(cfg, 'GET', `/api/sessions/${encodeURIComponent(cfg.sessao)}`);
  if (r.status === 401 || r.status === 403) return { configurado: true, estado: 'CHAVE_INVALIDA' };
  if (r.status === 404) return { configurado: true, estado: 'DESCONECTADO' };
  if (!r.ok || !r.dados) return { configurado: true, estado: 'ERRO' };
  const estado = r.dados.status || 'DESCONHECIDO';
  const saida = { configurado: true, estado, conta: r.dados.me ? { numero: String(r.dados.me.id || '').replace(/@.*/, ''), nome: r.dados.me.pushName || '' } : null };
  if (estado === 'SCAN_QR_CODE') {
    const q = await chamar(cfg, 'GET', `/api/${encodeURIComponent(cfg.sessao)}/auth/qr?format=image`);
    if (q.ok && q.dados && q.dados.data && /^image\/(png|jpeg)$/.test(q.dados.mimetype || '')) {
      saida.qr = `data:${q.dados.mimetype};base64,${q.dados.data}`;
    }
  }
  return saida;
}

export async function conectarWhats(cfg) {
  const s = encodeURIComponent(cfg.sessao);
  const atual = await chamar(cfg, 'GET', `/api/sessions/${s}`);
  if (atual.status === 404) {
    const c = await chamar(cfg, 'POST', '/api/sessions', { name: cfg.sessao, start: true });
    if (!c.ok) throw new Invalido('O servidor recusou criar a conexão. Confira o endereço e a chave.');
  } else if (atual.ok && ['STOPPED', 'FAILED'].includes(atual.dados?.status)) {
    await chamar(cfg, 'POST', `/api/sessions/${s}/start`);
  } else if (!atual.ok) {
    throw new Invalido(atual.status === 401 ? 'Chave do servidor inválida.' : 'O servidor do WhatsApp respondeu com erro.');
  }
}

export async function desconectarWhats(cfg) {
  const s = encodeURIComponent(cfg.sessao);
  await chamar(cfg, 'POST', `/api/sessions/${s}/logout`);
  await chamar(cfg, 'POST', `/api/sessions/${s}/stop`);
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Envia uma mensagem simulando digitação, como uma pessoa faria. */
export async function enviarWhats(cfg, numero, texto) {
  const st = await statusWhats(cfg);
  if (st.estado !== 'WORKING') throw new Invalido('WhatsApp não está conectado no painel.');
  const telefone = String(numero).replace(/\D/g, '');
  // descobre o chatId certo (alguns números antigos não têm o 9 no WhatsApp)
  let chatId = `${telefone}@c.us`;
  const ex = await chamar(cfg, 'GET', `/api/contacts/check-exists?phone=${telefone}&session=${encodeURIComponent(cfg.sessao)}`);
  if (ex.ok && ex.dados) {
    if (ex.dados.numberExists === false) throw new Invalido('Esse número não tem WhatsApp.');
    if (ex.dados.chatId) chatId = ex.dados.chatId;
  }
  await chamar(cfg, 'POST', '/api/startTyping', { session: cfg.sessao, chatId });
  await espera(1800 + Math.round(Math.random() * 1400));
  await chamar(cfg, 'POST', '/api/stopTyping', { session: cfg.sessao, chatId });
  const r = await chamar(cfg, 'POST', '/api/sendText', { session: cfg.sessao, chatId, text: texto });
  if (!r.ok) throw new Invalido('O servidor do WhatsApp não conseguiu enviar a mensagem.');
  return true;
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Monta a mensagem de confirmação a partir do modelo editável no painel. */
export function montarMensagem(modelo, a) {
  const d = new Date(`${a.data}T12:00:00Z`);
  const data = d.toLocaleDateString('pt-BR', { timeZone: 'UTC', weekday: 'long', day: '2-digit', month: '2-digit' });
  const total = a.valor_servico === null ? null : Number(a.valor_servico);
  const sinal = a.valor_sinal === null ? null : Number(a.valor_sinal);
  const trocas = {
    nome: String(a.nome).split(' ')[0],
    servico: a.servico,
    data,
    hora: a.horario,
    sinal: sinal === null ? '' : brl.format(sinal),
    valor: total === null ? '' : brl.format(total),
    restante: total === null ? '' : brl.format(Math.max(0, total - (sinal || 0))),
  };
  return String(modelo || '').replace(/\{(nome|servico|data|hora|sinal|valor|restante)\}/g, (_, k) => trocas[k]);
}
