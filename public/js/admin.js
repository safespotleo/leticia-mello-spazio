import { criarMotor, precoTexto } from './mel-motor.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = (id) => `<svg class="icone" aria-hidden="true"><use href="#${id}"/></svg>`;
const app = $('#app');
const editor = $('#editor');

let st = { aba: 'painel', me: null, servicos: [], respostas: [], config: {}, pedidos: [], filtro: 'pendente', dash: null, clientes: [], busca: '', wa: null };
let timerWa = null;
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dinheiro = (v) => brl.format(Number(v || 0));

/* ---------- API ---------- */
async function api(rota, { method = 'GET', body, query = '' } = {}) {
  const r = await fetch(`/api/admin?r=${rota}${query}`, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && rota !== 'login') { telaLogin(rota === 'me' ? '' : 'Sua sessão expirou. Entre de novo.'); throw new Error('sessao'); }
  if (!r.ok) throw new Error(j.erro || 'Não foi possível concluir. Tente de novo.');
  return j;
}

let toastTimer;
function avisar(msg, erro = false) {
  const t = $('#toast');
  t.textContent = msg; t.classList.toggle('erro', erro); t.classList.add('visivel');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('visivel'), 3200);
}
const falha = (e) => { if (e.message !== 'sessao') avisar(e.message, true); };

/* ---------- login ---------- */
function telaLogin(msg = '') {
  app.innerHTML = `
  <main class="login">
    <div class="login-caixa">
      <img src="/img/logo-leticia-mello.svg" alt="Letícia Mello Spazio Beauty" width="1000" height="300">
      <h1>Painel do salão</h1>
      <p>Entre para editar preços, a Mel e ver os pedidos de horário.</p>
      <form id="f-login" novalidate>
        <div id="login-erro" class="form-erro" role="alert" ${msg ? '' : 'hidden'}>${esc(msg)}</div>
        <div><label class="rotulo" for="l-user">Usuário</label><input class="entrada" id="l-user" autocomplete="username" required maxlength="40" autocapitalize="none" spellcheck="false"></div>
        <div><label class="rotulo" for="l-senha">Senha</label><input class="entrada" id="l-senha" type="password" autocomplete="current-password" required maxlength="128"></div>
        <button class="btn btn-cheio" type="submit" id="l-entrar">Entrar</button>
      </form>
      <a class="voltar" href="/">Voltar para o site</a>
    </div>
  </main>`;
  $('#l-user').focus();
  $('#f-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#login-erro'); err.hidden = true;
    const btn = $('#l-entrar'); btn.disabled = true; btn.textContent = 'Entrando...';
    try {
      await api('login', { method: 'POST', body: { usuario: $('#l-user').value, senha: $('#l-senha').value } });
      await iniciarPainel();
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
      btn.disabled = false; btn.textContent = 'Entrar';
      $('#l-senha').value = ''; $('#l-senha').focus();
    }
  });
}

/* ---------- estrutura ---------- */
const ABAS = [
  ['painel', 'Visão geral', 'i-grafico'],
  ['agendamentos', 'Agendamentos', 'i-calendario'],
  ['clientes', 'Clientes', 'i-pessoas'],
  ['servicos', 'Serviços e preços', 'i-tag'],
  ['robo', 'Robô Mel', 'i-chat'],
  ['whatsapp', 'WhatsApp', 'i-qr'],
  ['salao', 'Pix e dados do salão', 'i-loja'],
  ['conta', 'Conta e senha', 'i-chave'],
];

function moldura(html) {
  const pend = st.pedidos.filter((p) => p.status === 'pendente').length;
  app.innerHTML = `
  <div class="painel">
    <aside class="lateral">
      <img src="/img/logo-leticia-mello-branco.svg" alt="Letícia Mello Spazio Beauty" width="1000" height="300">
      <nav aria-label="Seções do painel">
        ${ABAS.map(([id, nome, i]) => `<button class="aba" type="button" data-aba="${id}" ${st.aba === id ? 'aria-current="page"' : ''}>${ico(i)}${nome}${id === 'agendamentos' && pend ? `<span class="contagem" aria-label="${pend} pendentes">${pend}</span>` : ''}</button>`).join('')}
      </nav>
      <div class="pe">
        <a href="/" target="_blank" rel="noopener">Ver o site</a>
        <button class="aba" type="button" id="sair">${ico('i-sair')}Sair</button>
      </div>
    </aside>
    <main class="conteudo" id="principal" tabindex="-1">
      ${st.me && st.me.senha_padrao ? `<div class="alerta" role="alert"><span><strong>Você ainda usa a senha padrão.</strong> Troque agora para ninguém mais conseguir entrar.</span><button class="btn btn-cheio" type="button" data-aba="conta">Trocar senha</button></div>` : ''}
      ${html}
    </main>
  </div>`;
  $$('[data-aba]').forEach((b) => b.addEventListener('click', () => irPara(b.dataset.aba)));
  $('#sair').addEventListener('click', async () => { try { await api('logout', { method: 'POST', body: {} }); } catch {} telaLogin(); });
}

async function irPara(aba) {
  st.aba = aba;
  clearTimeout(timerWa); timerWa = null;
  try {
    if (aba === 'painel') { const [d] = await Promise.all([api('dashboard'), carregarPedidos()]); st.dash = d; }
    if (aba === 'agendamentos') await carregarPedidos();
    if (aba === 'clientes') { const [c] = await Promise.all([api('clientes'), carregarPedidos()]); st.clientes = c.clientes; }
    if (aba === 'servicos') st.servicos = (await api('servicos')).servicos;
    if (aba === 'robo') { const [r, c, s] = await Promise.all([api('robo'), api('config'), api('servicos')]); st.respostas = r.respostas; st.config = c.config; st.servicos = s.servicos; }
    if (aba === 'salao') st.config = (await api('config')).config;
    if (aba === 'whatsapp') st.wa = await api('whatsapp');
  } catch (e) { return falha(e); }
  ({ painel: vPainel, agendamentos: vPedidos, clientes: vClientes, servicos: vServicos, robo: vRobo, whatsapp: vWhats, salao: vSalao, conta: vConta })[aba]();
}

async function carregarPedidos() { st.pedidos = (await api('agendamentos')).agendamentos; }

async function iniciarPainel() {
  try { st.me = await api('me'); } catch (e) { if (e.message !== 'sessao') telaLogin(); return; }
  await irPara(st.me.senha_padrao ? 'conta' : 'painel');
}

/* ---------- visão geral ---------- */
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function variacao(atual, antes) {
  if (!antes) return atual ? '<span class="var sobe">novo neste mês</span>' : '';
  const p = Math.round(((atual - antes) / antes) * 100);
  if (p === 0) return '<span class="var">igual ao mês passado</span>';
  return `<span class="var ${p > 0 ? 'sobe' : 'desce'}">${p > 0 ? '+' : ''}${p}% vs. mês passado</span>`;
}

function grafico(meses) {
  const W = 640, H = 240, M = { t: 16, r: 8, b: 28, l: 8 };
  const max = Math.max(1, ...meses.map((m) => m.recebido));
  const passo = (W - M.l - M.r) / meses.length;
  const larg = Math.min(46, passo * 0.5);
  const y = (v) => M.t + (H - M.t - M.b) * (1 - v / max);
  const linhas = [0.25, 0.5, 0.75, 1].map((f) => `<line x1="${M.l}" x2="${W - M.r}" y1="${y(max * f)}" y2="${y(max * f)}" class="grade"/>`).join('');
  const barras = meses.map((m, i) => {
    const [ano, mm] = m.mes.split('-');
    const cx = M.l + passo * i + passo / 2;
    const topo = y(m.recebido), base = y(0);
    const h = Math.max(0, base - topo);
    const r = Math.min(4, h);
    const d = h > 0 ? `M${cx - larg / 2} ${base} V${topo + r} Q${cx - larg / 2} ${topo} ${cx - larg / 2 + r} ${topo} H${cx + larg / 2 - r} Q${cx + larg / 2} ${topo} ${cx + larg / 2} ${topo + r} V${base} Z` : '';
    const atual = i === meses.length - 1;
    return `<g class="barra${atual ? ' atual' : ''}" tabindex="0" data-tip="${esc(`${MESES[Number(mm) - 1]}/${ano.slice(2)}: ${dinheiro(m.recebido)}, ${m.atendimentos} atendimento${m.atendimentos === 1 ? '' : 's'}`)}">
      <rect class="alvo" x="${cx - passo / 2}" y="${M.t}" width="${passo}" height="${H - M.t - M.b}"/>
      ${d ? `<path d="${d}"/>` : ''}
      <text x="${cx}" y="${H - 8}" text-anchor="middle">${MESES[Number(mm) - 1]}</text>
    </g>`;
  }).join('');
  return `<div class="grafico" id="grafico">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Entradas por mês nos últimos 6 meses">${linhas}<line x1="${M.l}" x2="${W - M.r}" y1="${y(0)}" y2="${y(0)}" class="eixo"/>${barras}</svg>
    <div class="tip" id="tip" role="status" hidden></div>
    <table class="sr-only"><caption>Entradas por mês</caption><tr><th>Mês</th><th>Entrou</th><th>Atendimentos</th></tr>
      ${meses.map((m) => `<tr><td>${esc(m.mes)}</td><td>${esc(dinheiro(m.recebido))}</td><td>${m.atendimentos}</td></tr>`).join('')}</table>
  </div>`;
}

function vPainel() {
  const d = st.dash; const r = d.resumo;
  const mes = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const dataCurta = (v) => new Date(`${v}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  moldura(`
    <div class="cab-pagina"><div><h1>Visão geral</h1><p>Como está o Spazio em ${esc(mes)}. Os valores contam o sinal dos horários confirmados e o total dos atendimentos concluídos.</p></div>
      <button class="btn btn-cheio" type="button" id="novo-atend">${ico('i-mais')}Lançar atendimento</button></div>
    ${r.pendentes ? `<button class="alerta alerta-acao" type="button" data-aba="agendamentos"><span><strong>${r.pendentes} pedido${r.pendentes === 1 ? '' : 's'} esperando você conferir o Pix.</strong> Confira o comprovante e confirme para a cliente receber a mensagem no WhatsApp.</span>${ico('i-seta')}</button>` : ''}
    <div class="kpis">
      <div class="kpi principal"><span class="kpi-rot">Entrou neste mês</span><b>${dinheiro(r.recebido_mes)}</b>${variacao(r.recebido_mes, r.recebido_mes_passado)}</div>
      <div class="kpi"><span class="kpi-rot">Sinais recebidos</span><b>${dinheiro(r.sinais_mes)}</b><span class="var">pelo Pix, neste mês</span></div>
      <div class="kpi"><span class="kpi-rot">A receber no dia</span><b>${dinheiro(r.a_receber)}</b><span class="var">${r.confirmados_futuros} horário${r.confirmados_futuros === 1 ? '' : 's'} confirmado${r.confirmados_futuros === 1 ? '' : 's'}</span></div>
      <div class="kpi"><span class="kpi-rot">Atendimentos concluídos</span><b>${r.atendimentos_mes}</b>${variacao(r.atendimentos_mes, r.atendimentos_mes_passado)}</div>
      <div class="kpi"><span class="kpi-rot">Clientes</span><b>${r.clientes}</b><span class="var">${r.novos} nova${r.novos === 1 ? '' : 's'} neste mês</span></div>
      <div class="kpi"><span class="kpi-rot">Ticket médio</span><b>${dinheiro(r.ticket_medio)}</b><span class="var">por atendimento concluído</span></div>
    </div>
    <div class="dash-grade">
      <section class="cartao"><h2>Entradas por mês</h2>${grafico(d.meses)}</section>
      <section class="cartao"><h2>Próximos 7 dias</h2>
        ${d.proximos.length ? `<ul class="lista-simples">${d.proximos.map((p) => `<li><span class="quando-c">${esc(dataCurta(p.data))}<b>${esc(p.horario)}</b></span><span><strong>${esc(p.nome)}</strong><small>${esc(p.servico)}</small></span></li>`).join('')}</ul>` : '<p class="vazio-mini">Nenhum horário confirmado para os próximos dias.</p>'}
      </section>
      <section class="cartao"><h2>Serviços mais pedidos</h2><p class="sub-s">Últimos 90 dias</p>
        ${d.servicos.length ? `<ul class="ranking">${d.servicos.map((x) => `<li><span>${esc(x.servico)}</span><span class="rk-barra"><i data-w="${Math.round((x.qtd / d.servicos[0].qtd) * 100)}"></i></span><b>${x.qtd}</b></li>`).join('')}</ul>` : '<p class="vazio-mini">Ainda sem atendimentos.</p>'}
      </section>
    </div>`);
  $$('.rk-barra i').forEach((i) => { i.style.width = `${i.dataset.w}%`; });
  $('#novo-atend').addEventListener('click', () => lancarAtendimento());
  const g = $('#grafico'); const tip = $('#tip');
  const mostrar = (el) => {
    tip.textContent = el.dataset.tip; tip.hidden = false;
    const gb = g.getBoundingClientRect(); const eb = el.getBoundingClientRect();
    tip.style.left = `${Math.min(gb.width - 150, Math.max(0, eb.left - gb.left + eb.width / 2 - 75))}px`;
  };
  $$('.barra', g).forEach((b) => { b.addEventListener('pointerenter', () => mostrar(b)); b.addEventListener('focus', () => mostrar(b)); });
  g.addEventListener('pointerleave', () => { tip.hidden = true; });
}

/* ---------- agendamentos ---------- */
const STATUS = { pendente: 'Aguardando conferir', confirmado: 'Confirmado', concluido: 'Concluído', cancelado: 'Cancelado' };

function vPedidos() {
  const lista = st.filtro === 'todos' ? st.pedidos : st.pedidos.filter((p) => p.status === st.filtro);
  moldura(`
    <div class="cab-pagina"><div><h1>Agendamentos</h1><p>Confira o comprovante do Pix e confirme: a cliente recebe a confirmação no WhatsApp na hora. Ao terminar o atendimento, marque como concluído com o valor cobrado.</p></div>
      <button class="btn btn-cheio" type="button" id="novo-atend">${ico('i-mais')}Lançar atendimento</button></div>
    <div class="filtro-status" role="group" aria-label="Filtrar por status">
      ${[['pendente', 'Para conferir'], ['confirmado', 'Confirmados'], ['concluido', 'Concluídos'], ['cancelado', 'Cancelados'], ['todos', 'Todos']].map(([v, n]) => `<button class="chip" type="button" data-filtro="${v}" aria-pressed="${st.filtro === v}">${n} (${v === 'todos' ? st.pedidos.length : st.pedidos.filter((p) => p.status === v).length})</button>`).join('')}
    </div>
    ${lista.length ? `<div class="pedidos">${lista.map(cartaoPedido).join('')}</div>` : `<div class="vazio"><strong>Nada por aqui</strong>Quando alguém pedir um horário pelo site, o pedido aparece nesta lista.</div>`}
  `);
  $('#novo-atend').addEventListener('click', () => lancarAtendimento());
  $$('[data-filtro]').forEach((b) => b.addEventListener('click', () => { st.filtro = b.dataset.filtro; vPedidos(); }));
  $$('select[data-status]').forEach((sel) => sel.addEventListener('change', async () => {
    const id = sel.dataset.status; const p = st.pedidos.find((x) => x.id === id);
    sel.disabled = true;
    try {
      const r = await api('agendamentos', { method: 'PUT', body: { id, status: sel.value } });
      p.status = sel.value;
      if (r.whatsapp && r.whatsapp.enviado) { p.whatsapp_enviado_em = new Date().toISOString(); avisar('Confirmado e mensagem enviada no WhatsApp da cliente.'); }
      else if (r.whatsapp) { p.whatsapp_erro = r.whatsapp.motivo; avisar(`Confirmado. ${r.whatsapp.motivo} Use o botão Responder.`, true); }
      else avisar(`Pedido marcado como ${STATUS[sel.value].toLowerCase()}.`);
      await carregarPedidos(); vPedidos();
    } catch (e) { falha(e); sel.disabled = false; sel.value = p.status; }
  }));
  $$('[data-valor-final]').forEach((inp) => inp.addEventListener('change', async () => {
    const id = inp.dataset.valorFinal;
    const v = inp.value.trim().replace(/\./g, '').replace(',', '.');
    try { await api('agendamentos', { method: 'PUT', body: { id, valor_final: v === '' ? null : v } }); avisar('Valor cobrado salvo.'); await carregarPedidos(); } catch (e) { falha(e); }
  }));
  $$('[data-comprovante]').forEach((b) => b.addEventListener('click', () => verComprovante(st.pedidos.find((p) => p.id === b.dataset.comprovante))));
  $$('[data-apagar-pedido]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Apagar este pedido e o comprovante? Isso não pode ser desfeito.')) return;
    try { await api('agendamentos', { method: 'DELETE', query: `&id=${encodeURIComponent(b.dataset.apagarPedido)}` }); st.pedidos = st.pedidos.filter((p) => p.id !== b.dataset.apagarPedido); avisar('Pedido apagado.'); vPedidos(); } catch (e) { falha(e); }
  }));
}

function cartaoPedido(p) {
  const d = new Date(`${p.data}T12:00:00`);
  const dia = d.toLocaleDateString('pt-BR', { day: '2-digit' });
  const mes = d.toLocaleDateString('pt-BR', { month: 'short', weekday: 'short' });
  const extenso = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const fone = p.whatsapp.replace(/^55/, '');
  const msg = `Oi, ${p.nome.split(' ')[0]}! Aqui é a Letícia, do Spazio. Seu horário de ${p.servico} está confirmado para ${extenso}, às ${p.horario}.`;
  const valores = p.valor_servico !== null ? `<p class="valores"><span>Serviço <b>${dinheiro(p.valor_servico)}</b></span>${p.valor_sinal !== null ? `<span>Sinal <b>${dinheiro(p.valor_sinal)}</b></span><span>No dia <b>${dinheiro(Math.max(0, p.valor_servico - p.valor_sinal))}</b></span>` : ''}</p>` : '';
  const zap = p.whatsapp_enviado_em ? `<span class="selo on">${ico('i-whats')}Confirmação enviada ${esc(new Date(p.whatsapp_enviado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))}</span>`
    : p.whatsapp_erro && p.status === 'confirmado' ? `<span class="selo aviso">WhatsApp não enviado: ${esc(p.whatsapp_erro)}</span>` : '';
  return `<article class="pedido ${p.status === 'pendente' ? 'status-pendente' : ''}">
    <div class="quando"><b>${esc(dia)}</b><span>${esc(mes)}</span><span>${esc(p.horario)}</span></div>
    <div>
      <h3>${esc(p.nome)} ${p.origem === 'manual' ? '<span class="selo">Lançado no painel</span>' : ''}</h3>
      <p class="info">${esc(p.servico)}</p>
      <p class="info">(${esc(fone.slice(0, 2))}) ${esc(fone.slice(2, 7))}-${esc(fone.slice(7))}, pedido em ${esc(new Date(p.criado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))}</p>
      ${valores}
      ${p.observacao ? `<p class="obs">${esc(p.observacao)}</p>` : ''}
      <div class="selos">${zap}</div>
      ${p.status === 'concluido' ? `<label class="valor-final">Valor cobrado no total (R$)<input inputmode="decimal" data-valor-final="${esc(p.id)}" value="${esc(p.valor_final === null ? '' : String(p.valor_final).replace('.', ','))}"></label>` : ''}
    </div>
    <div class="lado">
      <label class="sr-only" for="st-${esc(p.id)}">Status</label>
      <select id="st-${esc(p.id)}" data-status="${esc(p.id)}">${Object.entries(STATUS).map(([v, n]) => `<option value="${v}" ${p.status === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
      ${p.comprovante_tipo ? `<button class="btn btn-linha" type="button" data-comprovante="${esc(p.id)}">${ico('i-recibo')}Comprovante</button>` : ''}
      <a class="btn btn-cheio" href="https://wa.me/${esc(p.whatsapp)}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener noreferrer">${ico('i-whats')}Responder</a>
      <button class="ico-btn perigo" type="button" data-apagar-pedido="${esc(p.id)}" aria-label="Apagar pedido de ${esc(p.nome)}">${ico('i-lixo')}</button>
    </div>
  </article>`;
}

function verComprovante(p) {
  const url = `/api/admin?r=comprovante&id=${encodeURIComponent(p.id)}`;
  const pdf = p.comprovante_tipo === 'application/pdf';
  editor.innerHTML = `<form method="dialog">
    <div class="cab"><h2 id="editor-titulo">Comprovante de ${esc(p.nome.split(' ')[0])}</h2><button class="ico-btn" type="button" data-fechar aria-label="Fechar">${ico('i-fechar')}</button></div>
    <p class="sub-s">Sinal esperado: <b>${p.valor_sinal !== null ? dinheiro(p.valor_sinal) : '–'}</b>. Confira valor, data e chave antes de confirmar.</p>
    ${pdf ? `<p>O comprovante foi enviado em PDF.</p><a class="btn btn-cheio" href="${url}" download>Baixar PDF</a>` : `<a href="${url}" target="_blank" rel="noopener"><img class="comp-img" src="${url}" alt="Comprovante do Pix enviado pela cliente"></a>`}
    <div class="rodape-ed"><button class="btn btn-linha" type="button" data-fechar>Fechar</button>
      ${p.status === 'pendente' ? `<button class="btn btn-cheio" type="button" id="confirmar-comp">Pix conferido, confirmar horário</button>` : ''}</div>
  </form>`;
  editor.showModal();
  $$('[data-fechar]', editor).forEach((b) => b.addEventListener('click', () => editor.close()));
  $('#confirmar-comp', editor)?.addEventListener('click', async () => {
    editor.close();
    const sel = $(`select[data-status="${CSS.escape(p.id)}"]`);
    if (sel) { sel.value = 'confirmado'; sel.dispatchEvent(new Event('change')); }
  });
}

function lancarAtendimento() {
  const hoje = new Date();
  const iso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
  abrirEditor(`<form>
    <div class="cab"><h2 id="editor-titulo">Lançar atendimento</h2><button class="ico-btn" type="button" data-fechar aria-label="Fechar">${ico('i-fechar')}</button></div>
    <p class="sub-s">Para clientes que marcaram pelo WhatsApp, Instagram ou no balcão. Entra no faturamento e no histórico da cliente.</p>
    <div class="campos">
      <div class="duas">
        <div><label class="rotulo" for="m-nome">Nome da cliente</label><input class="entrada" id="m-nome" name="nome" required maxlength="80"></div>
        <div><label class="rotulo" for="m-w">WhatsApp</label><input class="entrada" id="m-w" name="whatsapp" inputmode="numeric" required placeholder="(43) 99999-9999"></div>
      </div>
      <div><label class="rotulo" for="m-s">Serviço</label><input class="entrada" id="m-s" name="servico" required maxlength="120" list="lista-serv"><datalist id="lista-serv"></datalist></div>
      <div class="duas">
        <div><label class="rotulo" for="m-d">Dia</label><input class="entrada" id="m-d" name="data" type="date" required value="${iso}"></div>
        <div><label class="rotulo" for="m-h">Horário</label><input class="entrada" id="m-h" name="horario" type="time" required value="10:00"></div>
      </div>
      <div class="duas">
        <div><label class="rotulo" for="m-v">Valor (R$)</label><input class="entrada" id="m-v" name="valor" inputmode="decimal" placeholder="Ex.: 180"></div>
        <div><label class="rotulo" for="m-st">Situação</label><select class="entrada" id="m-st" name="status"><option value="concluido">Concluído (já atendi)</option><option value="confirmado">Confirmado (vai acontecer)</option></select></div>
      </div>
      <div><label class="rotulo" for="m-o">Observação</label><textarea class="entrada" id="m-o" name="observacao" maxlength="500"></textarea></div>
    </div>
    <div class="rodape-ed"><button class="btn btn-linha" type="button" data-fechar>Cancelar</button><button class="btn btn-cheio" type="submit">Salvar atendimento</button></div>
  </form>`, async (fd) => {
    const body = Object.fromEntries(fd);
    body.valor = String(body.valor || '').trim().replace(/\./g, '').replace(',', '.');
    await api('agendamentos', { method: 'POST', body });
    avisar('Atendimento lançado.');
    await irPara(st.aba);
  });
  api('servicos').then((r) => { const dl = $('#lista-serv'); if (dl) dl.innerHTML = r.servicos.map((x) => `<option value="${esc(x.nome)}">`).join(''); }).catch(() => {});
}

/* ---------- clientes ---------- */
function vClientes() {
  const hoje = new Date();
  const dias = (v) => (v ? Math.round((hoje - new Date(`${v}T12:00:00`)) / 86400000) : null);
  const termo = st.busca.toLowerCase().replace(/\D/g, '') || st.busca.toLowerCase();
  const lista = st.clientes.filter((c) => !st.busca || c.nome.toLowerCase().includes(st.busca.toLowerCase()) || (termo && c.whatsapp.includes(termo)));
  const selo = (c) => {
    if (c.proximo) return '<span class="selo on">Horário marcado</span>';
    if (c.atendimentos === 0) return '<span class="selo">Só pediu</span>';
    if (c.primeiro && dias(c.primeiro) <= 31) return '<span class="selo on">Nova</span>';
    if (c.ultimo && dias(c.ultimo) > 60) return '<span class="selo aviso">Sumida há 60+ dias</span>';
    return c.atendimentos >= 3 ? '<span class="selo on">Fiel</span>' : '';
  };
  const dataBR = (v) => (v ? new Date(`${v}T12:00:00`).toLocaleDateString('pt-BR') : '–');
  moldura(`
    <div class="cab-pagina"><div><h1>Clientes</h1><p>Todas as clientes que pediram horário ou foram lançadas no painel, com quanto já gastaram e quando voltaram. Abra uma cliente para ver o histórico e anotar preferências.</p></div>
      <button class="btn btn-cheio" type="button" id="novo-atend">${ico('i-mais')}Lançar atendimento</button></div>
    <div class="busca"><label class="sr-only" for="busca">Buscar cliente</label><input class="entrada" id="busca" type="search" placeholder="Buscar por nome ou WhatsApp" value="${esc(st.busca)}"></div>
    ${lista.length ? `<div class="tabela-wrap"><table class="tabela-cli">
      <thead><tr><th scope="col">Cliente</th><th scope="col">Atendimentos</th><th scope="col">Total</th><th scope="col">Último</th><th scope="col">Próximo</th><th scope="col"><span class="sr-only">Ações</span></th></tr></thead>
      <tbody>${lista.map((c) => `<tr>
        <td><strong>${esc(c.nome)}</strong> ${selo(c)}<small>(${esc(c.whatsapp.slice(2, 4))}) ${esc(c.whatsapp.slice(4, 9))}-${esc(c.whatsapp.slice(9))}</small></td>
        <td class="num">${c.atendimentos}</td><td class="num">${dinheiro(c.total)}</td><td>${dataBR(c.ultimo)}</td><td>${dataBR(c.proximo)}</td>
        <td><button class="btn btn-linha pequeno" type="button" data-cliente="${esc(c.whatsapp)}">Abrir</button></td></tr>`).join('')}</tbody>
    </table></div>` : `<div class="vazio"><strong>${st.busca ? 'Ninguém encontrado' : 'Nenhuma cliente ainda'}</strong>${st.busca ? 'Tente outro nome ou número.' : 'As clientes aparecem aqui quando pedem horário pelo site ou quando você lança um atendimento.'}</div>`}
  `);
  $('#novo-atend').addEventListener('click', () => lancarAtendimento());
  const busca = $('#busca');
  busca.addEventListener('input', () => { st.busca = busca.value; const pos = busca.selectionStart; vClientes(); const b = $('#busca'); b.focus(); b.setSelectionRange(pos, pos); });
  $$('[data-cliente]').forEach((b) => b.addEventListener('click', () => abrirCliente(st.clientes.find((c) => c.whatsapp === b.dataset.cliente))));
}

async function abrirCliente(c) {
  let det;
  try { det = await api('clientes', { query: `&whatsapp=${encodeURIComponent(c.whatsapp)}` }); } catch (e) { return falha(e); }
  const dataBR = (v) => new Date(`${v}T12:00:00`).toLocaleDateString('pt-BR');
  abrirEditor(`<form>
    <div class="cab"><h2 id="editor-titulo">${esc(c.nome)}</h2><button class="ico-btn" type="button" data-fechar aria-label="Fechar">${ico('i-fechar')}</button></div>
    <div class="cli-resumo"><span><b>${c.atendimentos}</b> atendimentos</span><span><b>${dinheiro(c.total)}</b> no total</span>
      <a class="btn btn-cheio pequeno" href="https://wa.me/${esc(c.whatsapp)}" target="_blank" rel="noopener noreferrer">${ico('i-whats')}WhatsApp</a></div>
    <div><span class="rotulo">Histórico</span>
      <ul class="historico">${det.historico.map((h) => `<li><span>${esc(dataBR(h.data))} ${esc(h.horario)}</span><span>${esc(h.servico)}</span><span class="selo ${h.status === 'concluido' || h.status === 'confirmado' ? 'on' : ''}">${esc(STATUS[h.status])}</span><b>${h.valor_final !== null ? dinheiro(h.valor_final) : h.valor_servico !== null ? dinheiro(h.valor_servico) : '–'}</b></li>`).join('')}</ul></div>
    <div><label class="rotulo" for="cli-notas">Anotações sobre a cliente</label><textarea class="entrada" id="cli-notas" name="notas" maxlength="2000" rows="4" placeholder="Ex.: alergia a henna, prefere sábado de manhã, tom de pigmento usado...">${esc(det.notas)}</textarea></div>
    <div class="rodape-ed"><button class="btn btn-linha" type="button" data-fechar>Fechar</button><button class="btn btn-cheio" type="submit">Salvar anotações</button></div>
  </form>`, async (fd) => {
    await api('clientes', { method: 'PUT', body: { whatsapp: c.whatsapp, notas: fd.get('notas') } });
    c.notas = fd.get('notas');
    avisar('Anotações salvas.');
  });
}

/* ---------- serviços ---------- */
const valorInput = (v) => (v === null || v === undefined ? '' : String(v).replace('.', ','));

function vServicos() {
  const cats = [...new Set(st.servicos.map((s) => s.categoria))];
  moldura(`
    <div class="cab-pagina"><div><h1>Serviços e preços</h1><p>Mude o preço direto na linha e clique em Salvar. Deixe o preço vazio para mostrar "sob consulta". As mudanças aparecem no site em até 15 segundos.</p></div>
      <button class="btn btn-cheio" type="button" id="novo-servico">${ico('i-mais')}Novo serviço</button></div>
    ${cats.length ? cats.map((c) => `<h2 class="cat-titulo">${esc(c)}</h2>
      <ul class="linhas">${st.servicos.filter((s) => s.categoria === c).map((s) => `
        <li class="linha ${s.ativo ? '' : 'inativo'}" data-id="${esc(s.id)}">
          <div><div class="nome-s">${esc(s.nome)}</div><div class="sub-s">${s.ativo ? '' : 'Oculto no site. '}${s.a_partir ? 'Mostra "a partir de". ' : ''}${s.preco_credito !== null ? `Crédito: R$ ${esc(valorInput(s.preco_credito))}. ` : ''}${s.pagamento_obs ? `${esc(s.pagamento_obs)}. ` : ''}${s.duracao_min ? `${s.duracao_min} min` : ''}</div></div>
          <div class="preco-rapido"><span class="pref">À vista R$</span><input inputmode="decimal" aria-label="Preço à vista de ${esc(s.nome)}" value="${esc(valorInput(s.preco))}" placeholder="sob consulta" data-preco="${esc(s.id)}"></div>
          <div class="acoes-linha">
            <button class="ico-btn salvar" type="button" data-salvar-preco="${esc(s.id)}" hidden>Salvar</button>
            <button class="ico-btn" type="button" data-editar="${esc(s.id)}" aria-label="Editar ${esc(s.nome)}">${ico('i-lapis')}</button>
            <button class="ico-btn perigo" type="button" data-apagar="${esc(s.id)}" aria-label="Apagar ${esc(s.nome)}">${ico('i-lixo')}</button>
          </div>
        </li>`).join('')}</ul>`).join('') : `<div class="vazio"><strong>Nenhum serviço</strong>Clique em Novo serviço para cadastrar o primeiro.</div>`}
  `);
  $('#novo-servico').addEventListener('click', () => editarServico(null));
  $$('[data-editar]').forEach((b) => b.addEventListener('click', () => editarServico(st.servicos.find((s) => s.id === b.dataset.editar))));
  $$('[data-apagar]').forEach((b) => b.addEventListener('click', async () => {
    const s = st.servicos.find((x) => x.id === b.dataset.apagar);
    if (!confirm(`Apagar "${s.nome}"? Para só esconder do site, edite e desmarque "Mostrar no site".`)) return;
    try { await api('servicos', { method: 'DELETE', query: `&id=${encodeURIComponent(s.id)}` }); st.servicos = st.servicos.filter((x) => x.id !== s.id); avisar('Serviço apagado.'); vServicos(); } catch (e) { falha(e); }
  }));
  $$('[data-preco]').forEach((inp) => {
    const id = inp.dataset.preco;
    const btn = $(`[data-salvar-preco="${CSS.escape(id)}"]`);
    const original = inp.value;
    inp.addEventListener('input', () => { const sujo = inp.value !== original; btn.hidden = !sujo; inp.parentElement.classList.toggle('sujo', sujo); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') btn.click(); });
    btn.addEventListener('click', async () => {
      const s = st.servicos.find((x) => x.id === id);
      const preco = inp.value.trim() === '' ? null : inp.value.trim().replace(/\./g, '').replace(',', '.');
      try { await api('servicos', { method: 'PUT', body: { ...s, preco } }); s.preco = preco === null ? null : Number(preco); avisar(`Preço de ${s.nome} salvo.`); vServicos(); } catch (e) { falha(e); }
    });
  });
}

function abrirEditor(html, aoSalvar) {
  editor.innerHTML = html;
  editor.showModal();
  const f = $('form', editor);
  $$('[data-fechar]', editor).forEach((b) => b.addEventListener('click', () => editor.close()));
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', f); btn.disabled = true;
    try { await aoSalvar(new FormData(f)); editor.close(); } catch (ex) { falha(ex); } finally { btn.disabled = false; }
  });
  setTimeout(() => { const i = $('input, textarea', f); i && i.focus(); }, 30);
}

function editarServico(s) {
  const cats = [...new Set(st.servicos.map((x) => x.categoria))];
  abrirEditor(`<form>
    <div class="cab"><h2 id="editor-titulo">${s ? 'Editar serviço' : 'Novo serviço'}</h2><button class="ico-btn" type="button" data-fechar aria-label="Fechar">${ico('i-fechar')}</button></div>
    <div class="campos">
      <div><label class="rotulo" for="e-nome">Nome do serviço</label><input class="entrada" id="e-nome" name="nome" required maxlength="100" value="${esc(s?.nome)}"></div>
      <div><label class="rotulo" for="e-cat">Categoria</label><input class="entrada" id="e-cat" name="categoria" required maxlength="60" list="lista-cats" value="${esc(s?.categoria)}"><datalist id="lista-cats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div>
      <div><label class="rotulo" for="e-desc">Descrição</label><textarea class="entrada" id="e-desc" name="descricao" maxlength="400">${esc(s?.descricao)}</textarea></div>
      <div class="duas">
        <div><label class="rotulo" for="e-preco">Preço à vista (R$)</label><input class="entrada" id="e-preco" name="preco" inputmode="decimal" placeholder="vazio = sob consulta" value="${esc(valorInput(s?.preco))}"></div>
        <div><label class="rotulo" for="e-cred">Preço no crédito (R$)</label><input class="entrada" id="e-cred" name="preco_credito" inputmode="decimal" placeholder="vazio = não mostrar" value="${esc(valorInput(s?.preco_credito))}"></div>
      </div>
      <div class="duas">
        <div><label class="rotulo" for="e-obs">Observação de pagamento</label><input class="entrada" id="e-obs" name="pagamento_obs" maxlength="120" placeholder="Ex.: 4x de R$ 157,90 no cartão" value="${esc(s?.pagamento_obs)}"></div>
        <div><label class="rotulo" for="e-dur">Duração (minutos)</label><input class="entrada" id="e-dur" name="duracao_min" type="number" min="5" max="720" value="${esc(s?.duracao_min ?? '')}"></div>
      </div>
      <div class="duas">
        <label class="check-linha"><input type="checkbox" name="a_partir" ${s?.a_partir ? 'checked' : ''}>Mostrar "a partir de"</label>
        <label class="check-linha"><input type="checkbox" name="ativo" ${!s || s.ativo ? 'checked' : ''}>Mostrar no site</label>
      </div>
      <div><label class="rotulo" for="e-ordem">Ordem na lista</label><input class="entrada" id="e-ordem" name="ordem" type="number" min="0" max="9999" value="${esc(s?.ordem ?? (st.servicos.length + 1) * 10)}"></div>
    </div>
    <div class="rodape-ed"><button class="btn btn-linha" type="button" data-fechar>Cancelar</button><button class="btn btn-cheio" type="submit">Salvar serviço</button></div>
  </form>`, async (fd) => {
    const precoTxt = String(fd.get('preco') || '').trim();
    const credTxt = String(fd.get('preco_credito') || '').trim();
    const body = {
      id: s?.id, nome: fd.get('nome'), categoria: fd.get('categoria'), descricao: fd.get('descricao'),
      preco: precoTxt === '' ? null : precoTxt.replace(/\./g, '').replace(',', '.'),
      preco_credito: credTxt === '' ? null : credTxt.replace(/\./g, '').replace(',', '.'), pagamento_obs: fd.get('pagamento_obs') || '',
      duracao_min: fd.get('duracao_min'), a_partir: fd.get('a_partir') === 'on', ativo: fd.get('ativo') === 'on', ordem: fd.get('ordem') || 0,
    };
    await api('servicos', { method: s ? 'PUT' : 'POST', body });
    st.servicos = (await api('servicos')).servicos;
    avisar(s ? 'Serviço atualizado.' : 'Serviço criado.');
    vServicos();
  });
}

/* ---------- robô ---------- */
function vRobo() {
  const c = st.config;
  moldura(`
    <div class="cab-pagina"><div><h1>Robô Mel</h1><p>A Mel procura as palavras-chave na mensagem da cliente e responde com o texto que você cadastrar. Ela também reconhece sozinha o nome dos serviços e responde o preço.</p></div>
      <button class="btn btn-cheio" type="button" id="nova-resp">${ico('i-mais')}Nova pergunta</button></div>
    <div class="robo-grade">
      <div>
        <section class="cartao">
          <h2>Jeito da Mel</h2>
          <form id="f-robo" class="campos">
            <div><label class="rotulo" for="r-nome">Nome do robô</label><input class="entrada" id="r-nome" name="robo_nome" maxlength="30" value="${esc(c.robo_nome)}"></div>
            <div><label class="rotulo" for="r-ola">Mensagem de boas-vindas</label><textarea class="entrada" id="r-ola" name="robo_saudacao" maxlength="600">${esc(c.robo_saudacao)}</textarea></div>
            <div><label class="rotulo" for="r-fb">Quando não entender a pergunta</label><textarea class="entrada" id="r-fb" name="robo_fallback" maxlength="600">${esc(c.robo_fallback)}</textarea></div>
            <div><button class="btn btn-cheio" type="submit">Salvar</button></div>
          </form>
        </section>
        <section class="cartao">
          <h2>Perguntas e respostas</h2>
          <p class="dicas-tokens">Dentro da resposta você pode usar: <code>{{agendar}}</code> botão de agendar, <code>{{whatsapp}}</code> botão do WhatsApp, <code>{{precos}}</code> tabela de preços, <code>{{endereco}}</code>, <code>{{horario}}</code>, <code>{{comochegar}}</code> e <code>{{instagram}}</code>. Separe as palavras-chave por vírgula; acentos e maiúsculas não importam.</p>
          <ul class="linhas lista-resp">
            ${st.respostas.map((r) => `<li class="linha ${r.ativo ? '' : 'inativo'}">
              <div>
                <div class="nome-s">${esc(r.titulo)}</div>
                <div class="selos">${r.botao_rapido ? '<span class="selo on">Botão rápido</span>' : ''}${r.ativo ? '' : '<span class="selo">Desligada</span>'}</div>
                <div class="palavras">${String(r.palavras).split(',').map((p) => p.trim()).filter(Boolean).slice(0, 10).map((p) => `<span>${esc(p)}</span>`).join('')}</div>
                <p class="resp-prev">${esc(r.resposta)}</p>
              </div>
              <div class="acoes-linha">
                <button class="ico-btn" type="button" data-editar-r="${esc(r.id)}" aria-label="Editar ${esc(r.titulo)}">${ico('i-lapis')}</button>
                <button class="ico-btn perigo" type="button" data-apagar-r="${esc(r.id)}" aria-label="Apagar ${esc(r.titulo)}">${ico('i-lixo')}</button>
              </div>
            </li>`).join('')}
          </ul>
        </section>
      </div>
      <section class="teste" aria-label="Testar a Mel">
        <div class="mel-painel" id="teste-mel">
          <div class="mel-cab"><span class="mel-avatar" aria-hidden="true">${esc((c.robo_nome || 'M').charAt(0).toUpperCase())}</span><div><h2>Teste a ${esc(c.robo_nome || 'Mel')}</h2><p>Simulação com os dados salvos</p></div></div>
          <div class="mel-msgs" id="t-msgs" role="log" aria-live="polite"></div>
          <form class="mel-form" id="t-form"><input id="t-in" placeholder="Ex.: quanto custa a sobrancelha?" aria-label="Mensagem de teste" maxlength="300"><button type="submit" aria-label="Enviar">${ico('i-enviar')}</button></form>
        </div>
      </section>
    </div>
  `);

  $('#f-robo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try { await api('config', { method: 'PUT', body: Object.fromEntries(fd) }); st.config = { ...st.config, ...Object.fromEntries(fd) }; avisar('Mel atualizada.'); vRobo(); } catch (ex) { falha(ex); }
  });
  $('#nova-resp').addEventListener('click', () => editarResposta(null));
  $$('[data-editar-r]').forEach((b) => b.addEventListener('click', () => editarResposta(st.respostas.find((r) => r.id === b.dataset.editarR))));
  $$('[data-apagar-r]').forEach((b) => b.addEventListener('click', async () => {
    const r = st.respostas.find((x) => x.id === b.dataset.apagarR);
    if (!confirm(`Apagar a pergunta "${r.titulo}"?`)) return;
    try { await api('robo', { method: 'DELETE', query: `&id=${encodeURIComponent(r.id)}` }); st.respostas = st.respostas.filter((x) => x.id !== r.id); avisar('Pergunta apagada.'); vRobo(); } catch (e) { falha(e); }
  }));
  ligarTeste();
}

function ligarTeste() {
  const c = st.config;
  const motor = criarMotor({
    servicos: st.servicos.filter((s) => s.ativo),
    robo: { nome: c.robo_nome, saudacao: c.robo_saudacao, fallback: c.robo_fallback, respostas: st.respostas.filter((r) => r.ativo) },
    salao: { whatsapp: c.whatsapp, instagram: c.instagram, endereco: c.endereco, horario: c.horario },
  });
  const lista = $('#t-msgs');
  const bolha = (quem, partes) => {
    const d = document.createElement('div');
    d.className = `msg ${quem === 'cliente' ? 'cliente' : 'mel-fala'}`;
    if (typeof partes === 'string') { const p = document.createElement('p'); p.textContent = partes; d.append(p); }
    else for (const p of partes) {
      if (p.tipo === 'texto') { const n = document.createElement('p'); n.textContent = p.valor; d.append(n); }
      if (p.tipo === 'tabela') { const ul = document.createElement('ul'); ul.className = 'tabela'; for (const it of p.itens) { const li = document.createElement('li'); if (it.cat) { li.className = 'cat'; li.textContent = it.cat; } else { const a = document.createElement('span'); a.textContent = it.nome; const b = document.createElement('b'); b.textContent = it.valor; li.append(a, b); } ul.append(li); } d.append(ul); }
      if (p.tipo === 'acoes') { const box = document.createElement('div'); box.className = 'acoes'; for (const a of p.itens) { const s = document.createElement('span'); s.className = `acao${a.cheia ? ' cheia' : ''}`; s.textContent = a.rotulo; box.append(s); } d.append(box); }
    }
    lista.append(d); lista.scrollTop = lista.scrollHeight;
  };
  bolha('mel', motor.saudacao());
  $('#t-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#t-in').value.trim(); if (!v) return;
    $('#t-in').value = '';
    bolha('cliente', v); bolha('mel', motor.responder(v));
  });
}

function editarResposta(r) {
  abrirEditor(`<form>
    <div class="cab"><h2 id="editor-titulo">${r ? 'Editar pergunta' : 'Nova pergunta'}</h2><button class="ico-btn" type="button" data-fechar aria-label="Fechar">${ico('i-fechar')}</button></div>
    <div class="campos">
      <div><label class="rotulo" for="q-t">Título (aparece no botão rápido)</label><input class="entrada" id="q-t" name="titulo" required maxlength="80" value="${esc(r?.titulo)}" placeholder="Ex.: Formas de pagamento"></div>
      <div><label class="rotulo" for="q-p">Palavras-chave, separadas por vírgula</label><textarea class="entrada" id="q-p" name="palavras" maxlength="600" placeholder="pix, cartão, parcelar, pagamento">${esc(r?.palavras)}</textarea></div>
      <div><label class="rotulo" for="q-r">Resposta da Mel</label><textarea class="entrada" id="q-r" name="resposta" required maxlength="1200" rows="5">${esc(r?.resposta)}</textarea>
        <p class="dicas-tokens">Atalhos: <code>{{agendar}}</code> <code>{{whatsapp}}</code> <code>{{precos}}</code> <code>{{endereco}}</code> <code>{{horario}}</code> <code>{{comochegar}}</code> <code>{{instagram}}</code></p></div>
      <div class="duas">
        <label class="check-linha"><input type="checkbox" name="botao_rapido" ${r?.botao_rapido ? 'checked' : ''}>Mostrar como botão rápido</label>
        <label class="check-linha"><input type="checkbox" name="ativo" ${!r || r.ativo ? 'checked' : ''}>Ligada</label>
      </div>
      <div><label class="rotulo" for="q-o">Ordem</label><input class="entrada" id="q-o" name="ordem" type="number" min="0" max="9999" value="${esc(r?.ordem ?? (st.respostas.length + 1) * 10)}"></div>
    </div>
    <div class="rodape-ed"><button class="btn btn-linha" type="button" data-fechar>Cancelar</button><button class="btn btn-cheio" type="submit">Salvar pergunta</button></div>
  </form>`, async (fd) => {
    const body = { id: r?.id, titulo: fd.get('titulo'), palavras: fd.get('palavras'), resposta: fd.get('resposta'), botao_rapido: fd.get('botao_rapido') === 'on', ativo: fd.get('ativo') === 'on', ordem: fd.get('ordem') || 0 };
    await api('robo', { method: r ? 'PUT' : 'POST', body });
    st.respostas = (await api('robo')).respostas;
    avisar(r ? 'Pergunta atualizada.' : 'Pergunta criada.');
    vRobo();
  });
}

/* ---------- Pix e dados do salão ---------- */
function vSalao() {
  const c = st.config;
  moldura(`
    <div class="cab-pagina"><div><h1>Pix e dados do salão</h1><p>A chave Pix recebe o sinal dos agendamentos do site. Os dados do salão aparecem no rodapé, na página Como chegar, nos botões de WhatsApp e nas respostas da Mel.</p></div></div>
    <section class="cartao">
      <h2>Pix do sinal</h2>
      <form id="f-pix" class="campos">
        <div class="duas">
          <div><label class="rotulo" for="p-c">Chave Pix</label><input class="entrada" id="p-c" name="pix_chave" maxlength="77" required value="${esc(c.pix_chave)}" placeholder="Celular, CPF, CNPJ, e-mail ou chave aleatória"></div>
          <div><label class="rotulo" for="p-s">Sinal para agendar (%)</label><input class="entrada" id="p-s" name="sinal_percentual" type="number" min="0" max="100" required value="${esc(c.sinal_percentual)}"></div>
        </div>
        <div class="duas">
          <div><label class="rotulo" for="p-n">Nome de quem recebe</label><input class="entrada" id="p-n" name="pix_nome" maxlength="25" value="${esc(c.pix_nome)}"></div>
          <div><label class="rotulo" for="p-ci">Cidade</label><input class="entrada" id="p-ci" name="pix_cidade" maxlength="15" value="${esc(c.pix_cidade)}"></div>
        </div>
        <p class="dica" id="p-ex"></p>
        <p class="dica">Celular vai com DDD (ex.: +5543996071424). Confira a chave fazendo um Pix de teste de R$ 1 pelo site antes de divulgar.</p>
        <div><button class="btn btn-cheio" type="submit">Salvar Pix</button></div>
      </form>
    </section>
    <section class="cartao">
      <h2>Dados do salão</h2>
      <form id="f-salao" class="campos">
        <div class="duas">
          <div><label class="rotulo" for="s-w">WhatsApp do salão (55 + DDD + número)</label><input class="entrada" id="s-w" name="whatsapp" inputmode="numeric" maxlength="13" value="${esc(c.whatsapp)}"></div>
          <div><label class="rotulo" for="s-i">Instagram (sem @)</label><input class="entrada" id="s-i" name="instagram" maxlength="60" value="${esc(c.instagram)}"></div>
        </div>
        <div><label class="rotulo" for="s-e">Endereço</label><input class="entrada" id="s-e" name="endereco" maxlength="200" value="${esc(c.endereco)}"></div>
        <div><label class="rotulo" for="s-h">Horário de atendimento</label><textarea class="entrada" id="s-h" name="horario" maxlength="400">${esc(c.horario)}</textarea></div>
        <div><label class="rotulo" for="s-c">CNPJ (aparece no rodapé e nas políticas)</label><input class="entrada" id="s-c" name="cnpj" maxlength="20" value="${esc(c.cnpj)}" placeholder="00.000.000/0000-00"></div>
        <div><button class="btn btn-cheio" type="submit">Salvar dados</button></div>
      </form>
    </section>`);
  const ex = () => { const p = Number($('#p-s').value) || 0; $('#p-ex').textContent = `Exemplo: num serviço de R$ 600, a cliente paga ${dinheiro(600 * p / 100)} de sinal no Pix e ${dinheiro(600 - 600 * p / 100)} no dia.`; };
  $('#p-s').addEventListener('input', ex); ex();
  const salvar = (id, msg) => $(id).addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try { await api('config', { method: 'PUT', body: fd }); st.config = { ...st.config, ...fd }; avisar(msg); } catch (ex2) { falha(ex2); }
  });
  salvar('#f-pix', 'Pix salvo. O site já usa a nova chave.');
  salvar('#f-salao', 'Dados do salão salvos.');
}

/* ---------- WhatsApp ---------- */
const ESTADOS = {
  WORKING: ['Conectado', 'on'], SCAN_QR_CODE: ['Aguardando leitura do QR Code', 'aviso'], STARTING: ['Iniciando...', 'aviso'],
  DESCONECTADO: ['Desconectado', ''], STOPPED: ['Desconectado', ''], FAILED: ['Falhou, conecte de novo', 'erro'],
  SEM_SERVIDOR: ['Servidor ainda não configurado', ''], OFFLINE: ['Servidor fora do ar', 'erro'], CHAVE_INVALIDA: ['Chave do servidor inválida', 'erro'], ERRO: ['Erro no servidor', 'erro'],
};
const EXEMPLO = { nome: 'Ana Paula', servico: 'Design de sobrancelhas', data: '2026-12-19', horario: '14:30', valor_servico: 60, valor_sinal: 18 };
function previaMensagem(modelo) {
  const d = new Date(`${EXEMPLO.data}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
  const t = { nome: 'Ana', servico: EXEMPLO.servico, data: d, hora: EXEMPLO.horario, sinal: dinheiro(EXEMPLO.valor_sinal), valor: dinheiro(EXEMPLO.valor_servico), restante: dinheiro(EXEMPLO.valor_servico - EXEMPLO.valor_sinal) };
  return String(modelo || '').replace(/\{(nome|servico|data|hora|sinal|valor|restante)\}/g, (_, k) => t[k]);
}

function vWhats() {
  const w = st.wa;
  const [rot, cls] = ESTADOS[w.estado] || [w.estado, ''];
  const conectado = w.estado === 'WORKING';
  moldura(`
    <div class="cab-pagina"><div><h1>WhatsApp</h1><p>Conecte o WhatsApp do salão lendo o QR Code. Quando você confirmar um agendamento, a cliente recebe a mensagem de confirmação na hora, com simulação de digitação.</p></div></div>
    <div class="wa-grade">
      <section class="cartao">
        <h2>Conexão</h2>
        <p class="estado-wa"><span class="ponto ${cls}"></span>${esc(rot)}${conectado && w.conta ? `: <b>${esc(w.conta.nome || '')} +${esc(w.conta.numero)}</b>` : ''}</p>
        ${w.erro ? `<p class="sub-s">${esc(w.erro)}</p>` : ''}
        ${w.qr ? `<div class="wa-qr"><img src="${w.qr}" alt="QR Code para conectar o WhatsApp" width="264" height="264"><ol><li>Abra o WhatsApp do salão no celular.</li><li>Toque em Aparelhos conectados e depois em Conectar aparelho.</li><li>Aponte a câmera para este QR Code.</li></ol></div>` : ''}
        <div class="acoes-wa">
          ${w.configurado && !conectado && w.estado !== 'SCAN_QR_CODE' ? `<button class="btn btn-cheio" type="button" id="wa-conectar">${ico('i-qr')}Gerar QR Code</button>` : ''}
          ${conectado || w.estado === 'SCAN_QR_CODE' ? `<button class="btn btn-linha" type="button" id="wa-sair">Desconectar</button>` : ''}
        </div>
        ${conectado ? `<form id="f-teste" class="teste-wa"><label class="rotulo" for="wa-num">Enviar mensagem de teste para</label><div class="linha-teste"><input class="entrada" id="wa-num" inputmode="numeric" placeholder="(43) 99999-9999" required><button class="btn btn-linha" type="submit">Enviar teste</button></div></form>` : ''}
        ${w.origem === 'servidor' ? `<p class="sub-s">Servidor: ${esc(w.servidor)} (definido na Vercel).</p>` : `
        <details class="servidor" ${w.configurado ? '' : 'open'}>
          <summary>Servidor do conector</summary>
          <form id="f-servidor" class="campos">
            <p class="dica">Endereço público do servidor WAHA (WhatsApp HTTP API) que mantém o WhatsApp conectado, e a chave de acesso dele. A chave fica guardada só no servidor do site.</p>
            <div><label class="rotulo" for="wa-url">Endereço do servidor</label><input class="entrada" id="wa-url" name="url" type="url" placeholder="https://whatsapp.seudominio.com.br" value="${esc(w.servidor ? `https://${w.servidor}` : '')}"></div>
            <div><label class="rotulo" for="wa-key">Chave de acesso (X-Api-Key)</label><input class="entrada" id="wa-key" name="chave" type="password" autocomplete="off" placeholder="${w.tem_chave ? 'Chave salva. Digite para trocar' : 'Cole a chave aqui'}"></div>
            <div><button class="btn btn-cheio" type="submit">Salvar servidor</button></div>
          </form>
        </details>`}
      </section>
      <section class="cartao">
        <h2>Mensagem de confirmação</h2>
        <form id="f-msg" class="campos">
          <label class="check-linha"><input type="checkbox" name="wa_auto" ${w.auto ? 'checked' : ''}>Enviar automaticamente quando eu confirmar um agendamento</label>
          <div><label class="rotulo" for="wa-msg">Texto</label><textarea class="entrada" id="wa-msg" name="wa_mensagem" rows="6" maxlength="700">${esc(w.mensagem)}</textarea>
            <p class="dicas-tokens">Use: <code>{nome}</code> <code>{servico}</code> <code>{data}</code> <code>{hora}</code> <code>{sinal}</code> <code>{valor}</code> <code>{restante}</code></p></div>
          <div><span class="rotulo">Como a cliente vai receber</span><div class="bolha-wa" id="wa-prev"></div></div>
          <div><button class="btn btn-cheio" type="submit">Salvar mensagem</button></div>
        </form>
      </section>
    </div>`);
  const prev = () => { $('#wa-prev').textContent = previaMensagem($('#wa-msg').value); };
  $('#wa-msg').addEventListener('input', prev); prev();
  $('#f-msg').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try { await api('config', { method: 'PUT', body: { wa_mensagem: fd.get('wa_mensagem'), wa_auto: fd.get('wa_auto') === 'on' } }); w.mensagem = fd.get('wa_mensagem'); w.auto = fd.get('wa_auto') === 'on'; avisar('Mensagem salva.'); } catch (ex) { falha(ex); }
  });
  $('#f-servidor')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try { await api('whatsapp', { method: 'PUT', body: fd }); avisar('Servidor salvo.'); await irPara('whatsapp'); } catch (ex) { falha(ex); }
  });
  $('#wa-conectar')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    try { await api('whatsapp', { method: 'POST', body: { acao: 'conectar' } }); avisar('Gerando QR Code...'); setTimeout(() => irPara('whatsapp'), 2500); } catch (ex) { falha(ex); e.target.disabled = false; }
  });
  $('#wa-sair')?.addEventListener('click', async () => {
    if (!confirm('Desconectar o WhatsApp? As confirmações automáticas param até você conectar de novo.')) return;
    try { await api('whatsapp', { method: 'POST', body: { acao: 'desconectar' } }); avisar('WhatsApp desconectado.'); await irPara('whatsapp'); } catch (ex) { falha(ex); }
  });
  $('#f-teste')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button', e.target); btn.disabled = true;
    try { await api('whatsapp', { method: 'POST', body: { acao: 'teste', numero: $('#wa-num').value } }); avisar('Mensagem de teste enviada.'); } catch (ex) { falha(ex); } finally { btn.disabled = false; }
  });
  // enquanto espera a leitura do QR, atualiza sozinho
  if (['SCAN_QR_CODE', 'STARTING'].includes(w.estado)) {
    timerWa = setTimeout(async () => {
      if (st.aba !== 'whatsapp') return;
      try { st.wa = await api('whatsapp'); if (st.aba === 'whatsapp') vWhats(); if (st.wa.estado === 'WORKING') avisar('WhatsApp conectado!'); } catch {}
    }, 4000);
  }
}

/* ---------- conta ---------- */
function vConta() {
  moldura(`
    <div class="cab-pagina"><div><h1>Conta e senha</h1><p>Você está conectada como <strong>${esc(st.me.usuario)}</strong>. A sessão dura até 8 horas.</p></div></div>
    <section class="cartao">
      <h2>Trocar senha</h2>
      <form id="f-senha" class="campos" novalidate>
        <input type="text" name="usuario" autocomplete="username" value="${esc(st.me.usuario)}" hidden>
        <div><label class="rotulo" for="c-a">Senha atual</label><input class="entrada" id="c-a" name="atual" type="password" autocomplete="current-password" required></div>
        <div class="duas">
          <div><label class="rotulo" for="c-n">Nova senha</label><input class="entrada" id="c-n" name="nova" type="password" autocomplete="new-password" minlength="10" required aria-describedby="c-dica"></div>
          <div><label class="rotulo" for="c-c">Repita a nova senha</label><input class="entrada" id="c-c" name="confirma" type="password" autocomplete="new-password" required></div>
        </div>
        <p class="dica" id="c-dica">Use pelo menos 10 caracteres, com letras e números. Ao trocar, outros aparelhos conectados saem da conta.</p>
        <div><button class="btn btn-cheio" type="submit">Trocar senha</button></div>
      </form>
    </section>`);
  $('#f-senha').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    if (fd.nova !== fd.confirma) return avisar('As duas senhas novas não são iguais.', true);
    try { await api('senha', { method: 'POST', body: { atual: fd.atual, nova: fd.nova } }); st.me.senha_padrao = false; avisar('Senha trocada com sucesso.'); vConta(); } catch (ex) { falha(ex); }
  });
}

void precoTexto;
iniciarPainel();
