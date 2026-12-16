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
// remover a última jogada, e a lista já serve de base para o histórico da versão 2.
function novaPartida() {
  return { iniciadaEm: new Date().toISOString(), alvo: Ajustes.valores.alvo, jogadas: [] };
}

function carregarPartida() {
  const p = ler(CHAVE_PARTIDA);
  const valida = p && Array.isArray(p.jogadas) && p.jogadas.every(
    (j) => j && (j.dupla === 0 || j.dupla === 1) && (VALORES.includes(j.valor) || j.valor === VALOR_TIRAR)
  );
  if (!valida) return novaPartida();
  // Partidas salvas antes do ajuste de pontos não têm "alvo": usam o ajuste atual
  if (!Number.isInteger(p.alvo) || p.alvo < Ajustes.ALVO_MIN || p.alvo > Ajustes.ALVO_MAX) p.alvo = Ajustes.valores.alvo;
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
  render();
  animarPonto(dupla, valor);
}

function desfazer() {
  if (!partida.jogadas.length) return;
  partida.jogadas.pop();
  gravar(CHAVE_PARTIDA, partida);
  render();
}

function reiniciar() {
  partida = novaPartida();
  gravar(CHAVE_PARTIDA, partida);
  render();
}

// ---------- Interface ----------
const $ = (sel) => document.querySelector(sel);
const secoes = [...document.querySelectorAll('.dupla')];
const ui = {
  nova: $('#nova'),
  vitoria: $('#vitoria'),
  vitoriaNome: $('#vitoria-nome'),
  vitoriaFinal: $('#vitoria-final'),
  vitoriaNova: $('#vitoria-nova'),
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
});

ui.vitoriaDesfazer.addEventListener('click', desfazer);

// Ajustes que mexem na partida
Ajustes.aoMudar((chave, valor) => {
  if (chave === 'alvo') {
    partida.alvo = valor; // vale também para a partida em andamento
    gravar(CHAVE_PARTIDA, partida);
    render();
  } else if (chave === 'telaLigada') {
    atualizarTelaLigada();
  }
});
ui.vitoriaNova.addEventListener('click', reiniciar);
ui.nova.addEventListener('click', () => {
  const emAndamento = partida.jogadas.length > 0 && calcularVencedor(calcularPlacar()) === null;
  if (emAndamento && !confirm('Começar uma nova partida? O placar atual será zerado.')) return;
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

  const mostrarVitoria = vencedor !== null;
  if (mostrarVitoria) {
    ui.vitoria.querySelector('.cartao').dataset.dupla = vencedor;
    ui.vitoriaNome.textContent = nomes[vencedor];
    montarPlacarFinal(placar, vencedor);
  }
  if (ui.vitoria.hidden === mostrarVitoria) {
    ui.vitoria.hidden = !mostrarVitoria;
    if (mostrarVitoria) ui.vitoriaNova.focus();
  }

  atualizarTelaLigada();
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

// Edição do nome: troca o botão por um campo de texto no mesmo lugar.
function editarNome(dupla) {
  const botao = secoes[dupla].querySelector('.nome');
  const campo = document.createElement('input');
  campo.className = 'nome-input';
  campo.value = nomes[dupla];
  campo.maxLength = 20;
  campo.enterKeyHint = 'done';
  campo.setAttribute('aria-label', 'Nome da dupla');

  let terminou = false;
  const terminar = (salvar) => {
    if (terminou) return;
    terminou = true;
    if (salvar) {
      nomes[dupla] = campo.value.trim() || NOMES_PADRAO[dupla];
      gravar(CHAVE_NOMES, nomes);
    }
    campo.remove();
    botao.hidden = false;
    render();
  };
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') terminar(true);
    else if (e.key === 'Escape') terminar(false);
  });
  campo.addEventListener('blur', () => terminar(true));

  botao.hidden = true;
  botao.after(campo);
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
