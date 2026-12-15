import { criarMotor } from './mel-motor.js';

const CHAVE = 'lm_mel_v1';

function el(tag, attrs = {}, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v === null || v === undefined) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos) if (f) n.append(f);
  return n;
}

function icone(id) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', 'icone'); s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', `#${id}`); s.append(u); return s;
}

export function montarMel(dados, { navegar }) {
  const motor = criarMotor(dados);
  const raiz = document.getElementById('mel-raiz');
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const movel = () => matchMedia('(max-width: 640px)').matches;

  let estado = { aberto: false, msgs: [], teaserFechado: false };
  try { const s = JSON.parse(sessionStorage.getItem(CHAVE) || 'null'); if (s && Array.isArray(s.msgs)) estado = { ...estado, ...s }; } catch {}
  const salvar = () => { try { sessionStorage.setItem(CHAVE, JSON.stringify({ ...estado, msgs: estado.msgs.slice(-60) })); } catch {} };

  const inicial = motor.nome.trim().charAt(0).toUpperCase() || 'M';

  const avatar = (classe = '') => el('span', { class: `mel-avatar ${classe}`, 'aria-hidden': 'true', text: inicial });

  const botao = el('button', { class: 'mel-botao', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'mel-painel' },
    (() => { const a = avatar(); a.append(el('span', { class: 'mel-online' })); return a; })(),
    el('span', { class: 'mel-rotulo', text: `Fale com a ${motor.nome}` }));

  const teaserX = el('button', { class: 'x', type: 'button', 'aria-label': 'Dispensar mensagem' }, icone('i-fechar'));
  const teaserAbrir = el('button', { class: 'abrir', type: 'button', 'aria-label': `Abrir conversa com a ${motor.nome}` },
    el('span', { class: 'teaser-cab' }, avatar('pequeno'), el('strong', { text: motor.nome })),
    el('span', { class: 'teaser-txt', text: 'Oi! Posso te mostrar os valores, onde fica o Spazio ou já encaminhar seu horário.' }));
  const teaserChips = el('div', { class: 'teaser-chips', role: 'group', 'aria-label': 'Perguntas rápidas' });
  for (const r of motor.rapidas().slice(0, 3)) {
    const b = el('button', { type: 'button', text: r.titulo });
    b.addEventListener('click', () => { abrir({ foco: false }); perguntar(r.titulo, r.id); });
    teaserChips.append(b);
  }
  const teaser = el('div', { class: 'mel-teaser', role: 'status' }, teaserAbrir, teaserChips, teaserX);

  const lista = el('div', { class: 'mel-msgs', role: 'log', 'aria-live': 'polite', 'aria-label': 'Mensagens' });
  const rapidas = el('div', { class: 'mel-rapidas', role: 'group', 'aria-label': 'Sugestões de perguntas' });
  const entrada = el('input', { type: 'text', name: 'mensagem', autocomplete: 'off', maxlength: '300', placeholder: 'Escreva sua pergunta', 'aria-label': `Mensagem para a ${motor.nome}`, enterkeyhint: 'send' });
  const enviar = el('button', { type: 'submit', 'aria-label': 'Enviar mensagem' }, icone('i-enviar'));
  const form = el('form', { class: 'mel-form' }, entrada, enviar);
  const fechar = el('button', { class: 'fechar', type: 'button', 'aria-label': 'Minimizar conversa' }, icone('i-fechar'));
  const cab = el('div', { class: 'mel-cab' }, avatar(),
    el('div', {}, el('h2', { id: 'mel-titulo', text: motor.nome }), el('p', { text: 'Assistente virtual da Letícia, responde na hora' })),
    fechar);
  const aviso = el('p', { class: 'mel-aviso' });
  aviso.append('Respostas automáticas. A conversa fica só no seu navegador. ');
  aviso.append(el('a', { href: '/privacidade', 'data-link': '', text: 'Privacidade' }));
  const painel = el('section', { class: 'mel-painel', id: 'mel-painel', 'aria-labelledby': 'mel-titulo' }, cab, lista, rapidas, form, aviso);
  const caixa = el('div', { class: 'mel' }, teaser, painel, botao);
  raiz.replaceChildren(caixa);

  /* ----- renderização ----- */
  function renderPartes(partes) {
    const frag = document.createDocumentFragment();
    for (const p of partes) {
      if (p.tipo === 'texto') {
        for (const linha of String(p.valor).split(/\n+/)) if (linha.trim()) frag.append(el('p', { text: linha.trim() }));
      } else if (p.tipo === 'tabela') {
        const ul = el('ul', { class: 'tabela' });
        for (const it of p.itens) {
          if (it.cat) ul.append(el('li', { class: 'cat', text: it.cat }));
          else ul.append(el('li', {}, el('span', { text: it.nome }), el('b', { text: it.valor }, it.sub ? el('small', { text: it.sub }) : null)));
        }
        frag.append(ul);
      } else if (p.tipo === 'acoes') {
        const box = el('div', { class: 'acoes' });
        for (const a of p.itens) {
          const n = a.link
            ? el('a', { class: `acao${a.cheia ? ' cheia' : ''}`, href: a.link, target: '_blank', rel: 'noopener noreferrer' })
            : el('a', { class: `acao${a.cheia ? ' cheia' : ''}`, href: a.rota, 'data-mel-rota': a.rota });
          if (a.icone) n.append(icone(a.icone));
          n.append(a.rotulo);
          box.append(n);
        }
        frag.append(box);
      }
    }
    return frag;
  }

  function addMsg(m, animar = true) {
    const b = el('div', { class: `msg ${m.de === 'cliente' ? 'cliente' : 'mel-fala'}` });
    if (!animar) b.style.animation = 'none';
    if (m.de === 'cliente') b.append(el('p', { text: m.texto }));
    else { b.append(el('span', { class: 'sr-only', text: `${motor.nome}: ` })); b.append(renderPartes(m.partes)); }
    lista.append(b);
    lista.scrollTop = lista.scrollHeight;
  }

  function renderRapidas() {
    rapidas.replaceChildren();
    for (const r of motor.rapidas()) {
      const b = el('button', { type: 'button', text: r.titulo });
      b.addEventListener('click', () => perguntar(r.titulo, r.id));
      rapidas.append(b);
    }
    rapidas.hidden = rapidas.childElementCount === 0;
  }

  let ocupado = false;
  function melFala(partes) {
    const digit = el('div', { class: 'digitando', 'aria-hidden': 'true' }, el('span'), el('span'), el('span'));
    lista.append(digit); lista.scrollTop = lista.scrollHeight;
    const tamanho = partes.reduce((n, p) => n + (p.valor ? p.valor.length : 40), 0);
    const espera = reduz ? 250 : Math.min(1300, 450 + tamanho * 6);
    return new Promise((ok) => setTimeout(() => {
      digit.remove();
      const m = { de: 'mel', partes };
      estado.msgs.push(m); salvar(); addMsg(m); ok();
    }, espera));
  }

  async function perguntar(texto, respostaId) {
    const t = String(texto || '').trim().slice(0, 300);
    if (!t || ocupado) return;
    ocupado = true;
    const m = { de: 'cliente', texto: t };
    estado.msgs.push(m); salvar(); addMsg(m);
    await melFala(motor.responder(t, { respostaId }));
    ocupado = false;
  }

  /* ----- abrir/fechar ----- */
  function abrir({ foco = true } = {}) {
    estado.aberto = true; salvar();
    caixa.classList.add('aberto'); botao.setAttribute('aria-expanded', 'true');
    esconderTeaser();
    if (estado.msgs.length === 0) { const m = { de: 'mel', partes: motor.saudacao() }; estado.msgs.push(m); salvar(); addMsg(m); }
    if (foco) setTimeout(() => entrada.focus({ preventScroll: true }), 60);
  }
  function fecharPainel({ foco = true } = {}) {
    estado.aberto = false; salvar();
    caixa.classList.remove('aberto'); botao.setAttribute('aria-expanded', 'false');
    if (foco) botao.focus({ preventScroll: true });
  }
  function mostrarTeaser() { if (!estado.aberto && !estado.teaserFechado) teaser.classList.add('visivel'); }
  function esconderTeaser() { teaser.classList.remove('visivel'); }

  botao.addEventListener('click', () => abrir());
  fechar.addEventListener('click', () => fecharPainel());
  teaserAbrir.addEventListener('click', () => abrir());
  teaserX.addEventListener('click', () => { estado.teaserFechado = true; salvar(); esconderTeaser(); });
  painel.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharPainel(); });
  form.addEventListener('submit', (e) => { e.preventDefault(); const v = entrada.value; entrada.value = ''; perguntar(v); });
  lista.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-mel-rota]');
    if (!a) return;
    e.preventDefault();
    navegar(a.getAttribute('data-mel-rota'));
    if (movel()) fecharPainel({ foco: false });
  });

  // restaura a conversa (a Mel continua com você em qualquer aba)
  for (const m of estado.msgs) addMsg(m, false);
  renderRapidas();
  if (estado.aberto) { caixa.classList.add('aberto'); botao.setAttribute('aria-expanded', 'true'); }

  return {
    /** Chamada quando a Home aparece: a Mel se apresenta. */
    apresentar() {
      if (estado.aberto || estado.apresentada) return;
      estado.apresentada = true; salvar();
      setTimeout(mostrarTeaser, 700);
    },
    abrir,
  };
}
