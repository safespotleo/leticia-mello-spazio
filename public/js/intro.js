// Abertura: tesoura corta uma mecha, spray de maquiagem borrifa, pincel de esmalte pinta a unha,
// e a logo se monta e voa para o cabeçalho.

const NS = 'http://www.w3.org/2000/svg';
const C = { marrom: '#4A2F26', cacau: '#6B4A3C', taupe: '#B39887', nude: '#EFE4DD', pele: '#F3E3D8', esmalte: '#7A4537', branco: '#FFFFFF' };

function s(tag, attrs = {}, pai) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (pai) pai.append(n);
  return n;
}

function montarCena(svg) {
  const defs = s('defs', {}, svg);

  /* ---------- ATO 1: mecha + tesoura ---------- */
  const ato1 = s('g', { id: 'ato1' }, svg);
  const mecha = s('g', {}, ato1);
  const cima = s('g', {}, mecha);
  const baixo = s('g', {}, mecha);
  const fios = 9;
  for (let i = 0; i < fios; i++) {
    const x = 182 + i * 4.6;
    const w = (i % 3) - 1;
    s('path', { d: `M${x} 26 C${x + 7 + w} 70 ${x - 6 + w} 118 ${x + 1} 170`, stroke: i % 2 ? C.cacau : C.marrom, 'stroke-width': 2.3, fill: 'none', 'stroke-linecap': 'round' }, cima);
    s('path', { d: `M${x + 1} 170 C${x + 8} 200 ${x - 5 + w} 232 ${x + 3 - w} 266`, stroke: i % 2 ? C.cacau : C.marrom, 'stroke-width': 2.3, fill: 'none', 'stroke-linecap': 'round' }, baixo);
  }
  s('rect', { x: 178, y: 16, width: 46, height: 12, rx: 6, fill: C.marrom }, cima);
  const farelos = s('g', {}, ato1);
  for (let i = 0; i < 10; i++) {
    const x = 184 + i * 3.7;
    s('path', { d: `M${x} 168 l${(i % 2 ? 2 : -2)} 7`, stroke: C.cacau, 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0 }, farelos);
  }

  const tesouraMove = s('g', {}, ato1);
  const tesoura = s('g', { transform: 'translate(252 170)' }, tesouraMove);
  const lamina = (sinal) => `M6 ${-3 * sinal} L-100 ${-5.5 * sinal} Q-114 ${-2.5 * sinal} -108 ${1.2 * sinal} L4 ${4 * sinal} Z`;
  // peça A: lâmina de cima + argola de baixo (como uma tesoura de verdade)
  const pecaA = s('g', {}, tesoura);
  s('path', { d: lamina(1), fill: C.marrom }, pecaA);
  s('path', { d: 'M4 3 C20 8 30 15 39 21', stroke: C.marrom, 'stroke-width': 4.5, fill: 'none', 'stroke-linecap': 'round' }, pecaA);
  s('ellipse', { cx: 55, cy: 28, rx: 16, ry: 11.5, transform: 'rotate(22 55 28)', stroke: C.marrom, 'stroke-width': 4.5, fill: 'none' }, pecaA);
  const pecaB = s('g', {}, tesoura);
  s('path', { d: lamina(-1), fill: C.cacau }, pecaB);
  s('path', { d: 'M4 -3 C20 -8 30 -15 39 -21', stroke: C.cacau, 'stroke-width': 4.5, fill: 'none', 'stroke-linecap': 'round' }, pecaB);
  s('ellipse', { cx: 55, cy: -28, rx: 16, ry: 11.5, transform: 'rotate(-22 55 -28)', stroke: C.cacau, 'stroke-width': 4.5, fill: 'none' }, pecaB);
  s('circle', { cx: 0, cy: 0, r: 4.2, fill: C.branco, stroke: C.marrom, 'stroke-width': 2 }, tesoura);

  /* ---------- ATO 2: spray de maquiagem ---------- */
  const ato2 = s('g', { id: 'ato2', opacity: 0 }, svg);
  const frasco = s('g', {}, ato2);
  const clip = s('clipPath', { id: 'clip-frasco' }, defs);
  s('rect', { x: 132, y: 150, width: 60, height: 108, rx: 14 }, clip);
  s('rect', { x: 132, y: 150, width: 60, height: 108, rx: 14, fill: C.branco }, frasco);
  const liquido = s('rect', { x: 132, y: 196, width: 60, height: 62, fill: C.nude, 'clip-path': 'url(#clip-frasco)' }, frasco);
  s('rect', { x: 132, y: 150, width: 60, height: 108, rx: 14, fill: 'none', stroke: C.marrom, 'stroke-width': 2.4 }, frasco);
  s('path', { d: 'M146 214 h32 M146 222 h20', stroke: C.taupe, 'stroke-width': 2, 'stroke-linecap': 'round' }, frasco);
  s('rect', { x: 149, y: 134, width: 26, height: 18, rx: 3, fill: C.branco, stroke: C.marrom, 'stroke-width': 2.4 }, frasco);
  const gatilho = s('g', {}, frasco);
  s('rect', { x: 145, y: 112, width: 34, height: 22, rx: 7, fill: C.marrom }, gatilho);
  s('rect', { x: 178, y: 119, width: 9, height: 7, rx: 2, fill: C.marrom }, gatilho);
  const nevoa = s('g', {}, ato2);
  const gotas = [];
  for (let i = 0; i < 54; i++) {
    gotas.push(s('circle', { cx: 190, cy: 122.5, r: (0.9 + ((i * 37) % 23) / 10).toFixed(2), fill: i % 3 === 0 ? C.cacau : C.taupe, opacity: 0 }, nevoa));
  }
  void liquido;

  /* ---------- ATO 3: esmalte ---------- */
  const ato3 = s('g', { id: 'ato3', opacity: 0 }, svg);
  // dedo com ponta arredondada, leve afinamento e dobrinhas
  s('path', { d: 'M221 304 C221 262 219 206 221 158 C223 122 238 104 255 104 C272 104 287 122 289 158 C291 206 289 262 289 304 Z', fill: C.pele, stroke: C.taupe, 'stroke-width': 1.5 }, ato3);
  s('path', { d: 'M236 252 Q255 259 274 252 M240 262 Q255 267 270 262', stroke: C.taupe, 'stroke-width': 1.2, fill: 'none', 'stroke-linecap': 'round', opacity: 0.7 }, ato3);
  const unhaD = 'M255 112 C272 116 279 148 277 192 C276 200 268 205 255 205 C242 205 234 200 233 192 C231 148 238 116 255 112 Z';
  s('path', { d: 'M231 196 C233 210 277 210 279 196', stroke: C.taupe, 'stroke-width': 1.3, fill: 'none', 'stroke-linecap': 'round' }, ato3);
  s('path', { d: unhaD, fill: '#FBF5F1', stroke: C.taupe, 'stroke-width': 1.4 }, ato3);
  const clipU = s('clipPath', { id: 'clip-esmalte' }, defs);
  const revela = s('rect', { x: 226, y: 208, width: 60, height: 0 }, clipU);
  s('path', { d: unhaD, fill: C.esmalte, 'clip-path': 'url(#clip-esmalte)' }, ato3);
  const brilho = s('path', { d: 'M243 134 C240 152 240 170 242 186', stroke: C.branco, 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none', opacity: 0 }, ato3);
  const pincel = s('g', {}, ato3);
  // desenhado apontando para baixo, com a ponta em (0,0)
  const pincelCorpo = s('g', { transform: 'rotate(28)' }, pincel);
  s('path', { d: 'M-4.5 -14 Q0 4 4.5 -14 Z', fill: C.esmalte }, pincelCorpo);
  s('rect', { x: -1.4, y: -46, width: 2.8, height: 33, fill: C.cacau }, pincelCorpo);
  s('rect', { x: -9, y: -128, width: 18, height: 84, rx: 5, fill: C.marrom }, pincelCorpo);
  s('path', { d: 'M-4 -120 v68', stroke: 'rgba(255,255,255,.35)', 'stroke-width': 2, 'stroke-linecap': 'round' }, pincelCorpo);

  return { ato1, ato2, ato3, mecha, cima, baixo, farelos: Array.from(farelos.children), tesoura: tesouraMove, pecaA, pecaB, gatilho, gotas, revela, brilho, pincel };
}

export function rodarIntro({ aoTerminar }) {
  const intro = document.getElementById('intro');
  const html = document.documentElement;
  const liberar = () => {
    if (html.classList.contains('hero-livre')) return;
    html.classList.add('hero-livre');
    dispatchEvent(new Event('lm:intro-fim'));
  };
  const fim = () => {
    liberar();
    try { sessionStorage.setItem('lm_intro', '1'); } catch {}
    html.classList.remove('intro-ativa');
    html.classList.add('sem-intro');
    intro.remove();
    aoTerminar && aoTerminar();
  };

  if (!html.classList.contains('intro-ativa') || !intro) { intro && intro.remove(); aoTerminar && aoTerminar(); return; }

  const gsap = window.gsap;
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const logo = document.getElementById('intro-logo');
  const fala = document.getElementById('intro-fala');
  const pular = document.getElementById('intro-pular');
  pular.focus({ preventScroll: true });

  if (!gsap || reduz) {
    // versão calma: só a logo aparece e some
    logo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, fill: 'forwards' });
    const t = setTimeout(() => intro.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }).finished.then(fim), 1300);
    pular.addEventListener('click', () => { clearTimeout(t); fim(); }, { once: true });
    return;
  }

  const c = montarCena(document.getElementById('cena'));
  const nome = logo.querySelectorAll('.lg-nome path');
  const sub = logo.querySelectorAll('.lg-sub path');

  const tl = gsap.timeline({ defaults: { ease: 'power3.out' }, onComplete: fim });

  const dizer = (txt, at) => {
    tl.call(() => { fala.textContent = txt; }, null, at);
    tl.fromTo(fala, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35 }, at);
  };

  /* ATO 1 */
  gsap.set(c.tesoura, { x: 140, opacity: 0 });
  gsap.set(c.mecha, { opacity: 0, y: -10 });
  tl.to(c.mecha, { opacity: 1, y: 0, duration: 0.45 }, 0.05);
  dizer('Hair', 0.1);
  tl.to(c.tesoura, { x: 0, opacity: 1, duration: 0.55 }, 0.2);
  const abertura = { v: 0 };
  const girar = () => {
    c.pecaA.setAttribute('transform', `rotate(${abertura.v})`);
    c.pecaB.setAttribute('transform', `rotate(${-abertura.v})`);
  };
  tl.to(abertura, { v: 24, duration: 0.3, ease: 'power2.out', onUpdate: girar }, 0.3);
  tl.to(abertura, { v: 0, duration: 0.14, ease: 'power4.in', onUpdate: girar }, 0.78);
  tl.to(c.baixo, { y: 62, rotation: 9, transformOrigin: '50% 0%', opacity: 0, duration: 0.8, ease: 'power2.in' }, 0.9);
  tl.to(c.farelos, { opacity: 1, duration: 0.05, stagger: 0.01 }, 0.9);
  tl.to(c.farelos, { y: () => 40 + Math.random() * 50, x: () => (Math.random() - 0.5) * 30, rotation: () => (Math.random() - 0.5) * 120, opacity: 0, duration: 0.9, ease: 'power1.in', stagger: 0.02 }, 0.95);
  tl.to(c.tesoura, { x: 120, opacity: 0, duration: 0.45, ease: 'power2.in' }, 1.15);
  tl.to(c.cima, { opacity: 0, y: -8, duration: 0.35, ease: 'power2.in' }, 1.35);
  tl.to(fala, { opacity: 0, duration: 0.2 }, 1.4);

  /* ATO 2 */
  const a2 = 1.5;
  tl.fromTo(c.ato2, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.4 }, a2);
  dizer('Make-up', a2);
  const borrifo = (at) => {
    tl.to(c.gatilho, { y: 5, duration: 0.1, ease: 'power2.out' }, at);
    tl.to(c.gatilho, { y: 0, duration: 0.18, ease: 'power2.out' }, at + 0.12);
    tl.fromTo(c.gotas,
      { attr: { cx: 190, cy: 122.5 }, opacity: 0, scale: 0.4, transformOrigin: '50% 50%' },
      {
        attr: { cx: () => 230 + Math.random() * 150, cy: () => 122 + (Math.random() - 0.5) * 120 },
        opacity: () => 0.35 + Math.random() * 0.5, scale: () => 1 + Math.random() * 1.4,
        duration: 0.55, ease: 'power3.out', stagger: { each: 0.004, from: 'random' },
      }, at + 0.04);
    tl.to(c.gotas, { opacity: 0, y: () => -6 + Math.random() * 14, duration: 0.5, ease: 'power1.out', stagger: { each: 0.003, from: 'random' } }, at + 0.45);
  };
  borrifo(a2 + 0.35);
  tl.to(c.ato2, { opacity: 0, y: -10, duration: 0.35, ease: 'power2.in' }, a2 + 1.05);
  tl.to(fala, { opacity: 0, duration: 0.2 }, a2 + 1.1);

  /* ATO 3 */
  const a3 = a2 + 1.3;
  gsap.set(c.pincel, { x: 300, y: 60 });
  tl.fromTo(c.ato3, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.4 }, a3);
  dizer('Nails', a3);
  tl.to(c.pincel, { x: 255, y: 200, duration: 0.4, ease: 'power3.out' }, a3 + 0.15);
  const passada = (xBase, at) => {
    tl.to(c.pincel, { x: xBase, y: 200, duration: 0.1, ease: 'power1.out' }, at);
    tl.to(c.pincel, { x: xBase + (255 - xBase) * 0.3, y: 124, duration: 0.32, ease: 'power2.inOut' }, at + 0.1);
  };
  passada(255, a3 + 0.55);
  tl.to(c.revela, { attr: { y: 108, height: 100 }, duration: 0.32, ease: 'power2.inOut' }, a3 + 0.65);
  passada(243, a3 + 0.98);
  passada(267, a3 + 1.38);
  tl.to(c.pincel, { x: 330, y: 40, opacity: 0, duration: 0.4, ease: 'power2.in' }, a3 + 1.8);
  tl.to(c.brilho, { opacity: 0.85, duration: 0.3 }, a3 + 1.7);
  tl.to(c.ato3, { opacity: 0, scale: 0.96, transformOrigin: '50% 50%', duration: 0.35, ease: 'power2.in' }, a3 + 2.05);
  tl.to(fala, { opacity: 0, duration: 0.2 }, a3 + 2.05);

  /* ATO 4: logo */
  const a4 = a3 + 2.2;
  tl.set(logo, { opacity: 1 }, a4);
  tl.from(nome, { opacity: 0, y: 26, filter: 'blur(6px)', duration: 0.6, stagger: 0.035, ease: 'power3.out' }, a4);
  tl.from(sub, { opacity: 0, x: (i) => (6 - i) * 9, duration: 0.7, stagger: 0.02, ease: 'power3.out' }, a4 + 0.35);

  // voo até o cabeçalho
  tl.add(() => {
    liberar();
    const destino = document.getElementById('marca-logo').getBoundingClientRect();
    const origem = logo.getBoundingClientRect();
    const escala = destino.width / origem.width;
    const dx = destino.left + destino.width / 2 - (origem.left + origem.width / 2);
    const dy = destino.top + destino.height / 2 - (origem.top + origem.height / 2);
    gsap.to(logo, { x: `+=${dx}`, y: `+=${dy}`, scale: escala, duration: 0.85, ease: 'expo.inOut' });
    gsap.to(intro, { backgroundColor: 'rgba(255,255,255,0)', duration: 0.6, delay: 0.3, ease: 'power2.out' });
    gsap.to(pular, { opacity: 0, duration: 0.2 });
  }, a4 + 1.2);
  tl.to({}, { duration: 0.9 }, a4 + 1.2);

  pular.addEventListener('click', () => {
    tl.kill();
    intro.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).finished.then(fim);
  }, { once: true });
  document.addEventListener('keydown', function esc(e) {
    if (e.key === 'Escape' && document.getElementById('intro')) { pular.click(); document.removeEventListener('keydown', esc); }
  });
}
