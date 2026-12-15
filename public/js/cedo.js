// Roda antes de pintar a página: decide se a abertura animada aparece.
(function () {
  var d = document.documentElement;
  d.classList.add('js');
  var mostrar = true;
  try { if (sessionStorage.getItem('lm_intro') === '1') mostrar = false; } catch (e) {}
  if (/^\/(privacidade|termos|cookies|cancelamento-e-reembolso|acessibilidade)/.test(location.pathname)) mostrar = false;
  d.classList.add(mostrar ? 'intro-ativa' : 'sem-intro');
})();
