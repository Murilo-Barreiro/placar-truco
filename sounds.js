'use strict';

// Ícones de traço 24px no estilo do design system (design/icones/), inline para
// herdar a cor do botão. Markup fixo do próprio app: por isso pode entrar via innerHTML.
const ICONES = {
  espada: '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3v4L10.5 17.5l-4-4L17 3z"/><path d="m4.5 12.5 7 7"/><path d="m7 17-4 4"/></svg>',
  sirene: '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 17v-5a6 6 0 0 1 12 0v5"/><path d="M4 17h16v4H4z"/><path d="M12 2v1.5M4.4 5.4l1.1 1.1M19.6 5.4l-1.1 1.1"/></svg>',
  // telefone antigo de mesa: fone em cima, corpo com o disco
  telefone: '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5C3 7 6 5 12 5s9 2 9 4.5v1a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1V9.6a15 15 0 0 0-8 0v.9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M8 11.5 5.5 20h13L16 11.5"/><circle cx="12" cy="15.5" r="2"/></svg>',
  // trombone: vara dupla e campana
  trombone: '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 9H4a1.5 1.5 0 0 0 0 3h11"/><path d="M15 12H8"/><path d="M15 9.5 21 5v11.5l-6-4z"/><path d="M8 12v4h5"/></svg>',
  // caixa (tambor) com as duas baquetas
  tambor: '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="12" rx="8" ry="3"/><path d="M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5"/><path d="m7 3 4 6.5M17 3l-4 6.5"/></svg>',
  // "X" de resposta errada
  buzina: '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/></svg>',
  // alerta: "dun dun duuun"
  // sons gravados pela pessoa
  microfone: '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
  tensao: '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.1"/></svg>',
};

// Lista de efeitos sonoros. Para adicionar um: inclua um item aqui (com um ícone em
// ICONES), coloque o arquivo em assets/sounds/ e acrescente o caminho em ARQUIVOS no sw.js.
const SONS = [
  { id: 'espada', nome: 'Espada', icone: 'espada', arquivo: 'assets/sounds/espada.mp3' },
  { id: 'sirene', nome: 'Sirene de polícia', icone: 'sirene', arquivo: 'assets/sounds/sirene.mp3' },
  { id: 'telefone', nome: 'Telefone tocando', icone: 'telefone', arquivo: 'assets/sounds/telefone.mp3' },
  { id: 'trombone', nome: 'Trombone triste', icone: 'trombone', arquivo: 'assets/sounds/trombone.mp3' },
  { id: 'tambor', nome: 'Rufar de tambor', icone: 'tambor', arquivo: 'assets/sounds/tambor.mp3' },
  { id: 'buzina', nome: 'Buzina de erro', icone: 'buzina', arquivo: 'assets/sounds/buzina.mp3' },
  { id: 'tensao', nome: 'Tensão', icone: 'tensao', arquivo: 'assets/sounds/tensao.mp3' },
];

// Sons fixados na barra da tela principal (os outros ficam no menu de sons).
const MAX_FIXOS = 2;
const FIXOS_PADRAO = ['espada', 'sirene'];
const CHAVE_FIXOS = 'truco:sons-fixos';

// Toca os sons com a Web Audio API: os arquivos são decodificados uma vez na
// abertura e ficam na memória, então o som sai sem atraso (o <audio> no iOS
// tem latência e não toca dois sons ao mesmo tempo).
// Outras partes do app usam Sons.tocar/parar (som da vitória) e Sons.adicionar/tirar
// (sons gravados, em meus-sons.js). Sem suporte a áudio, Sons é null.
const Sons = (function () {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const barra = document.getElementById('sons');
  const ui = {
    abrir: document.getElementById('abrir-sons'),
    fechar: document.getElementById('fechar-sons'),
    painel: document.getElementById('painel-sons'),
    fundo: document.getElementById('painel-sons-fundo'),
    lista: document.getElementById('lista-sons'),
  };
  if (!barra) return null;
  if (!AudioCtx) { if (ui.abrir) ui.abrir.hidden = true; return null; }

  // iOS 17+: toca mesmo com a chave de silencioso ligada (como um app de música).
  if (navigator.audioSession) navigator.audioSession.type = 'playback';

  const ctx = new AudioCtx();

  // Volume geral dos efeitos (Ajustes → Som). Curva quadrática: o meio do controle
  // soa como "metade do volume" para o ouvido, e não quase igual ao máximo.
  const saida = ctx.createGain();
  saida.connect(ctx.destination);
  const aplicarVolume = () => { saida.gain.value = Ajustes.valores.volume ** 2; };
  aplicarVolume();
  Ajustes.aoMudar((chave) => { if (chave === 'volume') aplicarVolume(); });

  const buffers = new Map();  // id -> AudioBuffer
  const tocando = new Map();  // id -> AudioBufferSourceNode
  const porId = new Map(SONS.map((s) => [s.id, s])); // os do app e os gravados
  const PROPRIO = 'meu-'; // começo do id dos sons gravados

  // ---------- Sons fixados (salvos no aparelho) ----------
  function lerFixos() {
    try {
      const salvos = JSON.parse(localStorage.getItem(CHAVE_FIXOS));
      if (Array.isArray(salvos)) {
        // os gravados carregam depois (banco do navegador): o id é mantido até lá
        return [...new Set(salvos.filter((id) => porId.has(id) || String(id).startsWith(PROPRIO)))].slice(0, MAX_FIXOS);
      }
    } catch { /* sem armazenamento: usa o padrão */ }
    return FIXOS_PADRAO.slice();
  }
  let fixos = lerFixos();

  function alternarFixo(id) {
    if (fixos.includes(id)) {
      fixos = fixos.filter((f) => f !== id);
    } else {
      fixos = [...fixos, id].slice(-MAX_FIXOS); // passou do limite: sai o fixado há mais tempo
    }
    salvarFixos();
  }

  function salvarFixos() {
    try { localStorage.setItem(CHAVE_FIXOS, JSON.stringify(fixos)); } catch { /* segue só nesta sessão */ }
    montarBarra();
    atualizarAlfinetes();
  }

  // ---------- Áudio ----------
  // decodeAudioData com callbacks funciona também em Safaris antigos.
  const decodificar = (dados) => new Promise((ok, erro) => {
    const promessa = ctx.decodeAudioData(dados, ok, erro);
    if (promessa) promessa.catch(() => {}); // o erro já chega pelo callback
  });

  // O iOS/Safari só libera o áudio dentro de um gesto do usuário. No primeiro
  // toque em qualquer lugar, retomamos o contexto e tocamos 1 amostra muda.
  function desbloquear() {
    ctx.resume();
    const mudo = ctx.createBufferSource();
    mudo.buffer = ctx.createBuffer(1, 1, 22050);
    mudo.connect(ctx.destination);
    mudo.start(0);
    if (ctx.state === 'running') {
      ['pointerdown', 'touchend', 'keydown'].forEach((ev) => document.removeEventListener(ev, desbloquear, true));
    }
  }
  ['pointerdown', 'touchend', 'keydown'].forEach((ev) => document.addEventListener(ev, desbloquear, true));

  // Um mesmo som pode ter botão na barra e no menu: o estado vale para todos.
  const botoesDoSom = (id) => document.querySelectorAll(`[data-som="${id}"]`);

  function marcarTocando(id, sim) {
    botoesDoSom(id).forEach((b) => {
      b.classList.toggle('tocando', sim);
      b.setAttribute('aria-pressed', String(sim));
    });
  }

  function parar(id) {
    const atual = tocando.get(id);
    if (!atual) return;
    tocando.delete(id);
    atual.stop();
    marcarTocando(id, false);
  }

  // Toque: se o som não está tocando, toca; se está, para.
  function alternar(id) {
    if (tocando.has(id)) parar(id); else tocar(id);
  }

  function tocar(id) {
    parar(id); // recomeça se já estiver tocando
    const buffer = buffers.get(id);
    if (!buffer) return;
    ctx.resume(); // no iOS o contexto pode ficar "interrupted" após uma ligação ou troca de app
    const fonte = ctx.createBufferSource();
    fonte.buffer = buffer;
    fonte.connect(saida);
    fonte.onended = () => {
      // Só mexe nos botões se esta ainda for a reprodução atual (não uma já parada)
      if (tocando.get(id) !== fonte) return;
      tocando.delete(id);
      marcarTocando(id, false);
    };
    fonte.start();
    tocando.set(id, fonte);
    marcarTocando(id, true);
  }

  // ---------- Botões ----------
  function criarBotaoSom(som, classe) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = classe;
    botao.dataset.som = som.id;
    botao.disabled = !buffers.has(som.id); // habilita quando o arquivo terminar de carregar
    const tocandoAgora = tocando.has(som.id);
    botao.classList.toggle('tocando', tocandoAgora);
    botao.setAttribute('aria-pressed', String(tocandoAgora));
    botao.innerHTML = (ICONES[som.icone] || '') + '<span class="rotulo-som"></span>';
    botao.querySelector('.rotulo-som').textContent = som.nome; // texto sempre via textContent
    botao.addEventListener('click', () => alternar(som.id));
    return botao;
  }

  function montarBarra() {
    barra.replaceChildren(...fixos.filter((id) => porId.has(id)).map((id) => criarBotaoSom(porId.get(id), 'som')));
  }

  const LIXEIRA = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/></svg>';
  const ALFINETE = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l-1 6 3 3v2H7v-2l3-3z"/><path d="M12 14v7"/></svg>';

  function montarLista() {
    if (!ui.lista) return;
    ui.lista.replaceChildren(...[...porId.values()].map((som) => {
      const linha = document.createElement('div');
      linha.className = 'som-linha';
      const fixar = document.createElement('button');
      fixar.type = 'button';
      fixar.className = 'fixar';
      fixar.dataset.fixar = som.id;
      fixar.innerHTML = ALFINETE;
      fixar.addEventListener('click', () => alternarFixo(som.id));
      linha.append(criarBotaoSom(som, 'som-item'), fixar);
      if (som.aoApagar) {
        const apagar = document.createElement('button');
        apagar.type = 'button';
        apagar.className = 'fixar apagar-som';
        apagar.setAttribute('aria-label', `Apagar: ${som.nome}`);
        apagar.innerHTML = LIXEIRA;
        apagar.addEventListener('click', som.aoApagar);
        linha.append(apagar);
      }
      return linha;
    }));
    atualizarAlfinetes();
  }

  function atualizarAlfinetes() {
    if (!ui.lista) return;
    ui.lista.querySelectorAll('[data-fixar]').forEach((b) => {
      const som = porId.get(b.dataset.fixar);
      const fixo = fixos.includes(som.id);
      b.setAttribute('aria-pressed', String(fixo));
      b.setAttribute('aria-label', `${fixo ? 'Tirar da barra' : 'Fixar na barra'}: ${som.nome}`);
      b.title = fixo ? 'Na barra (toque para tirar)' : 'Fixar na barra';
    });
  }

  const aoFecharMenu = [];

  // ---------- Menu de sons (painel que sobe de baixo; abrir/fechar em paineis.js) ----------
  if (ui.lista) {
    Paineis.registrar({
      botao: ui.abrir,
      painel: ui.painel,
      fundo: ui.fundo,
      fechar: ui.fechar,
      primeiroFoco: () => ui.lista.querySelector('button:not(:disabled)'),
      aoFechar: () => aoFecharMenu.forEach((fn) => fn()),
    });
  }

  montarBarra();
  montarLista();

  // Pré-carrega todos os sons já na abertura (offline, vêm do cache do service worker).
  for (const som of SONS) {
    fetch(som.arquivo)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(decodificar)
      .then((buffer) => {
        buffers.set(som.id, buffer);
        botoesDoSom(som.id).forEach((b) => { b.disabled = false; });
      })
      .catch(() => {
        botoesDoSom(som.id).forEach((b) => { b.title = 'Não foi possível carregar este som'; });
      });
  }

  // ---------- Som da vitória (Ajustes → Som) ----------
  const escolha = document.getElementById('som-vitoria');
  function montarEscolha() {
    if (!escolha) return;
    escolha.replaceChildren(new Option('Nenhum', ''), ...[...porId.values()].map((s) => new Option(s.nome, s.id)));
    escolha.value = porId.has(Ajustes.valores.somVitoria) ? Ajustes.valores.somVitoria : '';
  }
  if (escolha) {
    escolha.addEventListener('change', () => {
      Ajustes.definir('somVitoria', escolha.value);
      if (escolha.value) tocar(escolha.value); // já dá para ouvir o que escolheu
    });
    Ajustes.aoMudar((chave) => { if (chave === 'somVitoria') montarEscolha(); });
  }
  montarEscolha();

  return {
    tocar,
    parar,
    decodificar,
    contexto: ctx,
    PROPRIO,
    // som: { id, nome, icone, aoApagar }
    adicionar(som, buffer) {
      porId.set(som.id, som);
      buffers.set(som.id, buffer);
      montarBarra();
      montarLista();
      montarEscolha();
    },
    tirar(id) {
      parar(id);
      porId.delete(id);
      buffers.delete(id);
      if (Ajustes.valores.somVitoria === id) Ajustes.definir('somVitoria', '');
      fixos = fixos.filter((f) => f !== id);
      montarLista(); // antes de salvarFixos, que atualiza os alfinetes da lista
      salvarFixos();
      montarEscolha();
    },
    // Chamado depois que os sons gravados carregaram: esquece fixados que não existem mais
    conferirFixos() {
      const existentes = fixos.filter((id) => porId.has(id));
      if (existentes.length !== fixos.length) { fixos = existentes; salvarFixos(); }
    },
    aoFecharMenu: (fn) => aoFecharMenu.push(fn),
  };
})();
