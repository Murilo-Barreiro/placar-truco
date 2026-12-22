'use strict';

// ---------- Duplas salvas ----------
// Os últimos nomes usados ficam guardados e aparecem como sugestão ao editar um nome.
const Duplas = (() => {
  const CHAVE = 'truco:duplas';
  const MAXIMO = 12;
  const TAMANHO_NOME = 24;
  const limpar = (v) => (Array.isArray(v) ? v : [])
    .filter((n) => typeof n === 'string').map((n) => n.trim().slice(0, TAMANHO_NOME)).filter(Boolean);

  let lista;
  try { lista = [...new Set(limpar(JSON.parse(localStorage.getItem(CHAVE))))].slice(0, MAXIMO); } catch { lista = []; }
  const ouvintes = [];

  function definir(nova) {
    lista = [...new Set(limpar(nova))].slice(0, MAXIMO);
    try { localStorage.setItem(CHAVE, JSON.stringify(lista)); } catch { /* segue só nesta sessão */ }
    ouvintes.forEach((fn) => fn(lista));
  }

  return {
    get lista() { return lista; },
    lembrar: (nome) => definir([nome, ...lista.filter((n) => n !== nome)]), // o mais recente primeiro
    esquecer: (nome) => definir(lista.filter((n) => n !== nome)),
    importar: (nomes) => definir([...lista, ...limpar(nomes)]),
    aoMudar: (fn) => ouvintes.push(fn),
    TAMANHO_NOME,
  };
})();

// ---------- Aba "Duplas" do menu: sorteio e nomes salvos ----------
(function () {
  const $ = (id) => document.getElementById(id);
  const campos = [...document.querySelectorAll('.sorteio-jogador')];
  if (!campos.length) return;
  const CHAVE = 'truco:jogadores';
  const aviso = $('sorteio-resultado');
  const usar = $('usar-sorteio');
  let sorteio = null;

  try {
    const salvos = JSON.parse(localStorage.getItem(CHAVE));
    if (Array.isArray(salvos)) campos.forEach((c, i) => { if (typeof salvos[i] === 'string') c.value = salvos[i].slice(0, c.maxLength); });
  } catch { /* começa em branco */ }

  // Número inteiro de 0 a n-1 com a mesma chance para todos
  function aleatorio(n) {
    const limite = Math.floor(256 / n) * n;
    const b = new Uint8Array(1);
    do crypto.getRandomValues(b); while (b[0] >= limite);
    return b[0] % n;
  }

  $('sorteio').addEventListener('submit', (e) => {
    e.preventDefault();
    const jogadores = campos.map((c) => c.value.trim());
    sorteio = null;
    usar.hidden = true;
    if (jogadores.some((n) => !n)) { aviso.textContent = 'Escreva o nome dos quatro jogadores.'; return; }
    if (new Set(jogadores.map((n) => n.toLowerCase())).size < 4) { aviso.textContent = 'Há nomes repetidos. Use um apelido para diferenciar.'; return; }
    try { localStorage.setItem(CHAVE, JSON.stringify(jogadores)); } catch { /* segue */ }
    const o = [...jogadores];
    for (let i = o.length - 1; i > 0; i--) { // Fisher-Yates
      const k = aleatorio(i + 1);
      [o[i], o[k]] = [o[k], o[i]];
    }
    // Lugares da mesa: 0 e 2 são de uma dupla, 1 e 3 da outra (parceiros frente a frente)
    const cartas = aleatorio(4);
    sorteio = { nomes: [`${o[0]} e ${o[2]}`, `${o[1]} e ${o[3]}`], cartas };
    aviso.textContent = `${sorteio.nomes[0]} contra ${sorteio.nomes[1]}. ${o[cartas]} começa dando as cartas.`;
    usar.hidden = false;
  });

  usar.addEventListener('click', () => {
    if (!sorteio || !Partida.comecarCom(sorteio.nomes, sorteio.cartas)) return;
    aviso.textContent = '';
    usar.hidden = true;
    Paineis.fechar();
  });

  const caixa = $('duplas-salvas');
  function mostrar() {
    $('duplas-vazio').hidden = Duplas.lista.length > 0;
    caixa.replaceChildren(...Duplas.lista.map((nome) => {
      const li = document.createElement('li');
      li.className = 'dupla-salva';
      const texto = document.createElement('span');
      texto.textContent = nome;
      const tirar = document.createElement('button');
      tirar.type = 'button';
      tirar.className = 'fechar';
      tirar.setAttribute('aria-label', `Esquecer ${nome}`);
      tirar.innerHTML = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
      tirar.addEventListener('click', () => Duplas.esquecer(nome));
      li.append(texto, tirar);
      return li;
    }));
  }
  mostrar();
  Duplas.aoMudar(mostrar);
})();
