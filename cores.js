'use strict';

// ---------- Cores das duplas ----------
// A pessoa escolhe UMA cor por dupla na roda; os outros tons (texto, fundo do +1, botão
// apertado, mão no escuro) são calculados aqui para os dois temas, sempre com contraste
// suficiente. Sem cor escolhida, valem as do design system (tokens.css).
const Cores = (() => {
  const CHAVE_PRONTAS = 'truco:cores-css'; // o <head> aplica antes de desenhar, sem "piscar"
  const PADRAO = { corNos: '#f2b632', corEles: '#5ab4ee' };
  // Fundo do painel e cor do texto de cada tema (iguais aos tokens --painel e --texto)
  const TEMAS = {
    escuro: { painel: [16, 20, 19], texto: [238, 242, 238], suave: 0.33, ativo: 0.53 },
    claro: { painel: [247, 246, 242], texto: [21, 25, 23], suave: 0.53, ativo: 0.75 },
  };

  const paraRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const paraHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
  const misturar = (a, b, quanto) => a.map((v, i) => v + (b[i] - v) * quanto);

  // Matiz (0 a 360) e saturação (0 a 1) no brilho máximo: a posição na roda
  function daRoda(matiz, saturacao) {
    const f = (n) => {
      const k = (n + matiz / 60) % 6;
      return 255 * (1 - saturacao * Math.max(0, Math.min(k, 4 - k, 1)));
    };
    return paraHex([f(5), f(3), f(1)]);
  }
  function naRoda(hex) {
    const [r, g, b] = paraRgb(hex);
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (!d) return { matiz: 0, saturacao: 0 };
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { matiz: h * 60, saturacao: d / max };
  }

  // Luminância e contraste da WCAG
  const luminancia = (rgb) => {
    const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contraste = (a, b) => {
    const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };

  // Clareia (rumo ao branco) ou escurece (rumo ao preto) só até chegar na luminância pedida
  function comLuminancia(rgb, minima, maxima) {
    const l = luminancia(rgb);
    if (l >= minima && l <= maxima) return rgb;
    const destino = l < minima ? [255, 255, 255] : [0, 0, 0];
    const alvo = l < minima ? minima : maxima;
    let a = 0;
    let b = 1;
    for (let i = 0; i < 16; i++) {
      const m = (a + b) / 2;
      const passou = l < minima ? luminancia(misturar(rgb, destino, m)) >= alvo : luminancia(misturar(rgb, destino, m)) <= alvo;
      if (passou) b = m; else a = m;
    }
    return misturar(rgb, destino, b);
  }

  // Fundo na cor da dupla em que o texto do tema ainda se lê
  function fundo(tema, rgb, quanto, minimo) {
    let q = quanto;
    while (q > 0.1 && contraste(misturar(tema.painel, rgb, q), tema.texto) < minimo) q -= 0.02;
    return misturar(tema.painel, rgb, q);
  }

  function tons(hex) {
    const pura = paraRgb(hex);
    const cinza = [128, 128, 128];
    return Object.fromEntries(Object.entries(TEMAS).map(([nome, tema]) => {
      const cor = comLuminancia(pura, 0.21, 1);
      const texto = nome === 'escuro' ? cor : comLuminancia(pura, 0, 0.13);
      return [nome, {
        '': cor,
        '-texto': texto,
        '-suave': fundo(tema, cor, tema.suave, 4.5),
        '-ativo': fundo(tema, cor, tema.ativo, 3),
        '-on': contraste(cor, [16, 20, 19]) >= 4.5 ? [16, 20, 19] : [255, 255, 255],
        '-ferro': comLuminancia(misturar(pura, cinza, 0.45), 0.21, 0.24),
      }];
    }));
  }

  function css() {
    const regras = { escuro: '', claro: '' };
    [['nos', Ajustes.valores.corNos], ['eles', Ajustes.valores.corEles]].forEach(([dupla, hex]) => {
      if (!hex) return;
      Object.entries(tons(hex)).forEach(([tema, t]) => {
        Object.entries(t).forEach(([sufixo, rgb]) => {
          const nome = sufixo === '-on' ? `--on-${dupla}` : `--${dupla}${sufixo}`;
          regras[tema] += `${nome}:${paraHex(rgb)};`;
        });
      });
    });
    return regras.escuro ? `:root{${regras.escuro}}[data-theme="claro"]{${regras.claro}}` : '';
  }

  function aplicar() {
    let folha = document.getElementById('cores-escolhidas');
    if (!folha) {
      folha = document.createElement('style');
      folha.id = 'cores-escolhidas';
      document.head.append(folha);
    }
    folha.textContent = css();
    try { localStorage.setItem(CHAVE_PRONTAS, folha.textContent); } catch { /* aplica de novo ao abrir */ }
  }
  aplicar();
  Ajustes.aoMudar((chave) => { if (chave === 'corNos' || chave === 'corEles') aplicar(); });

  const atual = (chave) => Ajustes.valores[chave] || PADRAO[chave];
  // Distância simples entre as duas cores: abaixo disso fica difícil diferenciar na mesa
  const parecidas = () => {
    const [a, b] = [paraRgb(atual('corNos')), paraRgb(atual('corEles'))];
    return Math.hypot(...a.map((v, i) => v - b[i])) < 90;
  };

  return { daRoda, naRoda, atual, parecidas };
})();

// ---------- Roda de cor (Ajustes → Aparência) ----------
(function () {
  const $ = (id) => document.getElementById(id);
  const botoes = [...document.querySelectorAll('[data-cor]')];
  const caixa = $('roda-caixa');
  const roda = $('roda');
  const pino = $('roda-pino');
  if (!roda) return;
  let chave = null; // qual dupla está sendo editada

  const NOMES = ['vermelho', 'laranja', 'amarelo', 'verde-limão', 'verde', 'verde-água', 'ciano', 'azul', 'azul-escuro', 'roxo', 'magenta', 'rosa'];
  const descrever = ({ matiz, saturacao }) => (saturacao < 0.08 ? 'branco'
    : `${NOMES[Math.round(matiz / 30) % 12]}${saturacao < 0.45 ? ' claro' : ''}`);

  function mostrar() {
    botoes.forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.cor === chave)));
    caixa.hidden = !chave;
    $('cores-originais').hidden = !Ajustes.valores.corNos && !Ajustes.valores.corEles;
    $('cores-aviso').textContent = Cores.parecidas() ? 'As duas cores estão parecidas: pode ser difícil diferenciar de longe.' : '';
    if (!chave) return;
    const p = Cores.naRoda(Cores.atual(chave));
    const angulo = (p.matiz * Math.PI) / 180;
    pino.style.left = `${50 + 50 * p.saturacao * Math.sin(angulo)}%`;
    pino.style.top = `${50 - 50 * p.saturacao * Math.cos(angulo)}%`;
    pino.style.background = Cores.atual(chave);
    roda.setAttribute('aria-label', `Cor de ${chave === 'corNos' ? 'Nós' : 'Eles'}`);
    roda.setAttribute('aria-valuenow', Math.round(p.matiz));
    roda.setAttribute('aria-valuetext', descrever(p));
  }

  botoes.forEach((b) => b.addEventListener('click', () => {
    chave = chave === b.dataset.cor ? null : b.dataset.cor;
    mostrar();
    if (chave) caixa.scrollIntoView({ block: 'nearest' });
  }));

  function escolher(e) {
    const r = roda.getBoundingClientRect();
    const x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
    const y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const matiz = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
    Ajustes.definir(chave, Cores.daRoda(matiz, Math.min(1, Math.hypot(x, y))));
  }
  roda.addEventListener('pointerdown', (e) => { roda.setPointerCapture(e.pointerId); escolher(e); });
  roda.addEventListener('pointermove', (e) => { if (roda.hasPointerCapture(e.pointerId)) escolher(e); });

  // Teclado: ← → mudam a cor, ↑ ↓ deixam mais forte ou mais clara
  roda.addEventListener('keydown', (e) => {
    const passo = { ArrowRight: [10, 0], ArrowLeft: [-10, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (!passo) return;
    e.preventDefault();
    const p = Cores.naRoda(Cores.atual(chave));
    Ajustes.definir(chave, Cores.daRoda((p.matiz + passo[0] + 360) % 360, Math.min(1, Math.max(0.05, p.saturacao + passo[1]))));
  });

  $('cores-originais').addEventListener('click', () => {
    Ajustes.definir('corNos', '');
    Ajustes.definir('corEles', '');
  });
  mostrar();
  Ajustes.aoMudar(mostrar);
})();
