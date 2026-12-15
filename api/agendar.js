import crypto from 'node:crypto';
import {
  dbPublico, json, erro, ipHash, limitar, protegerEscrita, corpo, texto, Invalido, falhaInterna,
  celularBR, dataISO, hojeSP,
} from './_lib/core.js';

export const HORARIOS = (() => {
  const h = [];
  for (let m = 8 * 60; m <= 19 * 60; m += 30) {
    h.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return h;
})();

const TIPOS = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/webp': (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
  'application/pdf': (b) => b.toString('ascii', 0, 5) === '%PDF-',
};
const MAX_BYTES = 2.5 * 1024 * 1024;

function validarData(v) {
  dataISO(v, 'Data');
  const d = new Date(`${v}T12:00:00Z`);
  const hoje = new Date(`${hojeSP()}T12:00:00Z`);
  const dias = Math.round((d - hoje) / 86400000);
  if (dias < 0) throw new Invalido('Data: escolha hoje ou um dia futuro.');
  if (dias > 120) throw new Invalido('Data: agendamos com até 120 dias de antecedência.');
  if (d.getUTCDay() === 0) throw new Invalido('Data: não atendemos aos domingos. Escolha outro dia.');
  return v;
}

/** Confere o comprovante pelo conteúdo real do arquivo, não pelo nome ou tipo informado. */
function lerComprovante(c) {
  if (!c || typeof c !== 'object') throw new Invalido('Comprovante: anexe o comprovante do Pix.');
  const tipo = String(c.tipo || '');
  if (!TIPOS[tipo]) throw new Invalido('Comprovante: envie uma foto (JPG, PNG, WEBP) ou PDF.');
  const b64 = String(c.base64 || '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length > Math.ceil(MAX_BYTES / 3) * 4 + 4) {
    throw new Invalido('Comprovante: arquivo muito grande ou inválido (máximo 2,5 MB).');
  }
  const buf = Buffer.from(b64, 'base64');
  if (buf.length < 100 || buf.length > MAX_BYTES) throw new Invalido('Comprovante: arquivo muito grande ou inválido (máximo 2,5 MB).');
  if (!TIPOS[tipo](buf)) throw new Invalido('Comprovante: o arquivo não é uma imagem ou PDF válido.');
  return { tipo, tamanho: buf.length, b64: buf.toString('base64') };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return erro(res, 405, 'Método não permitido.');
  }
  if (!protegerEscrita(req, res)) return;

  try {
    const b = corpo(req);

    // Campo armadilha: humanos não veem, robôs de spam preenchem.
    if (typeof b.site === 'string' && b.site.length > 0) return json(res, 200, { ok: true });

    const nome = texto(b.nome, 'Nome', 2, 80);
    const whatsapp = celularBR(b.whatsapp);
    if (b.whatsapp_confirma !== undefined && celularBR(b.whatsapp_confirma, 'Confirmação do WhatsApp') !== whatsapp) {
      throw new Invalido('WhatsApp: os dois números digitados não são iguais.');
    }
    const servico = texto(b.servico, 'Serviço', 1, 120);
    const data = validarData(b.data);
    const horario = String(b.horario || '');
    if (!HORARIOS.includes(horario)) throw new Invalido('Horário: escolha um dos horários da lista.');
    const observacao = texto(b.observacao, 'Observação', 0, 500, { multilinha: true });
    if (b.consentimento !== true) throw new Invalido('Para enviar, aceite o uso dos seus dados para o agendamento.');
    const comp = lerComprovante(b.comprovante);

    const sql = dbPublico();
    const ip = ipHash(req);
    if (!(await limitar(sql, `agendar:${ip}`, 4, 3600))) {
      return erro(res, 429, 'Você já enviou alguns pedidos agora há pouco. Para outro horário, chame no WhatsApp.');
    }
    if (!(await limitar(sql, 'agendar:global', 200, 3600))) {
      return erro(res, 429, 'Recebemos muitos pedidos agora. Tente em alguns minutos ou chame no WhatsApp.');
    }

    // Valor e sinal sempre calculados aqui, com o preço do banco (nunca o que vem do navegador).
    const [svc, cfg] = await Promise.all([
      sql`select preco from servicos where nome = ${servico} limit 1`,
      sql`select valor from config where chave = 'sinal_percentual'`,
    ]);
    if (!svc.length) throw new Invalido('Serviço: escolha um serviço da lista.');
    if (svc[0].preco === null) throw new Invalido('Esse serviço tem valor sob consulta. Agende pelo WhatsApp.');
    const preco = Number(svc[0].preco);
    const pct = Math.min(100, Math.max(0, Number(cfg[0]?.valor ?? 30) || 0));
    const sinal = Math.round(preco * pct) / 100;

    const id = crypto.randomUUID();
    await sql.transaction([
      sql`insert into agendamentos (id, nome, whatsapp, servico, data, horario, observacao, ip_hash, valor_servico, valor_sinal)
          values (${id}, ${nome}, ${whatsapp}, ${servico}, ${data}, ${horario}, ${observacao}, ${ip}, ${preco}, ${sinal})`,
      sql`insert into comprovantes (agendamento_id, tipo, tamanho, dados)
          values (${id}, ${comp.tipo}, ${comp.tamanho}, decode(${comp.b64}, 'base64'))`,
    ]);

    return json(res, 201, { ok: true, id, sinal });
  } catch (e) {
    return falhaInterna(res, e);
  }
}

