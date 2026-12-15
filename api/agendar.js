import crypto from 'node:crypto';
import {
  dbPublico, json, erro, ipHash, limitar, protegerEscrita, corpo, texto, Invalido, falhaInterna,
} from './_lib/core.js';

export const HORARIOS = (() => {
  const h = [];
  for (let m = 8 * 60; m <= 19 * 60; m += 30) {
    h.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return h;
})();

const AVALIACAO = 'Avaliação (ainda não sei o serviço)';

function hojeSP() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

function validarData(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Invalido('Data: escolha um dia no calendário.');
  const d = new Date(`${v}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw new Invalido('Data: dia inválido.');
  const hoje = new Date(`${hojeSP()}T12:00:00Z`);
  const dias = Math.round((d - hoje) / 86400000);
  if (dias < 0) throw new Invalido('Data: escolha hoje ou um dia futuro.');
  if (dias > 120) throw new Invalido('Data: agendamos com até 120 dias de antecedência.');
  if (d.getUTCDay() === 0) throw new Invalido('Data: não atendemos aos domingos. Escolha outro dia.');
  return v;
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
    const whatsapp = String(b.whatsapp || '').replace(/\D/g, '');
    if (whatsapp.length < 10 || whatsapp.length > 13) throw new Invalido('WhatsApp: informe DDD e número, só com números.');
    const servico = texto(b.servico, 'Serviço', 1, 120);
    const data = validarData(b.data);
    const horario = String(b.horario || '');
    if (!HORARIOS.includes(horario)) throw new Invalido('Horário: escolha um dos horários da lista.');
    const observacao = texto(b.observacao, 'Observação', 0, 500, { multilinha: true });
    if (b.consentimento !== true) throw new Invalido('Para enviar, aceite o uso dos seus dados para o agendamento.');

    const sql = dbPublico();
    const ip = ipHash(req);
    if (!(await limitar(sql, `agendar:${ip}`, 4, 3600))) {
      return erro(res, 429, 'Você já enviou alguns pedidos agora há pouco. Para outro horário, chame no WhatsApp.');
    }
    if (!(await limitar(sql, 'agendar:global', 300, 3600))) {
      return erro(res, 429, 'Recebemos muitos pedidos agora. Tente em alguns minutos ou chame no WhatsApp.');
    }

    if (servico !== AVALIACAO) {
      const existe = await sql`select 1 from servicos where nome = ${servico} limit 1`;
      if (existe.length === 0) throw new Invalido('Serviço: escolha um serviço da lista.');
    }

    const id = crypto.randomUUID();
    await sql`
      insert into agendamentos (id, nome, whatsapp, servico, data, horario, observacao, ip_hash)
      values (${id}, ${nome}, ${whatsapp}, ${servico}, ${data}, ${horario}, ${observacao}, ${ip})`;

    return json(res, 201, { ok: true, id });
  } catch (e) {
    return falhaInterna(res, e);
  }
}
