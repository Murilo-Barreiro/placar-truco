'use strict';

// Painéis flutuantes (menu de sons, ajustes): abrir, fechar e foco, iguais para todos.
// Enquanto um painel está aberto, o resto da tela fica "inert" (não recebe toque nem
// foco) e um véu escurece o fundo. Fecha com Esc, com o botão X ou tocando no véu
// (esse toque não chega no placar) e devolve o foco ao botão que abriu.
const Paineis = (() => {
  let aberto = null;
  const resto = () => [
    document.getElementById('placar'),
    document.querySelector('.barra'),
    document.getElementById('abrir-ajustes'),
  ];

  function registrar({ botao, painel, fundo, fechar, primeiroFoco, aoFechar }) {
    if (!botao || !painel || !fundo || !fechar) return null;
    const p = {};

    p.abrir = () => {
      if (aberto && aberto !== p) aberto.fechar(false);
      painel.hidden = false;
      fundo.hidden = false;
      botao.setAttribute('aria-expanded', 'true');
      resto().forEach((el) => { if (el) el.inert = true; });
      aberto = p;
      const alvo = (primeiroFoco && primeiroFoco()) || fechar;
      alvo.focus({ preventScroll: true });
    };

    p.fechar = (devolverFoco = true) => {
      if (painel.hidden) return;
      painel.hidden = true;
      fundo.hidden = true;
      botao.setAttribute('aria-expanded', 'false');
      resto().forEach((el) => { if (el) el.inert = false; });
      if (aberto === p) aberto = null;
      if (devolverFoco) botao.focus({ preventScroll: true });
      if (aoFechar) aoFechar();
    };

    botao.addEventListener('click', () => (aberto === p ? p.fechar() : p.abrir()));
    fechar.addEventListener('click', () => p.fechar());
    fundo.addEventListener('click', () => p.fechar());
    return p;
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && aberto) aberto.fechar();
  });

  // Fecha o painel aberto, se houver (ex.: depois de "Jogar com estas duplas")
  return { registrar, fechar: () => { if (aberto) aberto.fechar(); } };
})();
