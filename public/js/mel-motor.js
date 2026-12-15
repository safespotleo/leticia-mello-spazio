// Motor de respostas da Mel: palavras-chave configuradas no painel + leitura dos serviços.
// Não usa IA externa: responde na hora, sem custo e sem mandar a conversa para servidores.

export const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const PARADAS = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'para', 'pra', 'em', 'no', 'na', 'e', 'a', 'o', 'as', 'os', 'por', 'um', 'uma', 'fio']);
const INTENCAO_PRECO = ['preco', 'precos', 'valor', 'valores', 'quanto', 'custa', 'custo', 'cobra'];

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2, minimumFractionDigits: 0 });

export function precoTexto(s) {
  if (s.preco === null || s.preco === undefined) return 'sob consulta';
  return (s.a_partir ? 'a partir de ' : '') + brl.format(s.preco);
}

/** Linha do crédito: "R$ 155 no crédito", "à vista ou no crédito" ou a observação cadastrada. */
export function creditoTexto(s) {
  if (s.preco === null || s.preco === undefined) return '';
  const partes = [];
  if (s.preco_credito !== null && s.preco_credito !== undefined) {
    partes.push(Number(s.preco_credito) === Number(s.preco) ? 'mesmo valor no crédito' : `${brl.format(s.preco_credito)} no crédito`);
  }
  if (s.pagamento_obs) partes.push(s.pagamento_obs);
  return partes.join(', ');
}

export function precoCompleto(s) {
  if (s.preco === null || s.preco === undefined) return 'sob consulta';
  const c = creditoTexto(s);
  return `${precoTexto(s)} à vista${c ? ` (${c})` : ''}`;
}

function casa(token, kw) {
  if (token === kw) return true;
  if (kw.length >= 4 && token.startsWith(kw)) return true;
  if (token.length >= 5 && kw.startsWith(token) && kw.length - token.length <= 2) return true;
  return false;
}

export function criarMotor(dados) {
  const servicos = dados.servicos || [];
  const robo = dados.robo || {};
  const salao = dados.salao || {};
  const respostas = (robo.respostas || []).map((r) => ({
    ...r,
    kws: String(r.palavras || '').split(',').map(norm).filter(Boolean),
    tituloN: norm(r.titulo),
  }));
  const tokensServico = servicos.map((s) => ({
    s,
    toks: norm(s.nome).split(' ').filter((t) => t.length >= 4 && !PARADAS.has(t)),
    cat: norm(s.categoria).split(' ').filter((t) => t.length >= 4 && !PARADAS.has(t)),
  }));

  const whatsLink = (texto) =>
    `https://wa.me/${salao.whatsapp || '5543996071424'}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;

  // Converte o texto configurado em partes: texto, botões e listas.
  function montar(textoBruto, extra = {}) {
    const partes = [];
    const pedacos = String(textoBruto || '').split(/(\{\{[a-z]+\}\})/g);
    let acoes = [];
    const fecharAcoes = () => { if (acoes.length) { partes.push({ tipo: 'acoes', itens: acoes }); acoes = []; } };
    for (const p of pedacos) {
      const m = p.match(/^\{\{([a-z]+)\}\}$/);
      if (!m) {
        const t = p.trim();
        if (t) { fecharAcoes(); partes.push({ tipo: 'texto', valor: t }); }
        continue;
      }
      switch (m[1]) {
        case 'agendar':
          acoes.push({ rotulo: 'Agendar pelo site', rota: extra.servicoId ? `/agendar?servico=${extra.servicoId}` : '/agendar', cheia: true, icone: 'i-calendario' });
          break;
        case 'whatsapp':
          acoes.push({ rotulo: 'Chamar no WhatsApp', link: whatsLink('Oi, Letícia! Vim pelo site.'), icone: 'i-whats' });
          break;
        case 'comochegar':
          acoes.push({ rotulo: 'Ver como chegar', rota: '/como-chegar', icone: 'i-pino' });
          break;
        case 'instagram':
          if (salao.instagram) acoes.push({ rotulo: 'Ver Instagram', link: `https://www.instagram.com/${salao.instagram}`, icone: 'i-insta' });
          break;
        case 'endereco':
          fecharAcoes(); partes.push({ tipo: 'texto', valor: salao.endereco || '' });
          break;
        case 'sinal':
          fecharAcoes(); partes.push({ tipo: 'texto', valor: `${Number(salao.sinal_percentual ?? 30)}%` });
          break;
        case 'horario':
          fecharAcoes(); partes.push({ tipo: 'texto', valor: salao.horario || '' });
          break;
        case 'precos':
        case 'servicos':
          fecharAcoes(); partes.push({ tipo: 'tabela', itens: tabelaPrecos() });
          break;
        default:
          break;
      }
    }
    fecharAcoes();
    // junta textos vizinhos (ex.: "Estamos na" + endereço)
    const juntas = [];
    for (const p of partes) {
      const ant = juntas[juntas.length - 1];
      if (p.tipo === 'texto' && ant && ant.tipo === 'texto') ant.valor = `${ant.valor} ${p.valor}`.replace(/\s+([.,!?])/g, '$1');
      else juntas.push({ ...p });
    }
    return juntas;
  }

  function tabelaPrecos(lista = servicos) {
    const itens = [];
    let catAtual = null;
    for (const s of lista) {
      if (s.categoria !== catAtual) { catAtual = s.categoria; itens.push({ cat: s.categoria }); }
      itens.push({ nome: s.nome, valor: precoTexto(s), sub: creditoTexto(s) });
    }
    return itens;
  }

  function cartaoServico(lista) {
    if (lista.length === 1) {
      const s = lista[0];
      const partes = [{ tipo: 'texto', valor: `${s.nome}: ${precoCompleto(s)}${s.duracao_min ? `, cerca de ${duracao(s.duracao_min)}` : ''}.` }];
      if (s.descricao) partes.push({ tipo: 'texto', valor: s.descricao });
      partes.push({ tipo: 'acoes', itens: [
        { rotulo: 'Agendar este', rota: `/agendar?servico=${s.id}`, cheia: true, icone: 'i-calendario' },
        { rotulo: 'Tirar dúvida no WhatsApp', link: whatsLink(`Oi, Letícia! Tenho uma dúvida sobre ${s.nome}.`), icone: 'i-whats' },
      ] });
      return partes;
    }
    return [
      { tipo: 'texto', valor: 'Encontrei estes serviços:' },
      { tipo: 'tabela', itens: lista.map((s) => ({ nome: s.nome, valor: precoTexto(s), sub: creditoTexto(s) })) },
      { tipo: 'acoes', itens: [{ rotulo: 'Agendar pelo site', rota: '/agendar', cheia: true, icone: 'i-calendario' }] },
    ];
  }

  function responder(mensagem, { respostaId } = {}) {
    if (respostaId) {
      const r = respostas.find((x) => x.id === respostaId);
      if (r) return montar(r.resposta);
    }
    const msgN = norm(mensagem);
    if (!msgN) return montar(robo.fallback);
    const toks = msgN.split(' ');
    const comEspaco = ` ${msgN} `;

    // 1) respostas configuradas
    let melhor = null, melhorPts = 0;
    for (const r of respostas) {
      let pts = r.tituloN && msgN === r.tituloN ? 100 : 0;
      for (const kw of r.kws) {
        if (kw.includes(' ')) { if (comEspaco.includes(` ${kw} `)) pts += 3; }
        else if (toks.some((t) => casa(t, kw))) pts += 2;
      }
      if (pts > melhorPts) { melhor = r; melhorPts = pts; }
    }

    // 2) serviços pelo nome
    let svcMax = 0; let svcLista = [];
    for (const { s, toks: st, cat } of tokensServico) {
      let pts = st.filter((k) => toks.some((t) => casa(t, k))).length;
      if (pts && cat.some((k) => toks.some((t) => casa(t, k)))) pts += 0.5;
      if (pts > svcMax) { svcMax = pts; svcLista = [s]; }
      else if (pts && pts === svcMax) svcLista.push(s);
    }
    const querPreco = toks.some((t) => INTENCAO_PRECO.includes(t));

    if (melhorPts >= 100) return montar(melhor.resposta);
    if (querPreco && svcMax >= 1 && svcLista.length <= 6) return cartaoServico(svcLista.slice(0, 6));
    if (svcMax >= 2 && svcMax * 2 >= melhorPts) return cartaoServico(svcLista.slice(0, 4));
    if (melhorPts >= 2) return montar(melhor.resposta);
    if (svcMax >= 1 && svcLista.length <= 4) return cartaoServico(svcLista);
    return montar(robo.fallback || 'Não entendi muito bem. Pode me dizer de outro jeito? {{whatsapp}}');
  }

  return {
    nome: robo.nome || 'Mel',
    saudacao: () => montar(robo.saudacao || 'Oi! Como posso ajudar?'),
    rapidas: () => respostas.filter((r) => r.botao_rapido).map((r) => ({ id: r.id, titulo: r.titulo })),
    responder,
  };
}

export function duracao(min) {
  if (!min) return '';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}
