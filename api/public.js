import { dbPublico, json, erro, ipHash, limitar, falhaInterna } from './_lib/core.js';

const CHAVES_SALAO = ['whatsapp', 'instagram', 'endereco', 'horario', 'cnpj', 'pix_chave', 'pix_nome', 'pix_cidade', 'sinal_percentual'];

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return erro(res, 405, 'Método não permitido.');
  }
  // Parâmetros são ignorados; quem tentar furar o cache da CDN com ?x=1, ?x=2... esbarra no limite por IP abaixo.

  try {
    const sql = dbPublico();
    if (!(await limitar(sql, `pub:${ipHash(req)}`, 60, 60))) {
      return erro(res, 429, 'Muitas requisições. Aguarde um minuto.');
    }

    const [servicos, respostas, config] = await Promise.all([
      sql`select id, categoria, nome, descricao, preco, preco_credito, pagamento_obs, a_partir, duracao_min
          from servicos order by ordem, nome`,
      sql`select id, titulo, palavras, resposta, botao_rapido
          from robo_respostas order by ordem, titulo`,
      sql`select chave, valor from config`,
    ]);

    const cfg = Object.fromEntries(config.map((c) => [c.chave, c.valor]));
    const salao = Object.fromEntries(CHAVES_SALAO.map((k) => [k, cfg[k] || '']));

    return json(
      res,
      200,
      {
        servicos: servicos.map((s) => ({ ...s, preco: s.preco === null ? null : Number(s.preco), preco_credito: s.preco_credito === null ? null : Number(s.preco_credito) })),
        robo: {
          nome: cfg.robo_nome || 'Mel',
          saudacao: cfg.robo_saudacao || '',
          fallback: cfg.robo_fallback || '',
          respostas,
        },
        salao,
      },
      { 'Cache-Control': 'public, max-age=0, s-maxage=15, stale-while-revalidate=120' }
    );
  } catch (e) {
    return falhaInterna(res, e);
  }
}
