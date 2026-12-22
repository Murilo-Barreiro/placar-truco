'use strict';

// ---------- Ajustes (salvos no aparelho) ----------
// As outras partes do app leem Ajustes.valores e reagem a mudanças com
// Ajustes.aoMudar((chave, valor) => ...). Tudo passa por validar(), então um valor
// estragado no armazenamento volta ao padrão em vez de quebrar o app.
const Ajustes = (() => {
  const CHAVE = 'truco:ajustes';
  const PADRAO = Object.freeze({
    alvo: 12, serie: 0, tema: 'escuro', volume: 1, somVitoria: '',
    vibrar: true, telaLigada: true, frente: false, cartas: false, maoEscura: true,
    corNos: '', corEles: '', // '' = cor do design system (tokens.css)
  });
  const ALVO_MIN = 3;
  const ALVO_MAX = 30;
  const TEMAS = ['auto', 'escuro', 'claro'];
  const SERIES = [0, 3, 5]; // 0 = partidas avulsas

  function validar(v) {
    const o = { ...PADRAO };
    if (!v || typeof v !== 'object') return o;
    if (Number.isInteger(v.alvo) && v.alvo >= ALVO_MIN && v.alvo <= ALVO_MAX) o.alvo = v.alvo;
    if (TEMAS.includes(v.tema)) o.tema = v.tema;
    if (typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1) o.volume = v.volume;
    if (SERIES.includes(v.serie)) o.serie = v.serie;
    if (typeof v.somVitoria === 'string' && v.somVitoria.length <= 64) o.somVitoria = v.somVitoria;
    ['vibrar', 'telaLigada', 'frente', 'cartas', 'maoEscura'].forEach((k) => { if (typeof v[k] === 'boolean') o[k] = v[k]; });
    ['corNos', 'corEles'].forEach((k) => { if (/^#[0-9a-f]{6}$/.test(v[k])) o[k] = v[k]; });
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

  // Frente a frente: o CSS gira o painel de cima quando o <html> tem data-frente
  const aplicarFrente = () => document.documentElement.toggleAttribute('data-frente', Ajustes.valores.frente);
  aplicarFrente();
  Ajustes.aoMudar((chave) => { if (chave === 'frente') aplicarFrente(); });
})();

// ---------- Menu lateral (abas Ajustes, Duplas e Histórico) ----------
(function () {
  const $ = (id) => document.getElementById(id);
  const painel = $('painel-ajustes');
  if (!painel) return;

  Paineis.registrar({
    botao: $('abrir-ajustes'),
    painel,
    fundo: $('painel-ajustes-fundo'),
    fechar: $('fechar-ajustes'),
    primeiroFoco: () => painel.querySelector('[role="tab"][aria-selected="true"]'),
  });

  // Abas: clique ou setas ← → (padrão de abas acessíveis); só a aba ativa entra no Tab
  const abas = [...painel.querySelectorAll('[role="tab"]')];
  function ativarAba(aba, focar) {
    abas.forEach((a) => {
      const ativa = a === aba;
      a.setAttribute('aria-selected', String(ativa));
      a.tabIndex = ativa ? 0 : -1;
      $(a.getAttribute('aria-controls')).hidden = !ativa;
    });
    painel.scrollTop = 0;
    if (focar) aba.focus();
  }
  abas.forEach((a, i) => {
    a.addEventListener('click', () => ativarAba(a, false));
    a.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      ativarAba(abas[(i + (e.key === 'ArrowRight' ? 1 : abas.length - 1)) % abas.length], true);
    });
  });

  const ui = {
    menos: $('alvo-menos'),
    mais: $('alvo-mais'),
    alvo: $('alvo-valor'),
    temas: [...painel.querySelectorAll('[data-tema]')],
    series: [...painel.querySelectorAll('[data-serie]')],
    volume: $('volume'),
    volumeValor: $('volume-valor'),
    chaves: [...painel.querySelectorAll('[data-ajuste]')],
    restaurar: $('restaurar-ajustes'),
  };

  ui.menos.addEventListener('click', () => Ajustes.definir('alvo', Ajustes.valores.alvo - 1));
  ui.mais.addEventListener('click', () => Ajustes.definir('alvo', Ajustes.valores.alvo + 1));
  ui.temas.forEach((b) => b.addEventListener('click', () => Ajustes.definir('tema', b.dataset.tema)));
  ui.series.forEach((b) => b.addEventListener('click', () => Ajustes.definir('serie', Number(b.dataset.serie))));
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
    ui.series.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.serie) === v.serie)));
    const pct = Math.round(v.volume * 100);
    if (document.activeElement !== ui.volume) ui.volume.value = pct;
    ui.volumeValor.textContent = pct === 0 ? 'Mudo' : `${pct}%`;
    ui.volume.setAttribute('aria-valuetext', pct === 0 ? 'Mudo' : `${pct}%`);
    ui.chaves.forEach((b) => b.setAttribute('aria-checked', String(v[b.dataset.ajuste])));
  }

  mostrar();
  Ajustes.aoMudar(mostrar);
})();
