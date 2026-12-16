'use strict';

// ---------- Ajustes (salvos no aparelho) ----------
// As outras partes do app leem Ajustes.valores e reagem a mudanças com
// Ajustes.aoMudar((chave, valor) => ...). Tudo passa por validar(), então um valor
// estragado no armazenamento volta ao padrão em vez de quebrar o app.
const Ajustes = (() => {
  const CHAVE = 'truco:ajustes';
  const PADRAO = Object.freeze({ alvo: 12, tema: 'escuro', volume: 1, vibrar: true, telaLigada: true });
  const ALVO_MIN = 3;
  const ALVO_MAX = 30;
  const TEMAS = ['auto', 'escuro', 'claro'];

  function validar(v) {
    const o = { ...PADRAO };
    if (!v || typeof v !== 'object') return o;
    if (Number.isInteger(v.alvo) && v.alvo >= ALVO_MIN && v.alvo <= ALVO_MAX) o.alvo = v.alvo;
    if (TEMAS.includes(v.tema)) o.tema = v.tema;
    if (typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1) o.volume = v.volume;
    if (typeof v.vibrar === 'boolean') o.vibrar = v.vibrar;
    if (typeof v.telaLigada === 'boolean') o.telaLigada = v.telaLigada;
    return o;
  }

  let valores;
  try { valores = validar(JSON.parse(localStorage.getItem(CHAVE))); } catch { valores = validar(null); }
  const ouvintes = [];

  function definir(chave, valor) {
    const novo = validar({ ...valores, [chave]: valor });
    if (novo[chave] === valores[chave]) return; // inválido ou igual: nada muda
    valores = novo;
    try { localStorage.setItem(CHAVE, JSON.stringify(valores)); } catch { /* segue só nesta sessão */ }
    ouvintes.forEach((fn) => fn(chave, valores[chave]));
  }

  return {
    get valores() { return valores; },
    definir,
    restaurar: () => Object.keys(PADRAO).forEach((k) => definir(k, PADRAO[k])),
    aoMudar: (fn) => ouvintes.push(fn),
    ALVO_MIN,
    ALVO_MAX,
  };
})();

// ---------- Tema (escuro, claro ou automático) ----------
// O <head> já aplica o tema salvo antes de desenhar a página (sem "piscar" escuro);
// aqui ele é mantido em dia: mudança no ajuste, ou no tema do celular quando "auto".
(function () {
  const midia = window.matchMedia('(prefers-color-scheme: light)');
  const meta = document.querySelector('meta[name="theme-color"]');
  const cap = window.Capacitor;
  const barras = cap && cap.isNativePlatform && cap.isNativePlatform() ? cap.registerPlugin('SystemBars') : null;

  function aplicar() {
    const escolhido = Ajustes.valores.tema;
    const tema = escolhido === 'auto' ? (midia.matches ? 'claro' : 'escuro') : escolhido;
    document.documentElement.dataset.theme = tema;
    if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--fundo').trim();
    // App Android: ícones da barra de status claros no tema escuro e escuros no claro
    if (barras) barras.setStyle({ style: tema === 'claro' ? 'LIGHT' : 'DARK' }).catch(() => {});
  }

  aplicar();
  midia.addEventListener('change', () => { if (Ajustes.valores.tema === 'auto') aplicar(); });
  Ajustes.aoMudar((chave) => { if (chave === 'tema') aplicar(); });
})();

// ---------- Barra lateral de ajustes ----------
(function () {
  const $ = (id) => document.getElementById(id);
  const painel = $('painel-ajustes');
  if (!painel) return;

  Paineis.registrar({
    botao: $('abrir-ajustes'),
    painel,
    fundo: $('painel-ajustes-fundo'),
    fechar: $('fechar-ajustes'),
  });

  const ui = {
    menos: $('alvo-menos'),
    mais: $('alvo-mais'),
    alvo: $('alvo-valor'),
    temas: [...painel.querySelectorAll('[data-tema]')],
    volume: $('volume'),
    volumeValor: $('volume-valor'),
    chaves: [...painel.querySelectorAll('[data-ajuste]')],
    restaurar: $('restaurar-ajustes'),
  };

  ui.menos.addEventListener('click', () => Ajustes.definir('alvo', Ajustes.valores.alvo - 1));
  ui.mais.addEventListener('click', () => Ajustes.definir('alvo', Ajustes.valores.alvo + 1));
  ui.temas.forEach((b) => b.addEventListener('click', () => Ajustes.definir('tema', b.dataset.tema)));
  ui.volume.addEventListener('input', () => Ajustes.definir('volume', Number(ui.volume.value) / 100));
  ui.chaves.forEach((b) => b.addEventListener('click', () => {
    Ajustes.definir(b.dataset.ajuste, !Ajustes.valores[b.dataset.ajuste]);
  }));
  ui.restaurar.addEventListener('click', () => Ajustes.restaurar());

  // Mostra os valores atuais em todos os controles
  function mostrar() {
    const v = Ajustes.valores;
    ui.alvo.textContent = v.alvo;
    ui.menos.disabled = v.alvo <= Ajustes.ALVO_MIN;
    ui.mais.disabled = v.alvo >= Ajustes.ALVO_MAX;
    ui.temas.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tema === v.tema)));
    const pct = Math.round(v.volume * 100);
    if (document.activeElement !== ui.volume) ui.volume.value = pct;
    ui.volumeValor.textContent = pct === 0 ? 'Mudo' : `${pct}%`;
    ui.volume.setAttribute('aria-valuetext', pct === 0 ? 'Mudo' : `${pct}%`);
    ui.chaves.forEach((b) => b.setAttribute('aria-checked', String(v[b.dataset.ajuste])));
  }

  mostrar();
  Ajustes.aoMudar(mostrar);
})();
