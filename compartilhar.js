'use strict';

// ---------- Compartilhar o resultado (imagem) e salvar arquivos ----------
// A imagem é desenhada aqui mesmo, num <canvas>, com as cores do tema atual: nada é
// enviado para servidor. No celular abre o "Compartilhar" do sistema (WhatsApp etc.);
// onde isso não existe, a imagem é baixada.
const Compartilhar = (() => {
  // No app da loja estas funções precisariam de plugins nativos: os botões ficam escondidos.
  const cap = window.Capacitor;
  if (cap && cap.isNativePlatform && cap.isNativePlatform()) document.documentElement.classList.add('nativo');

  const LADO = 1080;

  function baixar(blob, nome) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  async function imagem(p) {
    await Promise.all([
      document.fonts.load('800 100px "Barlow Condensed"'),
      document.fonts.load('700 40px "Atkinson Hyperlegible"'),
    ]).catch(() => {}); // sem as fontes, usa as do sistema
    const estilo = getComputedStyle(document.documentElement);
    const cor = (nome) => estilo.getPropertyValue(`--${nome}`).trim();
    const canvas = document.createElement('canvas');
    canvas.width = LADO;
    canvas.height = LADO;
    const c = canvas.getContext('2d');
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';

    // Escreve centralizado em x, diminuindo a letra até caber na largura
    const escrever = (texto, x, y, largura, tamanho, tinta, familia) => {
      const fonte = (t) => (familia === 'numeros' ? `800 ${t}px "Barlow Condensed", sans-serif` : `700 ${t}px "Atkinson Hyperlegible", sans-serif`);
      let t = tamanho;
      c.font = fonte(t);
      while (c.measureText(texto).width > largura && t > 20) { t -= 2; c.font = fonte(t); }
      c.fillStyle = tinta;
      c.fillText(texto, x, y);
    };

    const { rotulo, detalhe } = Historico.tipoDeVitoria(p);
    const corDupla = [cor('nos-texto'), cor('eles-texto')];
    const meio = LADO / 2;
    c.fillStyle = cor('fundo');
    c.fillRect(0, 0, LADO, LADO);
    c.fillStyle = cor('painel');
    c.strokeStyle = corDupla[p.vencedor];
    c.lineWidth = 8;
    c.beginPath();
    if (c.roundRect) c.roundRect(50, 50, LADO - 100, LADO - 100, 56); else c.rect(50, 50, LADO - 100, LADO - 100);
    c.fill();
    c.stroke();

    escrever(rotulo, meio, 190, 860, 46, cor('texto-suave'));
    escrever(p.nomes[p.vencedor], meio, 325, 860, 140, corDupla[p.vencedor], 'numeros');
    [0, 1].forEach((i) => {
      const x = i === 0 ? 310 : 770;
      escrever(String(p.placar[i]), x, 690, 340, 360, i === p.vencedor ? corDupla[i] : cor('texto'), 'numeros');
      escrever(p.nomes[i], x, 775, 380, 44, corDupla[i]);
    });
    escrever('x', meio, 630, 80, 90, cor('texto-suave'), 'numeros');
    if (detalhe) escrever(detalhe, meio, 870, 860, 38, cor('texto'));
    escrever(`${Historico.data(p)} · ${Historico.duracao(p)}`, meio, 925, 860, 32, cor('texto-suave'));
    escrever('Placar de Truco', meio, 985, 860, 32, cor('texto-suave'));

    return new Promise((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error('imagem'))), 'image/png'));
  }

  async function partida(p) {
    const blob = await imagem(p);
    const nome = `placar-truco-${p.terminadaEm.slice(0, 10)}.png`;
    const arquivo = new File([blob], nome, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      try {
        await navigator.share({ files: [arquivo], title: 'Placar de Truco' });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return; // a pessoa fechou o "Compartilhar"
      }
    }
    baixar(blob, nome);
  }

  return { partida, baixar, imagem };
})();
