'use strict';

// ---------- Regras ----------
const VALORES = [1, 3, 6, 9, 12];
const VALOR_TIRAR = -1; // botão −1 de cada dupla, para corrigir o placar (nunca abaixo de 0)
// Pontos para vencer: vêm dos ajustes (padrão 12) e ficam guardados na partida (partida.alvo).
const NOMES_PADRAO = ['Nós', 'Eles'];
// Legenda sob o valor do botão (o +1 não tem)
const NOMES_JOGADA = { 3: 'truco', 6: 'seis', 9: 'nove', 12: 'doze' };

// ---------- App da loja (Capacitor) ----------
// No app instalado pela loja, o Capacitor cria window.Capacitor. Lá a vibração e
// a tela ligada usam plugins nativos (a WebView do Android não garante
// navigator.vibrate nem o Wake Lock) e o service worker não é registrado, porque
// os arquivos já vêm dentro do app. No navegador, Nativo é null e nada muda.
const Nativo = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()
  ? {
      haptics: window.Capacitor.registerPlugin('Haptics'),
      tela: window.Capacitor.registerPlugin('KeepAwake'),
    }
  : null;

function vibrar() {
  if (!Ajustes.valores.vibrar) return;
  if (Nativo) Nativo.haptics.vibrate({ duration: 15 }).catch(() => {});
  else if (navigator.vibrate) navigator.vibrate(15);
}

// ---------- Armazenamento local ----------
const CHAVE_PARTIDA = 'truco:partida'; // só a partida em andamento (não é histórico)
const CHAVE_NOMES = 'truco:nomes';

function ler(chave) {
  try { return JSON.parse(localStorage.getItem(chave)); } catch { return null; }
}
function gravar(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* modo privado / cota cheia */ }
}

// ---------- Estado ----------
// A partida guarda só a lista de jogadas ({ dupla, valor, horario }); uma correção
// com o −1 entra como valor -1. O placar é sempre calculado a partir dela: desfazer =
// remover a última jogada. Partidas terminadas vão para o histórico (historico.js).
// Identificador da partida (é por ele que o histórico sabe qual partida atualizar ou tirar)
const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// anterior: a partida que acabou de ser jogada. A série continua (até alguém vencer) e
// quem dá as cartas é o próximo da vez.
function novaPartida(anterior) {
  const melhorDe = Ajustes.valores.serie;
  let serie = null;
  if (melhorDe) {
    const continua = anterior && anterior.serie && anterior.serie.melhorDe === melhorDe && situacaoDaSerie(anterior.serie).campeao === null;
    serie = continua ? anterior.serie : { id: novoId(), melhorDe };
  }
  return {
    id: novoId(), iniciadaEm: new Date().toISOString(), alvo: Ajustes.valores.alvo, jogadas: [],
    serie, cartas: anterior ? quemDaAsCartas(anterior) : 0,
  };
}

// Vitórias de cada dupla na série e, se já decidida, quem ganhou
function situacaoDaSerie(serie) {
  const vitorias = Historico.vitoriasDaSerie(serie.id);
  const campeao = vitorias.findIndex((v) => v >= Math.ceil(serie.melhorDe / 2));
  return { vitorias, campeao: campeao < 0 ? null : campeao };
}

// Lugares da mesa: 0 e 2 são de Nós, 1 e 3 de Eles (parceiros frente a frente). Cada mão
// marcada passa as cartas para o próximo; a correção com −1 não conta como mão.
function quemDaAsCartas(p) {
  return (p.cartas + p.jogadas.filter((j) => j.valor > 0).length) % 4;
}

function carregarPartida() {
  const p = ler(CHAVE_PARTIDA);
  const valida = p && Array.isArray(p.jogadas) && p.jogadas.every(
    (j) => j && (j.dupla === 0 || j.dupla === 1) && (VALORES.includes(j.valor) || j.valor === VALOR_TIRAR)
  );
  if (!valida) return novaPartida();
  // Partidas salvas antes do ajuste de pontos não têm "alvo": usam o ajuste atual
  if (!Number.isInteger(p.alvo) || p.alvo < Ajustes.ALVO_MIN || p.alvo > Ajustes.ALVO_MAX) p.alvo = Ajustes.valores.alvo;
  if (typeof p.id !== 'string' || !p.id) p.id = novoId(); // partidas salvas antes do histórico
  if (![0, 1, 2, 3].includes(p.cartas)) p.cartas = 0;
  if (!p.serie || typeof p.serie.id !== 'string' || p.serie.melhorDe !== Ajustes.valores.serie) {
    p.serie = Ajustes.valores.serie ? { id: novoId(), melhorDe: Ajustes.valores.serie } : null;
  }
  return p;
}

function carregarNomes() {
  const n = ler(CHAVE_NOMES);
  return [0, 1].map((i) =>
    Array.isArray(n) && typeof n[i] === 'string' && n[i].trim() ? n[i].trim() : NOMES_PADRAO[i]
  );
}

let partida = carregarPartida();
let nomes = carregarNomes();

function calcularPlacar() {
  const placar = [0, 0];
  for (const j of partida.jogadas) placar[j.dupla] += j.valor;
  return placar;
}

// Sem teto: o placar mostra o valor real (ex.: 10 + 3 = 13). A partida acaba quando uma
// dupla chega ao alvo (12 por padrão) ou mais. Se o alvo for baixado no meio do jogo e as
// duas duplas já passarem dele, vence quem tem mais; empatadas, o próximo ponto decide.
function calcularVencedor(placar) {
  const passou = [0, 1].filter((i) => placar[i] >= partida.alvo);
  if (passou.length === 1) return passou[0];
  if (passou.length === 2 && placar[0] !== placar[1]) return placar[0] > placar[1] ? 0 : 1;
  return null;
}

// ---------- Ações ----------
function marcar(dupla, valor) {
  const placar = calcularPlacar();
  if (calcularVencedor(placar) !== null) return; // partida encerrada
  if (placar[dupla] + valor < 0) return;         // o −1 não deixa o placar negativo
  partida.jogadas.push({ dupla, valor, horario: new Date().toISOString() });
  gravar(CHAVE_PARTIDA, partida);
  vibrar();
  const estavaNoEscuro = document.documentElement.hasAttribute('data-ferro');
  render();
  animarPonto(dupla, valor);
  if (!estavaNoEscuro && document.documentElement.hasAttribute('data-ferro')) abrirCortina();
  // Som da vitória (Ajustes → Som): só quando um ponto encerra a partida
  if (Sons && Ajustes.valores.somVitoria && calcularVencedor(calcularPlacar()) !== null) Sons.tocar(Ajustes.valores.somVitoria);
}

const pararSomDaVitoria = () => { if (Sons && Ajustes.valores.somVitoria) Sons.parar(Ajustes.valores.somVitoria); };

function desfazer() {
  if (!partida.jogadas.length) return;
  pararSomDaVitoria();
  partida.jogadas.pop();
  gravar(CHAVE_PARTIDA, partida);
  render();
}

function reiniciar() {
  pararSomDaVitoria();
  partida = novaPartida(partida);
  gravar(CHAVE_PARTIDA, partida);
  render();
}

const emAndamento = () => partida.jogadas.length > 0 && calcularVencedor(calcularPlacar()) === null;

// Troca o nome de uma dupla. Se for o nome da outra, as duas trocam de lugar.
function definirNome(dupla, nome) {
  const antigo = nomes[dupla];
  if (nome === antigo) return;
  if (nome === nomes[1 - dupla]) nomes[1 - dupla] = antigo;
  nomes[dupla] = nome;
  gravar(CHAVE_NOMES, nomes);
  if (!NOMES_PADRAO.includes(nome)) Duplas.lembrar(nome);
}

// Usado pelo sorteio (duplas.js): começa uma partida com nomes e carteador sorteados
const Partida = {
  comecarCom(novos, cartas) {
    if (emAndamento() && !confirm('Começar uma nova partida com estas duplas? O placar atual será zerado.')) return false;
    pararSomDaVitoria();
    nomes = [...novos];
    gravar(CHAVE_NOMES, nomes);
    novos.forEach((n) => Duplas.lembrar(n));
    partida = { ...novaPartida(), cartas };
    gravar(CHAVE_PARTIDA, partida);
    render();
    return true;
  },
};

// ---------- Interface ----------
const $ = (sel) => document.querySelector(sel);
const secoes = [...document.querySelectorAll('.dupla')];
const ui = {
  nova: $('#nova'),
  vitoria: $('#vitoria'),
  vitoriaNome: $('#vitoria-nome'),
  vitoriaRotulo: $('#vitoria-rotulo'),
  vitoriaFinal: $('#vitoria-final'),
  vitoriaExtra: $('#vitoria-extra'),
  vitoriaNova: $('#vitoria-nova'),
  vitoriaNovaTexto: $('#vitoria-nova-texto'),
  vitoriaCompartilhar: $('#vitoria-compartilhar'),
  vitoriaDesfazer: $('#vitoria-desfazer'),
};

secoes.forEach((secao, dupla) => {
  const caixa = secao.querySelector('.botoes');
  // −1 na mesma linha do +1, à esquerda (o +1 ocupa o resto da linha)
  const tirar = document.createElement('button');
  tirar.type = 'button';
  tirar.className = 'ponto tirar';
  tirar.dataset.valor = VALOR_TIRAR;
  tirar.textContent = '−1'; // sinal de menos tipográfico
  tirar.addEventListener('click', () => marcar(dupla, VALOR_TIRAR));
  caixa.append(tirar);
  for (const valor of VALORES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ponto';
    b.dataset.valor = valor;
    b.textContent = '+' + valor;
    if (NOMES_JOGADA[valor]) {
      const legenda = document.createElement('span');
      legenda.className = 'ponto-nome';
      legenda.textContent = NOMES_JOGADA[valor];
      b.append(legenda);
    }
    b.addEventListener('click', () => marcar(dupla, valor));
    caixa.append(b);
  }
  secao.querySelector('.nome').addEventListener('click', () => editarNome(dupla));
  // Toque na marca de quem dá as cartas: passa para o próximo (mão sem ponto, engano)
  secao.querySelector('.cartas').addEventListener('click', () => {
    partida.cartas = (partida.cartas + 1) % 4;
    gravar(CHAVE_PARTIDA, partida);
    render();
  });
});

ui.vitoriaDesfazer.addEventListener('click', desfazer);

// Ajustes que mexem na partida
Ajustes.aoMudar((chave, valor) => {
  if (chave === 'alvo') {
    partida.alvo = valor; // vale também para a partida em andamento
    gravar(CHAVE_PARTIDA, partida);
    render();
  } else if (chave === 'serie') {
    partida.serie = valor ? { id: novoId(), melhorDe: valor } : null; // esta partida já vale para a série
    gravar(CHAVE_PARTIDA, partida);
    render();
  } else if (chave === 'cartas' || chave === 'maoEscura' || chave === 'tema') {
    render();
  } else if (chave === 'telaLigada') {
    atualizarTelaLigada();
  }
});
Historico.aoMudar(() => mostrarVitorias()); // apagar ou importar partidas muda a contagem
ui.vitoriaCompartilhar.addEventListener('click', () => {
  const placar = calcularPlacar();
  Compartilhar.partida(Historico.montar(partida, nomes, placar, calcularVencedor(placar)));
});
ui.vitoriaNova.addEventListener('click', reiniciar);
ui.nova.addEventListener('click', () => {
  if (emAndamento() && !confirm('Começar uma nova partida? O placar atual será zerado.')) return;
  reiniciar();
});

function render() {
  const placar = calcularPlacar();
  const vencedor = calcularVencedor(placar);

  secoes.forEach((secao, i) => {
    const nome = secao.querySelector('.nome');
    nome.querySelector('.nome-texto').textContent = nomes[i]; // preserva o ícone de editar
    nome.setAttribute('aria-label', `${nomes[i]} (toque para editar o nome)`);
    secao.querySelector('.pontos').textContent = placar[i];
    secao.querySelectorAll('.ponto').forEach((b) => {
      const valor = Number(b.dataset.valor);
      b.disabled = vencedor !== null || placar[i] + valor < 0;
      b.setAttribute('aria-label', valor < 0
        ? `Tirar ${-valor} de ${nomes[i]}`
        : `Marcar ${valor} para ${nomes[i]}`);
    });
  });
  Historico.sincronizar(partida, nomes, placar, vencedor); // entra na vitória, sai se desfeita
  mostrarAvisos(placar, vencedor);
  mostrarCartas(vencedor);
  mostrarVitorias();

  const mostrarVitoria = vencedor !== null;
  if (mostrarVitoria) {
    ui.vitoria.querySelector('.cartao').dataset.dupla = vencedor;
    ui.vitoriaNome.textContent = nomes[vencedor];
    montarPlacarFinal(placar, vencedor);
    mostrarDetalhesDaVitoria(placar, vencedor);
  }
  if (ui.vitoria.hidden === mostrarVitoria) {
    ui.vitoria.hidden = !mostrarVitoria;
    if (mostrarVitoria) ui.vitoriaNova.focus();
  }

  atualizarTelaLigada();
}

// Mão de onze: a dupla está a 1 ponto de vencer. As duas juntas: mão de ferro.
function mostrarAvisos(placar, vencedor) {
  const falta1 = placar.map((p) => vencedor === null && p === partida.alvo - 1);
  secoes.forEach((secao, i) => {
    secao.classList.toggle('onze', falta1[i]);
    let texto = '';
    if (falta1[0] && falta1[1]) texto = 'Mão de ferro';
    else if (falta1[i]) texto = partida.alvo === 12 ? 'Mão de onze' : 'Falta 1 ponto';
    const selo = secao.querySelector('.selo');
    if (selo.textContent !== texto) selo.textContent = texto; // só anuncia quando muda
  });
  mostrarMaoNoEscuro(falta1[0] && falta1[1] && Ajustes.valores.maoEscura);
}

// Mão de ferro no escuro: as duas a 1 ponto, ninguém vê as cartas. A tela apaga e ficam só
// o −1 e o +1 (nessa mão não se pede truco); o visual todo está no CSS, em html[data-ferro].
function mostrarMaoNoEscuro(ligar) {
  document.documentElement.toggleAttribute('data-ferro', ligar);
  $('meta[name="theme-color"]').content = ligar ? '#000000'
    : getComputedStyle(document.documentElement).getPropertyValue('--fundo').trim();
  if (!ligar) fecharCortina();
}

// Abertura: tela preta com o aviso por 2,6 s. Cobre os botões (nenhum toque passa por engano)
// e some sozinha ou com um toque.
let cortina = null;
function fecharCortina() {
  if (!cortina) return;
  clearTimeout(cortina.relogio);
  cortina.remove();
  cortina = null;
}
function abrirCortina() {
  fecharCortina();
  cortina = document.createElement('div');
  cortina.className = 'cortina';
  cortina.setAttribute('aria-hidden', 'true'); // o selo "Mão de ferro" já é anunciado
  const titulo = document.createElement('b');
  titulo.textContent = 'Mão de ferro';
  const texto = document.createElement('span');
  texto.textContent = 'No escuro. Ninguém vê as cartas.';
  cortina.append(titulo, texto);
  cortina.addEventListener('click', fecharCortina);
  cortina.relogio = setTimeout(fecharCortina, 2600);
  document.body.append(cortina);
}

// Quem dá as cartas (opcional). Com nomes "Ana e Bia", mostra a pessoa.
function mostrarCartas(vencedor) {
  const lugar = quemDaAsCartas(partida);
  secoes.forEach((secao, i) => {
    const marca = secao.querySelector('.cartas');
    marca.hidden = !Ajustes.valores.cartas || vencedor !== null || lugar % 2 !== i;
    if (marca.hidden) return;
    const pessoas = nomes[i].split(' e ');
    const nome = pessoas.length === 2 ? pessoas[lugar >> 1] : `Jogador ${(lugar >> 1) + 1}`;
    marca.querySelector('span').textContent = nome;
    marca.setAttribute('aria-label', `${nome}, de ${nomes[i]}, dá as cartas. Toque para passar para o próximo`);
  });
}

// Canto do painel: bolinhas da série ou, sem série, vitórias da noite contra a mesma dupla
function mostrarVitorias() {
  const serie = partida.serie;
  const v = serie ? situacaoDaSerie(serie).vitorias : Historico.vitoriasDaNoite(nomes);
  secoes.forEach((secao, i) => {
    const canto = secao.querySelector('.vitorias');
    canto.hidden = !serie && v[0] + v[1] === 0;
    if (canto.hidden) return;
    canto.classList.toggle('em-serie', Boolean(serie));
    if (serie) {
      const precisa = Math.ceil(serie.melhorDe / 2);
      canto.querySelector('.bolinhas').replaceChildren(...Array.from({ length: precisa }, (_, n) => {
        const b = document.createElement('i');
        b.classList.toggle('cheia', n < v[i]);
        return b;
      }));
      canto.setAttribute('aria-label', `${v[i]} de ${precisa} vitórias na melhor de ${serie.melhorDe}`);
    } else {
      canto.querySelector('b').textContent = v[i];
      canto.setAttribute('aria-label', `${v[i]} ${v[i] === 1 ? 'vitória' : 'vitórias'} hoje`);
    }
  });
}

// Cartão de vitória: capote, virada, série ou placar da noite
function mostrarDetalhesDaVitoria(placar, vencedor) {
  const { tipo, rotulo, detalhe } = Historico.tipoDeVitoria(Historico.montar(partida, nomes, placar, vencedor));
  const extras = [detalhe];
  let titulo = rotulo;
  let botao = 'Nova partida';
  let especial = tipo !== 'normal';
  if (partida.serie) {
    const { vitorias, campeao } = situacaoDaSerie(partida.serie);
    extras.push(`Melhor de ${partida.serie.melhorDe}: ${vitorias[0]} x ${vitorias[1]}`);
    if (campeao !== null) {
      titulo = `Melhor de ${partida.serie.melhorDe} vencida por`;
      botao = 'Nova série';
      especial = true;
    } else botao = 'Próxima partida';
  } else {
    const noite = Historico.vitoriasDaNoite(nomes);
    if (noite[0] + noite[1] > 1) extras.push(`Hoje: ${noite[0]} x ${noite[1]}`);
  }
  ui.vitoriaRotulo.textContent = titulo;
  ui.vitoriaRotulo.classList.toggle('especial', especial);
  ui.vitoriaExtra.textContent = extras.filter(Boolean).join(' · ');
  ui.vitoriaNovaTexto.textContent = botao;
}

// "Nós 13 x 8 Eles", com o número de quem venceu em <b> (na cor da dupla).
// Montado com nós de texto, sem innerHTML: os nomes são digitados pelo usuário.
function montarPlacarFinal(placar, vencedor) {
  const numero = (i) => {
    if (i !== vencedor) return document.createTextNode(String(placar[i]));
    const b = document.createElement('b');
    b.textContent = placar[i];
    return b;
  };
  ui.vitoriaFinal.replaceChildren(
    `${nomes[0]} `, numero(0), ' x ', numero(1), ` ${nomes[1]}`
  );
}

function animarPonto(dupla, valor) {
  const secao = secoes[dupla];
  const numero = secao.querySelector('.pontos');
  numero.classList.remove('pop');
  void numero.offsetWidth; // reinicia a animação se marcar de novo rapidamente
  numero.classList.add('pop');

  const ganho = document.createElement('span');
  ganho.className = valor < 0 ? 'ganho perda' : 'ganho';
  ganho.setAttribute('aria-hidden', 'true');
  ganho.textContent = valor < 0 ? '−' + -valor : '+' + valor;
  ganho.addEventListener('animationend', () => ganho.remove());
  secao.querySelector('.pontos-wrap').append(ganho);
  setTimeout(() => ganho.remove(), 1500); // garantia se animações estiverem desligadas
}

// Edição do nome: troca o botão por um campo de texto no mesmo lugar, com os nomes já
// usados como sugestão embaixo.
function editarNome(dupla) {
  const botao = secoes[dupla].querySelector('.nome');
  const caixa = document.createElement('div');
  caixa.className = 'nome-edicao';
  const campo = document.createElement('input');
  campo.className = 'nome-input';
  campo.value = nomes[dupla];
  campo.maxLength = Duplas.TAMANHO_NOME;
  campo.enterKeyHint = 'done';
  campo.autocomplete = 'off';
  campo.setAttribute('aria-label', 'Nome da dupla');
  caixa.append(campo);

  let terminou = false;
  const terminar = (nome) => { // null = cancelar
    if (terminou) return;
    terminou = true;
    if (nome !== null) definirNome(dupla, nome.trim() || NOMES_PADRAO[dupla]);
    caixa.remove();
    botao.hidden = false;
    render();
  };

  const sugestoes = Duplas.lista.filter((n) => n !== nomes[dupla]).slice(0, 6);
  if (sugestoes.length) {
    const lista = document.createElement('div');
    lista.className = 'sugestoes';
    lista.setAttribute('role', 'group');
    lista.setAttribute('aria-label', 'Duplas salvas');
    lista.append(...sugestoes.map((nome) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = nome;
      b.addEventListener('mousedown', (e) => e.preventDefault()); // não tira o foco do campo antes do clique
      b.addEventListener('click', () => terminar(nome));
      return b;
    }));
    caixa.append(lista);
  }

  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') terminar(campo.value); });
  caixa.addEventListener('keydown', (e) => { if (e.key === 'Escape') terminar(null); });
  caixa.addEventListener('focusout', (e) => { if (!caixa.contains(e.relatedTarget)) terminar(campo.value); });

  botao.hidden = true;
  botao.after(caixa);
  campo.focus();
  campo.select();
}

// ---------- Tela sempre ligada (Screen Wake Lock) ----------
// Mantém a tela acesa enquanto a partida está em andamento (se o ajuste estiver ligado).
// O navegador solta o bloqueio quando a aba fica oculta, então pedimos de novo ao voltar.
let bloqueioTela = null;
let pedindoBloqueio = false;
let telaNativaLigada = null; // estado já pedido ao plugin nativo

const deveFicarLigada = () => Ajustes.valores.telaLigada && calcularVencedor(calcularPlacar()) === null;

async function atualizarTelaLigada() {
  if (Nativo) {
    // No app nativo a tela fica ligada pela própria janela (FLAG_KEEP_SCREEN_ON):
    // não é solta ao trocar de app, então só muda quando a partida começa/termina.
    const querLigada = deveFicarLigada();
    if (querLigada === telaNativaLigada) return;
    telaNativaLigada = querLigada;
    (querLigada ? Nativo.tela.keepAwake() : Nativo.tela.allowSleep()).catch(() => { telaNativaLigada = null; });
    return;
  }
  if (!('wakeLock' in navigator) || pedindoBloqueio) return;
  const querLigada = document.visibilityState === 'visible' && deveFicarLigada();
  pedindoBloqueio = true;
  try {
    if (querLigada && !bloqueioTela) {
      bloqueioTela = await navigator.wakeLock.request('screen');
      bloqueioTela.addEventListener('release', () => { bloqueioTela = null; });
    } else if (!querLigada && bloqueioTela) {
      await bloqueioTela.release();
      bloqueioTela = null;
    }
  } catch {
    // Sem suporte, sem permissão ou bateria fraca: segue sem tela ligada.
  } finally {
    pedindoBloqueio = false;
  }
}
document.addEventListener('visibilitychange', atualizarTelaLigada);
// Alguns navegadores só concedem após um toque do usuário.
document.addEventListener('pointerdown', atualizarTelaLigada, { passive: true });

render();

// ---------- Offline ----------
// Em http://localhost (desenvolvimento) o service worker fica desligado, senão o
// cache mostraria a versão antiga a cada mudança. Para testar offline localmente,
// abra por http://127.0.0.1:PORTA.
const desenvolvimento = location.hostname === 'localhost';
if (!Nativo && 'serviceWorker' in navigator) {
  if (desenvolvimento) {
    navigator.serviceWorker.getRegistrations()
      .then((regs) => regs.forEach((r) => r.unregister()))
      .catch(() => {});
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => { /* sem HTTPS: segue online */ });
    });
  }
}
