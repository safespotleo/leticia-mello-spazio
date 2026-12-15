import { criarMotor, precoTexto } from './mel-motor.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = (id) => `<svg class="icone" aria-hidden="true"><use href="#${id}"/></svg>`;
const app = $('#app');
const editor = $('#editor');

let st = { aba: 'agendamentos', me: null, servicos: [], respostas: [], config: {}, pedidos: [], filtro: 'pendente' };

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
  ['agendamentos', 'Agendamentos', 'i-calendario'],
  ['servicos', 'Serviços e preços', 'i-tag'],
  ['robo', 'Robô Mel', 'i-chat'],
  ['salao', 'Dados do salão', 'i-loja'],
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
  try {
    if (aba === 'agendamentos') await carregarPedidos();
    if (aba === 'servicos') st.servicos = (await api('servicos')).servicos;
    if (aba === 'robo') { const [r, c, s] = await Promise.all([api('robo'), api('config'), api('servicos')]); st.respostas = r.respostas; st.config = c.config; st.servicos = s.servicos; }
    if (aba === 'salao') st.config = (await api('config')).config;
  } catch (e) { return falha(e); }
  ({ agendamentos: vPedidos, servicos: vServicos, robo: vRobo, salao: vSalao, conta: vConta })[aba]();
}

async function carregarPedidos() { st.pedidos = (await api('agendamentos')).agendamentos; }

async function iniciarPainel() {
  try { st.me = await api('me'); } catch (e) { if (e.message !== 'sessao') telaLogin(); return; }
  await irPara(st.me.senha_padrao ? 'conta' : 'agendamentos');
}

/* ---------- agendamentos ---------- */
const STATUS = { pendente: 'Pendente', confirmado: 'Confirmado', concluido: 'Concluído', cancelado: 'Cancelado' };

function vPedidos() {
  const lista = st.filtro === 'todos' ? st.pedidos : st.pedidos.filter((p) => p.status === st.filtro);
  moldura(`
    <div class="cab-pagina"><div><h1>Agendamentos</h1><p>Pedidos feitos pelo site. Confirme com a cliente pelo WhatsApp e atualize o status aqui.</p></div></div>
    <div class="filtro-status" role="group" aria-label="Filtrar por status">
      ${[['pendente', 'Pendentes'], ['confirmado', 'Confirmados'], ['concluido', 'Concluídos'], ['cancelado', 'Cancelados'], ['todos', 'Todos']].map(([v, n]) => `<button class="chip" type="button" data-filtro="${v}" aria-pressed="${st.filtro === v}">${n} (${v === 'todos' ? st.pedidos.length : st.pedidos.filter((p) => p.status === v).length})</button>`).join('')}
    </div>
    ${lista.length ? `<div class="pedidos">${lista.map(cartaoPedido).join('')}</div>` : `<div class="vazio"><strong>Nada por aqui</strong>Quando alguém pedir um horário pelo site, o pedido aparece nesta lista.</div>`}
  `);
  $$('[data-filtro]').forEach((b) => b.addEventListener('click', () => { st.filtro = b.dataset.filtro; vPedidos(); }));
  $$('select[data-status]').forEach((s) => s.addEventListener('change', async () => {
    try { await api('agendamentos', { method: 'PUT', body: { id: s.dataset.status, status: s.value } }); const p = st.pedidos.find((x) => x.id === s.dataset.status); p.status = s.value; avisar(`Pedido marcado como ${STATUS[s.value].toLowerCase()}.`); vPedidos(); } catch (e) { falha(e); }
  }));
  $$('[data-apagar-pedido]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Apagar este pedido? Isso não pode ser desfeito.')) return;
    try { await api('agendamentos', { method: 'DELETE', query: `&id=${encodeURIComponent(b.dataset.apagarPedido)}` }); st.pedidos = st.pedidos.filter((p) => p.id !== b.dataset.apagarPedido); avisar('Pedido apagado.'); vPedidos(); } catch (e) { falha(e); }
  }));
}

function cartaoPedido(p) {
  const d = new Date(`${p.data}T12:00:00`);
  const dia = d.toLocaleDateString('pt-BR', { day: '2-digit' });
  const mes = d.toLocaleDateString('pt-BR', { month: 'short', weekday: 'short' });
  const extenso = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const fone = p.whatsapp.replace(/^55/, '');
  const msg = `Oi, ${p.nome.split(' ')[0]}! Aqui é a Letícia, do Spazio. Recebi seu pedido de ${p.servico} para ${extenso}, às ${p.horario}. Posso confirmar?`;
  return `<article class="pedido ${p.status === 'pendente' ? 'status-pendente' : ''}">
    <div class="quando"><b>${esc(dia)}</b><span>${esc(mes)}</span><span>${esc(p.horario)}</span></div>
    <div>
      <h3>${esc(p.nome)}</h3>
      <p class="info">${esc(p.servico)}</p>
      <p class="info">(${esc(fone.slice(0, 2))}) ${esc(fone.slice(2))}, pedido em ${esc(new Date(p.criado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))}</p>
      ${p.observacao ? `<p class="obs">${esc(p.observacao)}</p>` : ''}
    </div>
    <div class="lado">
      <label class="sr-only" for="st-${esc(p.id)}">Status</label>
      <select id="st-${esc(p.id)}" data-status="${esc(p.id)}">${Object.entries(STATUS).map(([v, n]) => `<option value="${v}" ${p.status === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <a class="btn btn-cheio" href="https://wa.me/${esc(p.whatsapp)}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener noreferrer">${ico('i-whats')}Responder</a>
      <button class="ico-btn perigo" type="button" data-apagar-pedido="${esc(p.id)}" aria-label="Apagar pedido de ${esc(p.nome)}">${ico('i-lixo')}</button>
    </div>
  </article>`;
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
          <div><div class="nome-s">${esc(s.nome)}</div><div class="sub-s">${s.ativo ? '' : 'Oculto no site. '}${s.a_partir ? 'Mostra "a partir de". ' : ''}${s.duracao_min ? `${s.duracao_min} min` : ''}</div></div>
          <div class="preco-rapido"><span class="pref">R$</span><input inputmode="decimal" aria-label="Preço de ${esc(s.nome)}" value="${esc(valorInput(s.preco))}" placeholder="sob consulta" data-preco="${esc(s.id)}"></div>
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
        <div><label class="rotulo" for="e-preco">Preço (R$)</label><input class="entrada" id="e-preco" name="preco" inputmode="decimal" placeholder="vazio = sob consulta" value="${esc(valorInput(s?.preco))}"></div>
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
    const body = {
      id: s?.id, nome: fd.get('nome'), categoria: fd.get('categoria'), descricao: fd.get('descricao'),
      preco: precoTxt === '' ? null : precoTxt.replace(/\./g, '').replace(',', '.'),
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

/* ---------- dados do salão ---------- */
function vSalao() {
  const c = st.config;
  moldura(`
    <div class="cab-pagina"><div><h1>Dados do salão</h1><p>Aparecem no rodapé, na página Como chegar, nos botões de WhatsApp e nas respostas da Mel.</p></div></div>
    <section class="cartao">
      <form id="f-salao" class="campos">
        <div class="duas">
          <div><label class="rotulo" for="s-w">WhatsApp (55 + DDD + número)</label><input class="entrada" id="s-w" name="whatsapp" inputmode="numeric" maxlength="13" value="${esc(c.whatsapp)}"></div>
          <div><label class="rotulo" for="s-i">Instagram (sem @)</label><input class="entrada" id="s-i" name="instagram" maxlength="60" value="${esc(c.instagram)}"></div>
        </div>
        <div><label class="rotulo" for="s-e">Endereço</label><input class="entrada" id="s-e" name="endereco" maxlength="200" value="${esc(c.endereco)}"></div>
        <div><label class="rotulo" for="s-h">Horário de atendimento</label><textarea class="entrada" id="s-h" name="horario" maxlength="400">${esc(c.horario)}</textarea></div>
        <div><label class="rotulo" for="s-c">CNPJ (aparece no rodapé e nas políticas)</label><input class="entrada" id="s-c" name="cnpj" maxlength="20" value="${esc(c.cnpj)}" placeholder="00.000.000/0000-00"></div>
        <div><button class="btn btn-cheio" type="submit">Salvar dados</button></div>
      </form>
    </section>`);
  $('#f-salao').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try { await api('config', { method: 'PUT', body: fd }); st.config = { ...st.config, ...fd }; avisar('Dados do salão salvos.'); } catch (ex) { falha(ex); }
  });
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
