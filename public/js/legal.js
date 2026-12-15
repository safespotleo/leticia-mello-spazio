// Textos legais. Revisar com a cliente antes de publicar em definitivo.
const ATUALIZADO = '14 de dezembro de 2026';

const topo = (titulo, intro) => `
  <section class="pagina-topo"><div class="contem"><h1>${titulo}</h1>${intro ? `<p>${intro}</p>` : ''}<p class="atualizado">Última atualização: ${ATUALIZADO}</p></div></section>`;

const contato = (d, esc) => `pelo WhatsApp <a href="https://wa.me/${esc(d.salao.whatsapp)}" target="_blank" rel="noopener noreferrer">+${esc(d.salao.whatsapp)}</a> ou pessoalmente no endereço ${esc(d.salao.endereco)}`;

const idEmpresa = (d, esc) => `Letícia Mello Spazio Beauty${d.salao.cnpj ? `, CNPJ ${esc(d.salao.cnpj)}` : ''}, com endereço em ${esc(d.salao.endereco)}`;

export const paginasLegais = {
  '/privacidade': {
    titulo: 'Política de privacidade',
    html: (d, esc) => `${topo('Política de privacidade', 'Como tratamos os seus dados pessoais, em linguagem simples e de acordo com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).')}
    <section class="legal"><div class="contem">
      <h2>Quem cuida dos seus dados</h2>
      <p>A controladora dos dados é ${idEmpresa(d, esc)}. A responsável pelo tratamento (encarregada) é a própria Letícia Mello, que você encontra ${contato(d, esc)}.</p>

      <h2>Quais dados coletamos e por quê</h2>
      <ul>
        <li><strong>Pedido de agendamento:</strong> nome, WhatsApp, serviço, dia, horário e a observação que você escrever. Usamos para confirmar o seu horário, inclusive com uma mensagem automática no WhatsApp quando a Letícia confirma, e para manter o histórico dos seus atendimentos. Base legal: execução de contrato e procedimentos preliminares a seu pedido (art. 7º, V) e o seu consentimento (art. 7º, I).</li>
        <li><strong>Comprovante do sinal:</strong> a imagem ou PDF do Pix que você anexa. Ele pode mostrar seu nome, banco e valor pago, e serve só para conferir o pagamento. Fica guardado em área restrita, que só a Letícia acessa com senha. Base legal: execução de contrato (art. 7º, V) e exercício regular de direitos (art. 7º, VI).</li>
        <li><strong>Segurança do site:</strong> uma versão embaralhada (hash) do endereço de internet de quem usa o site, para limitar tentativas abusivas e envio de spam. Não guardamos o endereço em si. Base legal: legítimo interesse (art. 7º, IX).</li>
        <li><strong>Conversa com a Mel:</strong> a assistente virtual responde dentro do seu próprio navegador. O que você escreve para ela não é enviado aos nossos servidores e é apagado quando você fecha a aba.</li>
      </ul>
      <p>Não pedimos CPF, documentos ou dados de pagamento pelo site, e não vendemos nem compartilhamos dados para publicidade.</p>

      <h2>Com quem os dados são compartilhados</h2>
      <p>Usamos fornecedores que guardam ou transmitem os dados em nosso nome, com medidas de segurança: a Vercel (hospedagem do site), a Neon (banco de dados) e o WhatsApp (envio da mensagem de confirmação). Eles podem processar dados fora do Brasil, em países com proteção adequada ou com cláusulas contratuais previstas no art. 33 da LGPD. Ao clicar em links para WhatsApp, Instagram, Google Maps, Waze ou Uber, você passa a seguir a política de privacidade de cada uma dessas empresas.</p>

      <h2>Por quanto tempo guardamos</h2>
      <p>Comprovantes são apagados automaticamente 90 dias depois da data do atendimento. Pedidos e histórico de atendimentos são apagados 12 meses depois de enviados, ou antes, se você pedir. Registros de segurança são apagados em até 24 horas.</p>

      <h2>Seus direitos</h2>
      <p>Você pode, a qualquer momento e sem custo: confirmar se tratamos seus dados, acessá-los, corrigi-los, pedir que sejam apagados, revogar o consentimento, pedir a portabilidade e saber com quem foram compartilhados (art. 18 da LGPD). Basta pedir ${contato(d, esc)}. Respondemos em até 15 dias. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD), em gov.br/anpd.</p>

      <h2>Segurança</h2>
      <p>O site usa conexão criptografada (HTTPS), acesso ao painel protegido por senha com limite de tentativas, banco de dados com permissões separadas para o público e para a administração, e cabeçalhos de segurança contra ataques comuns da internet.</p>

      <h2>Crianças e adolescentes</h2>
      <p>Pedidos para menores de 18 anos devem ser feitos pelo responsável legal.</p>

      <h2>Mudanças nesta política</h2>
      <p>Se esta política mudar, a data no topo da página será atualizada.</p>
    </div></section>`,
  },

  '/termos': {
    titulo: 'Termos de uso',
    html: (d, esc) => `${topo('Termos de uso', 'Regras para usar este site.')}
    <section class="legal"><div class="contem">
      <h2>Sobre o site</h2>
      <p>Este site é de ${idEmpresa(d, esc)}, e serve para apresentar os serviços, mostrar valores de referência, explicar como chegar e receber pedidos de agendamento.</p>
      <h2>Pedidos de agendamento e sinal</h2>
      <p>Para pedir um horário pelo site é preciso pagar, por Pix, um sinal de parte do valor do serviço (o percentual aparece na página de agendamento) e anexar o comprovante. O sinal é descontado do valor no dia. O agendamento só vale depois que a Letícia confere o pagamento e confirma pelo WhatsApp. Se o horário não puder ser atendido, o sinal é devolvido integralmente. Informe dados verdadeiros: pedidos com dados falsos ou comprovantes que não correspondam a um pagamento real são cancelados.</p>
      <h2>Valores</h2>
      <p>Os valores mostrados são de referência e podem mudar sem aviso. Alguns serviços dependem de avaliação (por exemplo, micropigmentação, remoção a laser, comprimento do cabelo e pacotes de noiva). O valor final é sempre combinado antes do atendimento.</p>
      <h2>Assistente virtual</h2>
      <p>A Mel dá respostas automáticas a partir de informações cadastradas pelo salão. Em caso de dúvida importante, como alergias, gestação ou uso de medicamentos, fale diretamente com a Letícia antes de qualquer procedimento.</p>
      <h2>Uso adequado</h2>
      <p>Não é permitido tentar acessar áreas restritas, sobrecarregar o site com requisições automáticas, enviar conteúdo ofensivo ou usar o site para fins ilegais.</p>
      <h2>Direitos autorais</h2>
      <p>Fotos, textos, logotipo e identidade visual pertencem a Letícia Mello Spazio Beauty ou foram usados com autorização. Não copie nem reutilize sem permissão por escrito. As fotos de clientes foram publicadas com autorização das próprias clientes.</p>
      <h2>Responsabilidade</h2>
      <p>Fazemos o possível para manter o site no ar e as informações corretas, mas ele pode ficar fora do ar por manutenção ou por problemas de terceiros. Links externos são de responsabilidade de quem os mantém.</p>
      <h2>Lei e foro</h2>
      <p>Estes termos seguem a lei brasileira, incluindo o Código de Defesa do Consumidor. Fica eleito o foro da comarca de Arapongas-PR, sem prejuízo do seu direito de usar o foro do seu domicílio.</p>
    </div></section>`,
  },

  '/cookies': {
    titulo: 'Política de cookies',
    html: (d, esc) => `${topo('Política de cookies', 'O que fica guardado no seu navegador quando você usa este site.')}
    <section class="legal"><div class="contem">
      <h2>Essenciais (sempre ativos)</h2>
      <ul>
        <li><strong>Conversa com a Mel</strong> (armazenamento da sessão): mantém a conversa enquanto você troca de página. Some quando você fecha a aba.</li>
        <li><strong>Abertura animada</strong> (armazenamento da sessão): lembra que você já viu a abertura, para ela não repetir.</li>
        <li><strong>Sua escolha sobre cookies</strong> (armazenamento local): guarda se você aceitou ou não o mapa do Google.</li>
        <li><strong>Sessão do painel</strong> (cookie seguro, só para a administração do salão): mantém a equipe conectada por até 8 horas.</li>
      </ul>
      <h2>De terceiros (só com sua permissão)</h2>
      <p>O mapa da página Como chegar é do Google e só carrega se você clicar em "Mostrar mapa" ou aceitar no aviso de cookies. Ao carregar, o Google pode gravar cookies próprios, conforme a política dele.</p>
      <h2>O que não usamos</h2>
      <p>Não usamos cookies de publicidade, de rastreamento entre sites ou de análise de comportamento.</p>
      <h2>Como mudar sua escolha</h2>
      <p>Clique em "Preferências de cookies" no rodapé do site a qualquer momento, ou apague os dados do site nas configurações do seu navegador.</p>
    </div></section>`,
  },

  '/cancelamento-e-reembolso': {
    titulo: 'Cancelamento e reembolso',
    html: (d, esc) => `${topo('Cancelamento e reembolso', 'Como remarcar, cancelar e quando há devolução de valores.')}
    <section class="legal"><div class="contem">
      <h2>Remarcar ou cancelar</h2>
      <p>Pedimos aviso com pelo menos 24 horas de antecedência, ${contato(d, esc)}. Assim o horário pode ser oferecido a outra cliente. Atrasos acima de 15 minutos podem exigir remarcação para não prejudicar a agenda seguinte.</p>
      <h2>Sinal de reserva</h2>
      <p>Os agendamentos feitos pelo site pedem um sinal pago por Pix, com o percentual mostrado na página de agendamento, que é descontado do valor do serviço no dia. Pacotes combinados pelo WhatsApp, como o Dia da Noiva, também podem pedir sinal. Em todos os casos:</p>
      <ul>
        <li>cancelamento com 48 horas ou mais de antecedência: o sinal é devolvido integralmente ou vira crédito, você escolhe;</li>
        <li>cancelamento com menos de 48 horas ou falta sem aviso: o sinal pode ficar retido para cobrir o horário reservado;</li>
        <li>se o cancelamento partir do salão, ou se o horário pedido não puder ser confirmado, o sinal é sempre devolvido integralmente.</li>
      </ul>
      <h2>Direito de arrependimento</h2>
      <p>Quando um serviço for contratado e pago à distância (por exemplo, por WhatsApp ou Pix), você pode desistir em até 7 dias da contratação e receber o valor de volta, conforme o art. 49 do Código de Defesa do Consumidor, desde que o serviço ainda não tenha sido realizado.</p>
      <h2>Satisfação com o resultado</h2>
      <p>Se algo não ficou como combinado, fale com a Letícia em até 7 dias. Na micropigmentação e na extensão de cílios, o retoque ou a manutenção previstos no serviço corrigem ajustes de cor e falhas naturais da cicatrização. Reações que pareçam alergia devem ser comunicadas imediatamente.</p>
      <h2>Como é feita a devolução</h2>
      <p>Devoluções são feitas pelo mesmo meio de pagamento, ou por Pix, em até 7 dias úteis depois de combinadas.</p>
    </div></section>`,
  },

  '/acessibilidade': {
    titulo: 'Acessibilidade',
    html: (d, esc) => `${topo('Acessibilidade', 'Queremos que todo mundo consiga usar este site.')}
    <section class="legal"><div class="contem">
      <h2>O que fizemos</h2>
      <ul>
        <li>Seguimos as recomendações das Diretrizes de Acessibilidade para Conteúdo Web (WCAG 2.2, nível AA) e da Lei Brasileira de Inclusão (Lei nº 13.146/2015).</li>
        <li>Textos com contraste adequado sobre o fundo, em tamanho confortável e que podem ser ampliados até 200% sem perder conteúdo.</li>
        <li>Tudo pode ser usado só pelo teclado, com o foco sempre visível, e há um atalho "Pular para o conteúdo" no topo.</li>
        <li>Imagens com descrição em texto, formulários com rótulos e mensagens de erro claras, e páginas com títulos e marcos para leitores de tela.</li>
        <li>Se o seu aparelho pede menos movimento, a abertura e as animações ficam mais simples, e a abertura pode ser pulada a qualquer momento.</li>
        <li>O site funciona bem no celular, com botões de pelo menos 44 pixels.</li>
      </ul>
      <h2>Encontrou alguma barreira?</h2>
      <p>Conte para a gente ${contato(d, esc)}. Vamos corrigir e, enquanto isso, fazemos o seu agendamento por outro meio.</p>
    </div></section>`,
  },
};
