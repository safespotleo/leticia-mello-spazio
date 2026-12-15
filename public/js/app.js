import { rodarIntro } from './intro.js';
import { montarMel } from './mel-widget.js';
import { precoTexto, duracao } from './mel-motor.js';
import { paginasLegais } from './legal.js';

/* ------------------------------------------------------------------ */
/* utilidades                                                          */
/* ------------------------------------------------------------------ */
const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => Array.from(raiz.querySelectorAll(sel));
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const reduz = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ico = (id, extra = '') => `<svg class="icone ${extra}" aria-hidden="true"><use href="#${id}"/></svg>`;

const PADRAO = {
  servicos: [],
  robo: { nome: 'Mel', saudacao: 'Oi! Sou a Mel, assistente da Letícia. Como posso ajudar?', fallback: 'Essa eu não sei responder. Fale direto com a Letícia: {{whatsapp}}', respostas: [] },
  salao: { whatsapp: '5543996071424', instagram: 'leticiamellospazio', endereco: 'R. Graúna, 30 - Vila São João, Arapongas - PR, 86708-440', horario: 'Atendimento com horário marcado. Consulte os dias e horários disponíveis pelo WhatsApp.', cnpj: '' },
};

const FOTO_CATEGORIA = {
  'micropigmentacao': 'micro-sobrancelha',
  'remocao-a-laser': 'make-sorriso',
  'sobrancelhas': 'make-social',
  'cilios': 'cilios',
  'make-up': 'make-tranca',
  'hair': 'penteado-coques',
  'unhas': 'unhas-coracoes',
  'noivas': 'penteado-trancas',
};
const fotoCat = (cat) => FOTO_CATEGORIA[slug(cat)] || 'make-social';
const img = (nome, alt, { cls = '', sm = false, lazy = true, w = 1056, h = 1532 } = {}) =>
  `<img class="${cls}" src="/img/${nome}${sm ? '-sm' : ''}.webp" alt="${esc(alt)}" width="${w}" height="${h}" ${lazy ? 'loading="lazy" decoding="async"' : 'fetchpriority="high"'}>`;

let dados = PADRAO;
let falhouDados = false;
const whats = (texto) => `https://wa.me/${dados.salao.whatsapp || PADRAO.salao.whatsapp}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;

async function carregarDados() {
  try {
    const r = await fetch('/api/public', { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    dados = { servicos: j.servicos || [], robo: { ...PADRAO.robo, ...j.robo }, salao: { ...PADRAO.salao, ...j.salao } };
  } catch {
    falhouDados = true;
  }
  return dados;
}

function categorias() {
  const mapa = new Map();
  for (const s of dados.servicos) {
    if (!mapa.has(s.categoria)) mapa.set(s.categoria, []);
    mapa.get(s.categoria).push(s);
  }
  return [...mapa.entries()].map(([nome, itens]) => {
    // adicionais curtos (ex.: nail art por unha) não definem o "a partir de" da área
    const base = itens.filter((i) => i.preco !== null && (i.duracao_min === null || i.duracao_min >= 30));
    const comPreco = base.length ? base : itens.filter((i) => i.preco !== null);
    const menor = comPreco.length ? comPreco.reduce((a, b) => (a.preco <= b.preco ? a : b)) : null;
    return { nome, slug: slug(nome), itens, menor };
  });
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 2 });

/* ------------------------------------------------------------------ */
/* páginas                                                             */
/* ------------------------------------------------------------------ */
const ESPELHOS = [
  { foto: 'micro-sobrancelha', foco: '76% 38%', nome: 'Micropigmentação', det: 'Sobrancelhas, lábios e remoção a laser', ancora: 'micropigmentacao', alt: 'Letícia fazendo micropigmentação de sobrancelha' },
  { foto: 'penteado-trancas', foco: '50% 22%', nome: 'Hair', det: 'Penteados, tranças e escova', ancora: 'hair', alt: 'Penteado com tranças laterais e cabelo liso' },
  { foto: 'make-sorriso', foco: '50% 30%', nome: 'Make-up', det: 'Social, eventos e noivas', ancora: 'make-up', alt: 'Cliente sorrindo com maquiagem luminosa' },
];

const GALERIA = [
  ['unhas-coracoes', 'Esmaltação nude com corações', '50% 55%'],
  ['penteado-coques', 'Coques altos e make com brilho', '50% 25%'],
  ['unhas-azul', 'Gel azul royal com detalhe', '50% 60%'],
  ['make-tranca', 'Make e cabelo para evento', '50% 22%'],
  ['cilios', 'Extensão de cílios fio a fio', '50% 50%'],
  ['penteado-trancas', 'Penteado com tranças laterais', '50% 25%'],
  ['unhas-baby-blue', 'Amendoadas em azul bebê', '50% 55%'],
  ['micro-sobrancelha', 'Micropigmentação de sobrancelhas', '72% 40%'],
  ['make-sorriso', 'Make luminosa para o dia', '50% 30%'],
  ['make-social', 'Maquiagem social com olho esfumado', '50% 30%'],
];

function vHome() {
  const cats = categorias();
  return `
  <section class="hero2" aria-labelledby="t-hero">
    <div class="contem hero2-topo">
      <h1 class="hero2-titulo" id="t-hero"><span class="sr-only">Letícia Mello Spazio Beauty: </span><span class="ln">Beleza feita</span> <span class="ln">no detalhe,</span> <span class="ln">do traço ao fio</span></h1>
      <div class="hero2-lado">
        <p>Micropigmentação, cabelo, maquiagem, unhas e cílios com a Letícia Mello, num espaço só, na Vila São João, em Arapongas.</p>
        <div class="hero-acoes">
          <a class="btn btn-cheio" href="/agendar" data-link>${ico('i-calendario')}Agendar horário</a>
          <a class="btn btn-linha" href="${esc(whats('Oi, Letícia! Vim pelo site e queria saber sobre um horário.'))}" target="_blank" rel="noopener noreferrer">${ico('i-whats')}WhatsApp</a>
        </div>
      </div>
    </div>
    <div class="espelhos-area">
      <div class="balcao" aria-hidden="true"></div>
      <div class="contem">
        <ul class="espelhos" aria-label="Áreas de atendimento">
          ${ESPELHOS.map((e, i) => `<li class="esp">
            <a href="/servicos#${e.ancora}" data-link>
              <span class="esp-moldura"><span class="esp-vidro"><img data-foco="${e.foco}" src="/img/${e.foto}.webp" alt="${esc(e.alt)}" width="1072" height="1516" ${i === 0 ? 'fetchpriority="high"' : ''} decoding="async"></span></span>
              <span class="esp-leg"><span><span class="esp-nome">${esc(e.nome)}</span><span class="esp-det">${esc(e.det)}</span></span><span class="esp-seta" aria-hidden="true">${ico('i-seta')}</span></span>
            </a>
          </li>`).join('')}
        </ul>
      </div>
    </div>
  </section>

  <section class="secao espaco" aria-labelledby="t-espaco">
    <div class="contem">
      <div>
        <h2 id="t-espaco">Cada rosto pede um desenho próprio</h2>
        <p class="lead">O atendimento começa com uma conversa: o que você gosta, o que incomoda, o que combina com a sua rotina. A partir daí a Letícia desenha, penteia e maquia pensando no seu rosto, não numa tendência.</p>
        <ul class="cuidados">
          <li>${ico('i-conversa')}<div><strong>Avaliação antes de começar</strong><span>Na micropigmentação, o desenho é aprovado por você antes do pigmento.</span></div></li>
          <li>${ico('i-escudo')}<div><strong>Material descartável e ambiente higienizado</strong><span>Luvas, máscara e touca em todos os procedimentos.</span></div></li>
          <li>${ico('i-relogio')}<div><strong>Hora marcada, sem correria</strong><span>Seu horário é só seu. Agende pelo site ou pelo WhatsApp.</span></div></li>
        </ul>
      </div>
      <div class="composicao">
        <img class="grande" src="/img/micro-sobrancelha.webp" alt="Letícia fazendo micropigmentação com luvas, máscara e touca" width="1056" height="1532" loading="lazy" decoding="async">
        <img class="pequena" src="/img/cilios-sm.webp" alt="Aplicação de extensão de cílios com pinças" width="592" height="553" loading="lazy" decoding="async">
        <svg class="selo-redondo" viewBox="0 0 120 120" aria-hidden="true">
          <defs><path id="circ" d="M60 60 m-46 0 a46 46 0 1 1 92 0 a46 46 0 1 1 -92 0"/></defs>
          <circle cx="60" cy="60" r="59" fill="#fff"/><circle cx="60" cy="60" r="54" fill="none" stroke="#4A2F26" stroke-width=".8"/>
          <g class="anel"><text><textPath href="#circ">SPAZIO BEAUTY • ARAPONGAS • PARANÁ •</textPath></text></g>
          <text x="60" y="70" text-anchor="middle" class="lm">LM</text>
        </svg>
      </div>
    </div>
  </section>

  <section class="secao servicos-home campo-escuro" aria-labelledby="t-serv">
    <div class="contem">
      <div class="cabeca">
        <h2 id="t-serv">O que fazemos</h2>
        <p>Valores de referência, atualizados pela própria Letícia. Escolha uma área para ver todos os serviços.</p>
      </div>
      ${cats.length ? `<ul class="lista-cat">
        ${cats.map((c) => `<li><a href="/servicos#${c.slug}" data-link data-previa="/img/${fotoCat(c.nome)}-sm.webp">
          <span class="mini">${img(fotoCat(c.nome), '', { sm: true, w: 528, h: 766 })}</span>
          <h3>${esc(c.nome)}</h3>
          <span class="quais">${esc(c.itens.slice(0, 3).map((i) => i.nome).join(', '))}${c.itens.length > 3 ? ' e mais' : ''}</span>
          <span class="preco"><span>${c.menor ? `${c.menor.a_partir || c.itens.length > 1 ? 'a partir de' : ''}<b>${esc(brl.format(c.menor.preco))}</b>` : '<b>Sob consulta</b>'}</span>${ico('i-seta')}</span>
        </a></li>`).join('')}
      </ul>` : `<p>Não conseguimos carregar os serviços agora. <a href="${esc(whats('Oi, Letícia! Queria saber os valores.'))}" target="_blank" rel="noopener noreferrer">Peça os valores pelo WhatsApp</a>.</p>`}
      <div class="rodape">
        <a class="btn btn-claro" href="/servicos" data-link>Ver todos os serviços e valores</a>
        <a class="btn btn-linha-claro" href="/agendar" data-link>Agendar horário</a>
      </div>
    </div>
    <div class="previa" id="previa" aria-hidden="true"><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="220" height="293"></div>
  </section>

  <section class="secao galeria" aria-labelledby="t-gal">
    <div class="contem">
      <div class="cabeca">
        <div><h2 id="t-gal">Trabalhos recentes</h2><p>Arraste para o lado para ver mais.</p></div>
        <div class="controles">
          <a class="link-seta" href="https://www.instagram.com/${esc(dados.salao.instagram)}" target="_blank" rel="noopener noreferrer">${ico('i-insta')}Instagram</a>
          <button class="redondo voltar" type="button" id="gal-ant" aria-label="Fotos anteriores">${ico('i-seta')}</button>
          <button class="redondo" type="button" id="gal-prox" aria-label="Próximas fotos">${ico('i-seta')}</button>
        </div>
      </div>
    </div>
    <div class="trilho" id="trilho" tabindex="0" role="region" aria-label="Galeria de trabalhos, role para os lados">
      ${GALERIA.map(([f, t, foco]) => `<figure class="peca"><img data-foco="${foco}" src="/img/${f}-sm.webp" alt="${esc(t)}" width="528" height="766" loading="lazy" decoding="async" draggable="false"><figcaption>${esc(t)}</figcaption></figure>`).join('')}
    </div>
    <div class="contem"><div class="progresso" aria-hidden="true"><span id="gal-prog"></span></div></div>
  </section>

  <section class="secao campo-nude" aria-labelledby="t-noiva">
    <div class="contem">
      <div class="noiva2">
        <div class="foto"><img src="/img/make-social.webp" alt="Cliente com maquiagem suave e cabelo solto" width="1080" height="1520" loading="lazy" decoding="async"></div>
        <div>
          <h2 id="t-noiva">Dia da Noiva</h2>
          <p>Cabelo e maquiagem para o seu dia, com prova antes, horário reservado só para você e tempo para curtir a preparação. O pacote é montado junto com você, conforme a data e o que você imagina.</p>
          <ul class="itens-noiva">
            <li>${ico('i-brilho')}Prova de cabelo e make antes do casamento</li>
            <li>${ico('i-calendario')}Data e horário reservados com antecedência</li>
            <li>${ico('i-conversa')}Pacote montado do seu jeito, para noiva e madrinhas</li>
          </ul>
          <a class="btn btn-cheio" href="${esc(whats('Oi, Letícia! Vou casar e queria saber sobre o Dia da Noiva.'))}" target="_blank" rel="noopener noreferrer">${ico('i-whats')}Montar meu pacote</a>
        </div>
      </div>
      <div class="laser2">
        <div><h2>Remoção a laser</h2><div class="feixe" aria-hidden="true"></div></div>
        <p>Uma micropigmentação antiga que você não curte mais pode ser clareada com laser, em sessões. O número de sessões depende do pigmento e da sua pele, por isso tudo começa com uma avaliação.</p>
        <a class="btn btn-linha" href="${esc(whats('Oi, Letícia! Queria uma avaliação para remoção a laser.'))}" target="_blank" rel="noopener noreferrer">Pedir avaliação</a>
      </div>
    </div>
  </section>

  <section class="secao fecho" aria-labelledby="t-fecho">
    <div class="contem">
      <img class="assin" src="/img/logo-leticia-mello.svg" alt="" width="1000" height="300" loading="lazy">
      <h2 id="t-fecho">Seu horário está a poucos toques</h2>
      <p>Escolha o serviço, o dia e o horário. A Letícia confirma com você pelo WhatsApp.</p>
      <div class="hero-acoes">
        <a class="btn btn-cheio" href="/agendar" data-link>${ico('i-calendario')}Agendar horário</a>
        <a class="btn btn-linha" href="/como-chegar" data-link>${ico('i-pino')}Como chegar</a>
      </div>
    </div>
  </section>`;
}

function vServicos() {
  const cats = categorias();
  if (!cats.length) {
    return `<section class="pagina-topo"><div class="contem"><h1>Serviços e valores</h1>
      <p>${falhouDados ? 'Não conseguimos carregar a tabela agora.' : 'Nenhum serviço cadastrado ainda.'} Fale com a Letícia para saber os valores.</p>
      <div class="hero-acoes"><a class="btn btn-cheio" href="${esc(whats('Oi, Letícia! Queria saber os valores.'))}" target="_blank" rel="noopener noreferrer">${ico('i-whats')}Pedir valores no WhatsApp</a></div></div></section>`;
  }
  return `
  <section class="pagina-topo">
    <div class="contem">
      <h1>Serviços e valores</h1>
      <p>Tudo o que a Letícia faz no Spazio, com o valor de cada serviço. Escolha um e agende direto daqui.</p>
    </div>
  </section>
  <nav class="filtros" aria-label="Categorias de serviço">
    <div class="contem">
      ${cats.map((c) => `<a class="chip" href="#${c.slug}" data-ancora="${c.slug}">${esc(c.nome)}</a>`).join('')}
    </div>
  </nav>
  ${cats.map((c) => `
  <section class="grupo" id="${c.slug}" aria-labelledby="g-${c.slug}">
    <div class="contem">
      <div class="grupo-cab">
        <h2 id="g-${c.slug}">${esc(c.nome)}</h2>
        ${img(fotoCat(c.nome), '', { sm: true, w: 528, h: 766 })}
      </div>
      <ul class="itens">
        ${c.itens.map((s) => `<li class="item-servico">
          <div>
            <h3>${esc(s.nome)}</h3>
            ${s.descricao ? `<p class="desc">${esc(s.descricao)}</p>` : ''}
            ${s.duracao_min ? `<p class="meta"><span>${ico('i-relogio')}cerca de ${esc(duracao(s.duracao_min))}</span></p>` : ''}
          </div>
          <div class="valor">${s.preco === null ? '<span class="consulta">Sob consulta</span>' : `${s.a_partir ? '<small>a partir de</small>' : ''}<b>${esc(brl.format(s.preco))}</b>`}</div>
          <a class="link-seta agendar-este" href="/agendar?servico=${esc(s.id)}" data-link>Agendar este${ico('i-seta')}</a>
        </li>`).join('')}
      </ul>
    </div>
  </section>`).join('')}
  <div class="contem"><p class="aviso-precos">Valores de referência. Alguns serviços podem variar conforme a avaliação, o comprimento do cabelo ou a técnica escolhida; o valor final é confirmado antes do atendimento.</p></div>
  <div class="secao fecho"><div class="contem">
    <h2>Ficou com alguma dúvida?</h2>
    <p>A Mel responde na hora aqui no site, ou fale com a Letícia pelo WhatsApp.</p>
    <div class="hero-acoes"><a class="btn btn-cheio" href="/agendar" data-link>${ico('i-calendario')}Agendar horário</a>
    <a class="btn btn-linha" href="${esc(whats('Oi, Letícia! Tenho uma dúvida sobre os serviços.'))}" target="_blank" rel="noopener noreferrer">${ico('i-whats')}WhatsApp</a></div>
  </div></div>`;
}

function vComoChegar() {
  const end = dados.salao.endereco;
  const q = encodeURIComponent(end);
  const mapaOk = consentiuMapa();
  return `
  <section class="pagina-topo">
    <div class="contem">
      <h1>Como chegar</h1>
      <p>O Spazio fica na Vila São João, em Arapongas. Escolha o app que você usa e vá direto até a porta.</p>
    </div>
  </section>
  <section class="chegar">
    <div class="contem">
      <div>
        <address class="endereco-grande">${esc(end)}</address>
        <div class="rotas">
          <a class="btn btn-cheio" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener noreferrer">${ico('i-mapa')}Google Maps</a>
          <a class="btn btn-linha" href="https://waze.com/ul?q=${q}&navigate=yes" target="_blank" rel="noopener noreferrer">${ico('i-carro')}Waze</a>
          <a class="btn btn-linha" href="https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff%5Bformatted_address%5D=${q}" target="_blank" rel="noopener noreferrer">${ico('i-carro')}Uber</a>
        </div>
        <div class="blocos-info">
          <div>${ico('i-relogio')}<div><strong>Atendimento</strong><p>${esc(dados.salao.horario)}</p></div></div>
          <div>${ico('i-whats')}<div><strong>WhatsApp</strong><a href="${esc(whats('Oi, Letícia! Estou indo para o Spazio.'))}" target="_blank" rel="noopener noreferrer">${esc(formatarFone(dados.salao.whatsapp))}</a></div></div>
          <div>${ico('i-insta')}<div><strong>Instagram</strong><a href="https://www.instagram.com/${esc(dados.salao.instagram)}" target="_blank" rel="noopener noreferrer">@${esc(dados.salao.instagram)}</a></div></div>
        </div>
      </div>
      <div class="mapa" id="mapa">
        ${mapaOk ? iframeMapa(q) : `
        <div class="mapa-capa">
          <svg class="ruas" viewBox="0 0 400 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <g fill="none" stroke="#fff" stroke-linecap="round">
              <path d="M-20 120 L420 70" stroke-width="16"/><path d="M-20 300 L420 250" stroke-width="12"/>
              <path d="M90 -20 L140 440" stroke-width="12"/><path d="M290 -20 L330 440" stroke-width="16"/>
              <path d="M-20 205 Q200 180 420 160" stroke-width="7"/><path d="M200 -20 L230 440" stroke-width="7"/>
            </g>
          </svg>
          <div class="cartao">
            <svg class="pino" aria-hidden="true"><use href="#i-pino"/></svg>
            <strong>Mapa do Google</strong>
            <p>Para proteger sua privacidade, o mapa só carrega quando você pedir. O Google pode usar cookies próprios.</p>
            <button class="btn btn-cheio" type="button" id="carregar-mapa">Mostrar mapa</button>
          </div>
        </div>`}
      </div>
    </div>
  </section>`;
}
const iframeMapa = (q) => `<iframe title="Mapa com a localização do Spazio Letícia Mello" src="https://www.google.com/maps?q=${q}&output=embed" loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;

function formatarFone(n) {
  const d = String(n || '').replace(/\D/g, '').replace(/^55/, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return n;
}

const HORARIOS = (() => { const h = []; for (let m = 480; m <= 1140; m += 30) h.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`); return h; })();
const AVALIACAO = 'Avaliação (ainda não sei o serviço)';
const dataLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function vAgendar() {
  const cats = categorias();
  const hoje = new Date();
  const max = new Date(); max.setDate(max.getDate() + 120);
  const pre = new URLSearchParams(location.search).get('servico');
  const preNome = dados.servicos.find((s) => s.id === pre)?.nome;
  return `
  <section class="pagina-topo">
    <div class="contem">
      <h1>Agendamento</h1>
      <p>Escolha o serviço, o dia e o horário que você prefere. A Letícia confere a agenda e confirma com você pelo WhatsApp.</p>
    </div>
  </section>
  <section class="agenda">
    <div class="contem">
      <div id="area-form">
        <form class="form" id="form-agenda" novalidate>
          <div id="form-erro" class="form-erro" role="alert" hidden></div>
          <div>
            <label class="rotulo" for="f-servico">Serviço</label>
            <select class="entrada" id="f-servico" name="servico" required aria-describedby="e-servico">
              <option value="">Escolha um serviço</option>
              ${cats.map((c) => `<optgroup label="${esc(c.nome)}">${c.itens.map((s) => `<option value="${esc(s.nome)}" ${s.nome === preNome ? 'selected' : ''}>${esc(s.nome)} (${esc(precoTexto(s))})</option>`).join('')}</optgroup>`).join('')}
              <option value="${esc(AVALIACAO)}">${esc(AVALIACAO)}</option>
            </select>
            <p class="erro-campo" id="e-servico" hidden></p>
          </div>
          <div>
            <label class="rotulo" for="f-data">Dia</label>
            <input class="entrada" type="date" id="f-data" name="data" required min="${dataLocal(hoje)}" max="${dataLocal(max)}" aria-describedby="d-data e-data">
            <p class="dica" id="d-data">Atendemos de segunda a sábado.</p>
            <p class="erro-campo" id="e-data" hidden></p>
          </div>
          <fieldset aria-describedby="e-horario">
            <legend>Horário de preferência</legend>
            <div class="horarios">
              ${HORARIOS.map((h) => `<label><input type="radio" name="horario" value="${h}"><span>${h}</span></label>`).join('')}
            </div>
            <p class="erro-campo" id="e-horario" hidden></p>
          </fieldset>
          <div class="duas">
            <div>
              <label class="rotulo" for="f-nome">Seu nome</label>
              <input class="entrada" id="f-nome" name="nome" autocomplete="name" maxlength="80" required aria-describedby="e-nome">
              <p class="erro-campo" id="e-nome" hidden></p>
            </div>
            <div>
              <label class="rotulo" for="f-whats">WhatsApp com DDD</label>
              <input class="entrada" id="f-whats" name="whatsapp" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="(43) 99999-9999" maxlength="16" required aria-describedby="e-whats">
              <p class="erro-campo" id="e-whats" hidden></p>
            </div>
          </div>
          <div>
            <label class="rotulo" for="f-obs">Observação <span class="dica">(opcional)</span></label>
            <textarea class="entrada" id="f-obs" name="observacao" maxlength="500" placeholder="Ex.: é para um casamento no sábado, tenho alergia a algum produto..."></textarea>
          </div>
          <div class="armadilha" aria-hidden="true"><label for="f-site">Deixe em branco</label><input id="f-site" name="site" tabindex="-1" autocomplete="off"></div>
          <div>
            <label class="consent"><input type="checkbox" id="f-consent" name="consentimento" aria-describedby="e-consent">
              <span>Concordo que a Letícia Mello Spazio Beauty use meu nome e WhatsApp para responder este pedido, conforme a <a href="/privacidade" data-link>política de privacidade</a>.</span></label>
            <p class="erro-campo" id="e-consent" hidden></p>
          </div>
          <div><button class="btn btn-cheio" type="submit" id="f-enviar">${ico('i-calendario')}Enviar pedido de horário</button></div>
        </form>
      </div>
      <aside class="resumo" aria-labelledby="t-resumo">
        <h2 id="t-resumo">Seu pedido</h2>
        <dl>
          <div><dt>Serviço</dt><dd id="r-servico">A escolher</dd></div>
          <div><dt>Valor</dt><dd id="r-valor">–</dd></div>
          <div><dt>Dia</dt><dd id="r-data">A escolher</dd></div>
          <div><dt>Horário</dt><dd id="r-horario">A escolher</dd></div>
        </dl>
        <p class="nota">O pedido não garante o horário: ele é confirmado pela Letícia pelo WhatsApp. Precisa desmarcar? Veja a <a href="/cancelamento-e-reembolso" data-link>política de cancelamento</a>.</p>
      </aside>
    </div>
  </section>`;
}

function dataExtenso(v) {
  if (!v) return '';
  const d = new Date(`${v}T12:00:00`);
  const t = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function ligarAgendar() {
  const f = $('#form-agenda');
  if (!f) return;
  const campos = { servico: $('#f-servico'), data: $('#f-data'), nome: $('#f-nome'), whatsapp: $('#f-whats'), consent: $('#f-consent') };
  const erro = (id, msg, campo) => {
    const p = $(`#e-${id}`); p.textContent = msg || ''; p.hidden = !msg;
    if (campo) campo.setAttribute('aria-invalid', msg ? 'true' : 'false');
  };
  const horario = () => f.querySelector('input[name=horario]:checked')?.value || '';

  const atualizar = () => {
    const nome = campos.servico.value;
    const s = dados.servicos.find((x) => x.nome === nome);
    $('#r-servico').textContent = nome || 'A escolher';
    $('#r-valor').textContent = s ? precoTexto(s) : nome === AVALIACAO ? 'definido na avaliação' : '–';
    $('#r-data').textContent = dataExtenso(campos.data.value) || 'A escolher';
    $('#r-horario').textContent = horario() || 'A escolher';
  };
  f.addEventListener('input', atualizar);
  f.addEventListener('change', atualizar);
  atualizar();

  campos.whatsapp.addEventListener('input', () => {
    const d = campos.whatsapp.value.replace(/\D/g, '').slice(0, 11);
    let v = d;
    if (d.length > 2) v = `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length > 7) v = `(${d.slice(0, 2)}) ${d.slice(2, d.length === 11 ? 7 : 6)}-${d.slice(d.length === 11 ? 7 : 6)}`;
    campos.whatsapp.value = v;
  });
  campos.data.addEventListener('change', () => {
    const v = campos.data.value;
    if (v && new Date(`${v}T12:00:00`).getDay() === 0) erro('data', 'Não atendemos aos domingos. Escolha outro dia.', campos.data);
    else erro('data', '', campos.data);
  });

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const caixaErro = $('#form-erro'); caixaErro.hidden = true;
    const v = {
      servico: campos.servico.value, data: campos.data.value, horario: horario(),
      nome: campos.nome.value.trim(), whatsapp: campos.whatsapp.value.replace(/\D/g, ''),
      observacao: $('#f-obs').value.trim(), consentimento: campos.consent.checked, site: $('#f-site').value,
    };
    let primeiro = null;
    const checar = (cond, id, msg, campo) => { erro(id, cond ? '' : msg, campo); if (!cond && !primeiro) primeiro = campo; };
    checar(!!v.servico, 'servico', 'Escolha um serviço.', campos.servico);
    const dom = v.data && new Date(`${v.data}T12:00:00`).getDay() === 0;
    checar(!!v.data && !dom && v.data >= campos.data.min && v.data <= campos.data.max, 'data', dom ? 'Não atendemos aos domingos. Escolha outro dia.' : 'Escolha um dia entre hoje e os próximos 120 dias.', campos.data);
    checar(!!v.horario, 'horario', 'Escolha um horário.', f.querySelector('input[name=horario]'));
    checar(v.nome.length >= 2, 'nome', 'Digite seu nome.', campos.nome);
    checar(v.whatsapp.length >= 10 && v.whatsapp.length <= 11, 'whats', 'Digite o WhatsApp com DDD, ex.: (43) 99999-9999.', campos.whatsapp);
    checar(v.consentimento, 'consent', 'Marque para podermos responder seu pedido.', campos.consent);
    if (primeiro) { primeiro.focus(); return; }

    const btn = $('#f-enviar'); btn.disabled = true; btn.lastChild.textContent = 'Enviando...';
    try {
      const r = await fetch('/api/agendar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...v, whatsapp: `55${v.whatsapp}` }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || 'Não foi possível enviar agora.');
      mostrarSucesso(v);
    } catch (err) {
      caixaErro.textContent = `${err.message} Se preferir, peça pelo WhatsApp.`;
      caixaErro.hidden = false; caixaErro.focus?.();
      btn.disabled = false; btn.lastChild.textContent = 'Enviar pedido de horário';
    }
  });
}

function mostrarSucesso(v) {
  const msg = `Oi, Letícia! Acabei de pedir um horário pelo site:\nServiço: ${v.servico}\nDia: ${dataExtenso(v.data)}\nHorário: ${v.horario}\nNome: ${v.nome}`;
  const area = $('#area-form');
  area.innerHTML = `
    <div class="sucesso" tabindex="-1" id="sucesso">
      <svg class="check icone" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" opacity=".25"/><path d="M19 33.5l9 9 17-19"/></svg>
      <h2>Pedido enviado, ${esc(v.nome.split(' ')[0])}!</h2>
      <p class="lead">A Letícia já recebeu seu pedido de <strong>${esc(v.servico)}</strong> para <strong>${esc(dataExtenso(v.data))}, às ${esc(v.horario)}</strong> e vai confirmar pelo WhatsApp.</p>
      <p class="lead">Quer agilizar? Mande a confirmação para ela agora:</p>
      <div class="hero-acoes">
        <a class="btn btn-cheio" href="${esc(whats(msg))}" target="_blank" rel="noopener noreferrer">${ico('i-whats')}Enviar no WhatsApp</a>
        <a class="btn btn-linha" href="/" data-link>Voltar para a Home</a>
      </div>
    </div>`;
  $('#sucesso').focus();
  $('#sucesso').scrollIntoView({ behavior: reduz() ? 'auto' : 'smooth', block: 'center' });
}

function vNaoAchou() {
  return `<section class="nao-achou"><div class="contem">
    <h1>Página não encontrada</h1>
    <p>O endereço pode ter mudado. Volte para a Home ou fale com a Mel no canto da tela.</p>
    <a class="btn btn-cheio" href="/" data-link>Ir para a Home</a></div></section>`;
}

/* ------------------------------------------------------------------ */
/* roteador                                                            */
/* ------------------------------------------------------------------ */
const ROTAS = {
  '/': { titulo: 'Letícia Mello Spazio Beauty | Micropigmentação, Hair e Make-up em Arapongas', view: vHome, depois: ligarHome, nome: 'Home' },
  '/servicos': { titulo: 'Serviços e valores | Letícia Mello Spazio Beauty', view: vServicos, depois: ligarServicos, nome: 'Serviços' },
  '/como-chegar': { titulo: 'Como chegar | Letícia Mello Spazio Beauty', view: vComoChegar, depois: ligarMapa, nome: 'Como chegar' },
  '/agendar': { titulo: 'Agendamento | Letícia Mello Spazio Beauty', view: vAgendar, depois: ligarAgendar, nome: 'Agendamento' },
};
for (const [rota, p] of Object.entries(paginasLegais)) {
  ROTAS[rota] = { titulo: `${p.titulo} | Letícia Mello Spazio Beauty`, view: () => p.html(dados, esc), nome: p.titulo };
}

let limpar = null;
let rotaAtual = null;
let primeiraHome = true;
let mel = null;

function renderizar({ rolar = true } = {}) {
  const caminho = location.pathname.replace(/\/+$/, '') || '/';
  const rota = ROTAS[caminho];
  const main = $('#conteudo');
  if (limpar) { limpar(); limpar = null; }
  main.innerHTML = rota ? rota.view() : vNaoAchou();
  document.title = rota ? rota.titulo : 'Página não encontrada | Letícia Mello Spazio Beauty';
  for (const a of $$('.nav a.item, .menu-movel a.item')) {
    const alvo = a.getAttribute('href');
    if (alvo === caminho) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (rota && rota.depois) limpar = rota.depois() || null;
  if (rolar) {
    if (location.hash) { const alvo = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (alvo) { alvo.scrollIntoView(); } else window.scrollTo(0, 0); }
    else window.scrollTo(0, 0);
  }
  if (rotaAtual !== null) {
    main.focus({ preventScroll: true });
    $('#anuncio-rota').textContent = `Página: ${rota ? rota.nome : 'não encontrada'}`;
    if (!reduz()) { main.classList.remove('entrando'); void main.offsetWidth; main.classList.add('entrando'); }
  }
  rotaAtual = caminho;
  if (caminho === '/' && mel) mel.apresentar();
}

export function navegar(url) {
  const destino = new URL(url, location.origin);
  if (destino.origin !== location.origin) { location.href = url; return; }
  const mesmoCaminho = destino.pathname === location.pathname && destino.search === location.search;
  history.pushState({}, '', destino.pathname + destino.search + destino.hash);
  fecharMenu();
  if (mesmoCaminho && destino.hash) {
    const alvo = document.getElementById(destino.hash.slice(1));
    if (alvo) alvo.scrollIntoView({ behavior: reduz() ? 'auto' : 'smooth' });
    return;
  }
  renderizar();
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  navegar(a.getAttribute('href'));
});
window.addEventListener('popstate', () => {
  const caminho = location.pathname.replace(/\/+$/, '') || '/';
  if (caminho === rotaAtual) {
    const alvo = location.hash && document.getElementById(location.hash.slice(1));
    if (alvo) alvo.scrollIntoView();
    return;
  }
  renderizar();
});

/* ------------------------------------------------------------------ */
/* comportamento das páginas                                           */
/* ------------------------------------------------------------------ */
function ligarHome() {
  const limpezas = [];
  $$('[data-foco]').forEach((im) => im.style.setProperty('--foco', im.dataset.foco));
  $$('.peca img').forEach((im) => { im.style.objectPosition = im.dataset.foco; });

  // entrada da primeira dobra: um único momento coreografado
  const entrada = () => {
    const linhas = $$('.hero2-titulo .ln');
    linhas.forEach((n, i) => n.animate(
      [{ opacity: 0, transform: 'translateY(0.4em)', filter: 'blur(8px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
      { duration: 1000, delay: 60 + i * 120, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }));
    $('.hero2-lado').animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
    $('.balcao').animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 1100, delay: 150, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'backwards' });
    $$('.esp').forEach((e, i) => {
      $('.esp-moldura', e).animate([{ clipPath: 'inset(100% 0 0 0 round 999px 999px 26px 26px)' }, { clipPath: 'inset(0 0 0 0 round 999px 999px 26px 26px)' }],
        { duration: 1300, delay: 260 + i * 140, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'backwards' });
      $('.esp-vidro img', e).animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1.001)' }], { duration: 1900, delay: 260 + i * 140, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
      $('.esp-leg', e).animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 800, delay: 900 + i * 140, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
    });
  };
  if (primeiraHome && !reduz()) {
    if (document.documentElement.classList.contains('intro-ativa')) addEventListener('lm:intro-fim', entrada, { once: true });
    else entrada();
  }
  primeiraHome = false;

  // prévia de foto que segue o cursor na lista de serviços
  const previa = $('#previa');
  if (previa && matchMedia('(hover: hover) and (pointer: fine)').matches && !reduz()) {
    const pimg = $('img', previa);
    let alvoX = 0, alvoY = 0, x = 0, y = 0, raf = 0, ativo = false;
    const passo = () => {
      x += (alvoX - x) * 0.16; y += (alvoY - y) * 0.16;
      const inclina = Math.max(-8, Math.min(8, (alvoX - x) * 0.08));
      previa.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) rotate(${inclina}deg) scale(${ativo ? 1 : 0.9})`;
      raf = requestAnimationFrame(passo);
    };
    const lista = $('.lista-cat');
    lista && lista.addEventListener('pointermove', (e) => {
      alvoX = e.clientX + 150; alvoY = e.clientY;
      const a = e.target.closest('a[data-previa]');
      if (a && pimg.getAttribute('src') !== a.dataset.previa) pimg.src = a.dataset.previa;
      if (!ativo) { ativo = true; x = alvoX; y = alvoY; previa.classList.add('on'); if (!raf) raf = requestAnimationFrame(passo); }
    });
    lista && lista.addEventListener('pointerleave', () => { ativo = false; previa.classList.remove('on'); setTimeout(() => { if (!ativo) { cancelAnimationFrame(raf); raf = 0; } }, 300); });
    limpezas.push(() => cancelAnimationFrame(raf));
  }

  // galeria: arrastar, setas e progresso
  const trilho = $('#trilho');
  if (trilho) {
    const prog = $('#gal-prog'), ant = $('#gal-ant'), prox = $('#gal-prox');
    const atualizar = () => {
      const max = trilho.scrollWidth - trilho.clientWidth;
      const f = max > 0 ? trilho.scrollLeft / max : 1;
      prog.style.transform = `scaleX(${0.12 + f * 0.88})`;
      ant.disabled = trilho.scrollLeft < 8; prox.disabled = trilho.scrollLeft > max - 8;
    };
    const passoGal = () => Math.min(trilho.clientWidth * 0.8, 700);
    ant.addEventListener('click', () => trilho.scrollBy({ left: -passoGal(), behavior: reduz() ? 'auto' : 'smooth' }));
    prox.addEventListener('click', () => trilho.scrollBy({ left: passoGal(), behavior: reduz() ? 'auto' : 'smooth' }));
    trilho.addEventListener('scroll', atualizar, { passive: true });
    let ini = null;
    trilho.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; ini = { x: e.clientX, s: trilho.scrollLeft, moveu: false }; });
    const mover = (e) => {
      if (!ini) return;
      const dx = e.clientX - ini.x;
      if (Math.abs(dx) > 4) { ini.moveu = true; trilho.classList.add('arrastando'); }
      trilho.scrollLeft = ini.s - dx;
    };
    addEventListener('pointermove', mover);
    const soltar = () => { if (!ini) return; ini = null; trilho.classList.remove('arrastando'); };
    addEventListener('pointerup', soltar);
    trilho.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); prox.click(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); ant.click(); }
    });
    atualizar();
    limpezas.push(() => { removeEventListener('pointerup', soltar); removeEventListener('pointermove', mover); });
  }

  // feixe do laser desenha quando aparece
  const feixe = $('.feixe');
  if (feixe && 'IntersectionObserver' in window && !reduz()) {
    const obs = new IntersectionObserver(([en]) => {
      if (en.isIntersecting) { feixe.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 1400, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'backwards' }); obs.disconnect(); }
    }, { threshold: 0.8 });
    obs.observe(feixe);
    limpezas.push(() => obs.disconnect());
  }
  return () => limpezas.forEach((f) => f());
}

function ligarServicos() {
  const chips = $$('.filtros .chip');
  const grupos = $$('.grupo');
  if (!('IntersectionObserver' in window) || !grupos.length) return null;
  const obs = new IntersectionObserver((entradas) => {
    for (const en of entradas) {
      if (en.isIntersecting) {
        chips.forEach((c) => { const on = c.dataset.ancora === en.target.id; c.classList.toggle('ativo', on); if (on) c.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
      }
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  grupos.forEach((g) => obs.observe(g));
  return () => obs.disconnect();
}

function ligarMapa() {
  const b = $('#carregar-mapa');
  if (!b) return null;
  b.addEventListener('click', () => {
    try { localStorage.setItem('lm_mapa', '1'); } catch {}
    $('#mapa').innerHTML = iframeMapa(encodeURIComponent(dados.salao.endereco));
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* menu, cabeçalho, cookies                                            */
/* ------------------------------------------------------------------ */
const menu = $('#menu-movel');
const abrirBtn = $('#menu-abrir');
function abrirMenu() { menu.classList.add('aberto'); abrirBtn.setAttribute('aria-expanded', 'true'); document.body.classList.add('travado'); $('#menu-fechar').focus(); }
function fecharMenu() { if (!menu.classList.contains('aberto')) return; menu.classList.remove('aberto'); abrirBtn.setAttribute('aria-expanded', 'false'); document.body.classList.remove('travado'); }
abrirBtn.addEventListener('click', abrirMenu);
$('#menu-fechar').addEventListener('click', () => { fecharMenu(); abrirBtn.focus(); });
menu.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { fecharMenu(); abrirBtn.focus(); }
  if (e.key === 'Tab') {
    const foc = $$('a, button', menu); const pri = foc[0], ult = foc[foc.length - 1];
    if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
    else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
  }
});

const topo = $('#topo');
addEventListener('scroll', () => topo.classList.toggle('rolou', scrollY > 8), { passive: true });

function consentiuMapa() {
  try { return localStorage.getItem('lm_cookies') === 'todos' || localStorage.getItem('lm_mapa') === '1'; } catch { return false; }
}
const aviso = $('#cookies');
function mostrarCookies() { aviso.classList.add('visivel'); }
$$('[data-cookies]', aviso).forEach((b) => b.addEventListener('click', () => {
  const escolha = b.dataset.cookies;
  try { localStorage.setItem('lm_cookies', escolha); if (escolha !== 'todos') localStorage.removeItem('lm_mapa'); } catch {}
  aviso.classList.remove('visivel');
  if (rotaAtual === '/como-chegar') renderizar({ rolar: false });
}));
$('#rever-cookies').addEventListener('click', mostrarCookies);

function preencherContatos() {
  const s = dados.salao;
  $$('[data-whats]').forEach((a) => { a.href = whats('Oi, Letícia! Vim pelo site.'); });
  $$('[data-insta]').forEach((a) => { a.href = `https://www.instagram.com/${s.instagram}`; a.textContent = `Instagram @${s.instagram}`; });
  $$('[data-endereco]').forEach((n) => { n.textContent = s.endereco; });
  const wf = $('footer [data-whats]'); if (wf) wf.textContent = `WhatsApp ${formatarFone(s.whatsapp)}`;
  const cnpj = $('[data-cnpj-rodape]'); if (cnpj) cnpj.textContent = s.cnpj ? ` CNPJ ${s.cnpj}.` : '';
  $('#ano').textContent = String(new Date().getFullYear());
}

/* ------------------------------------------------------------------ */
/* início                                                              */
/* ------------------------------------------------------------------ */
(async function iniciar() {
  const pDados = carregarDados();
  let introAcabou = false;
  let resolverIntro;
  const fimIntro = new Promise((r) => { resolverIntro = r; });
  rodarIntro({ aoTerminar: () => { introAcabou = true; resolverIntro(); } });

  await pDados;
  preencherContatos();
  renderizar({ rolar: !location.hash });
  if (location.hash) { const alvo = document.getElementById(location.hash.slice(1)); alvo && alvo.scrollIntoView(); }

  await fimIntro;
  void introAcabou;
  mel = montarMel(dados, { navegar });
  if (rotaAtual === '/') mel.apresentar();
  let jaEscolheu = false;
  try { jaEscolheu = !!localStorage.getItem('lm_cookies'); } catch {}
  if (!jaEscolheu) setTimeout(mostrarCookies, 1400);
})();
