'use strict';

// ---------- Histórico de partidas (só no aparelho) ----------
// Uma partida entra no histórico quando uma dupla vence e sai de novo se a vitória for
// desfeita (Desfazer última jogada). Cada item guarda o necessário para, no futuro,
// sincronizar com um servidor sem mudar o formato:
//   { id, iniciadaEm, terminadaEm, alvo, nomes: [a, b], placar: [x, y], vencedor, jogadas, serie }
// Placar da noite, série e estatísticas são sempre calculados a partir desta lista: apagar
// ou desfazer uma partida acerta tudo sozinho.
const Historico = (() => {
  const CHAVE = 'truco:historico';
  const MAXIMO = 300; // as mais antigas saem quando passar disso
  const VALORES_VALIDOS = [-1, 1, 3, 6, 9, 12];

  const dataValida = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
  const par = (v, teste) => Array.isArray(v) && v.length === 2 && v.every(teste);

  // Confere um item (do armazenamento ou de um arquivo de backup) e devolve só os campos
  // conhecidos; null se estiver estragado.
  function normalizar(p) {
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id || p.id.length > 64) return null;
    if (!par(p.nomes, (n) => typeof n === 'string' && n.trim())) return null;
    if (!par(p.placar, (n) => Number.isInteger(n) && n >= 0 && n < 100)) return null;
    if (p.vencedor !== 0 && p.vencedor !== 1) return null;
    if (!dataValida(p.terminadaEm)) return null;
    if (!Array.isArray(p.jogadas) || p.jogadas.length > 500) return null;
    if (!p.jogadas.every((j) => j && (j.dupla === 0 || j.dupla === 1) && VALORES_VALIDOS.includes(j.valor))) return null;
    const serie = p.serie && typeof p.serie.id === 'string' && [3, 5].includes(p.serie.melhorDe)
      ? { id: p.serie.id.slice(0, 64), melhorDe: p.serie.melhorDe } : null;
    return {
      id: p.id,
      iniciadaEm: dataValida(p.iniciadaEm) ? p.iniciadaEm : p.terminadaEm,
      terminadaEm: p.terminadaEm,
      alvo: Number.isInteger(p.alvo) && p.alvo > 0 && p.alvo < 100 ? p.alvo : 12,
      nomes: p.nomes.map((n) => n.trim().slice(0, 40)),
      placar: [...p.placar],
      vencedor: p.vencedor,
      jogadas: p.jogadas.map((j) => ({ dupla: j.dupla, valor: j.valor, horario: dataValida(j.horario) ? j.horario : p.terminadaEm })),
      serie,
    };
  }

  function ler() {
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE));
      return Array.isArray(v) ? v.map(normalizar).filter(Boolean) : [];
    } catch { return []; }
  }

  let lista = ler(); // mais recente primeiro
  const ouvintes = [];

  // Pede ao navegador para não apagar os dados do app sozinho quando faltar espaço
  // (o histórico é a primeira coisa que vale a pena preservar). Sem suporte, segue normal.
  let pediuPersistencia = false;
  function pedirPersistencia() {
    if (pediuPersistencia || !navigator.storage || !navigator.storage.persist) return;
    pediuPersistencia = true;
    navigator.storage.persisted().then((ja) => ja || navigator.storage.persist()).catch(() => {});
  }

  function gravar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(lista)); } catch { /* cota cheia: segue na memória */ }
    if (lista.length) pedirPersistencia();
    ouvintes.forEach((fn) => fn(lista));
  }

  // A partida atual no formato do histórico (serve também para compartilhar)
  function montar(partida, nomes, placar, vencedor) {
    const agora = new Date().toISOString();
    const ultima = partida.jogadas[partida.jogadas.length - 1];
    const primeira = partida.jogadas[0]; // começo = primeira jogada (o app pode ficar aberto parado antes)
    return normalizar({
      id: partida.id,
      iniciadaEm: primeira && primeira.horario,
      terminadaEm: [ultima && ultima.horario, partida.iniciadaEm, agora].find(dataValida),
      alvo: partida.alvo,
      nomes,
      placar,
      vencedor,
      jogadas: partida.jogadas,
      serie: partida.serie,
    });
  }

  // Chamado a cada mudança da partida atual: guarda se terminou, tira se foi reaberta.
  function sincronizar(partida, nomes, placar, vencedor) {
    const pos = lista.findIndex((p) => p.id === partida.id);
    if (vencedor === null) {
      if (pos >= 0) { lista.splice(pos, 1); gravar(); }
      return;
    }
    const item = montar(partida, nomes, placar, vencedor);
    if (!item) return;
    if (pos >= 0) {
      if (JSON.stringify(lista[pos]) === JSON.stringify(item)) return; // nada mudou
      lista[pos] = item;
    } else {
      lista.unshift(item);
      if (lista.length > MAXIMO) lista.length = MAXIMO;
    }
    gravar();
  }

  function remover(id) {
    lista = lista.filter((p) => p.id !== id);
    gravar();
  }

  function limpar() {
    lista = [];
    gravar();
  }

  // Junta partidas de um backup às que já existem (pelo id), sem repetir nem apagar nada.
  function importar(partidas) {
    const novas = [];
    let invalidas = 0;
    const ids = new Set(lista.map((p) => p.id));
    (Array.isArray(partidas) ? partidas : []).forEach((p) => {
      const n = normalizar(p);
      if (!n) { invalidas++; return; }
      if (ids.has(n.id)) return;
      ids.add(n.id);
      novas.push(n);
    });
    if (novas.length) {
      lista = [...lista, ...novas]
        .sort((a, b) => Date.parse(b.terminadaEm) - Date.parse(a.terminadaEm))
        .slice(0, MAXIMO);
      gravar();
    }
    return { novas: novas.length, invalidas };
  }

  // ---------- Contas a partir da lista ----------

  // A "noite" vira às 6h da manhã: partida da 1h ainda conta com as de antes da meia-noite.
  const noite = (data) => {
    const d = new Date(data);
    d.setHours(d.getHours() - 6);
    return d.toDateString();
  };

  // Vitórias de hoje entre estas duas duplas (pelos nomes, mesmo que tenham trocado de lado)
  function vitoriasDaNoite(nomes) {
    const hoje = noite(Date.now());
    const v = [0, 0];
    lista.forEach((p) => {
      if (noite(p.terminadaEm) !== hoje) return;
      if (p.nomes[0] === nomes[0] && p.nomes[1] === nomes[1]) v[p.vencedor]++;
      else if (p.nomes[0] === nomes[1] && p.nomes[1] === nomes[0]) v[1 - p.vencedor]++;
    });
    return v;
  }

  function vitoriasDaSerie(id) {
    const v = [0, 0];
    lista.forEach((p) => { if (p.serie && p.serie.id === id) v[p.vencedor]++; });
    return v;
  }

  // Capote (o outro lado zerado) ou virada (esteve perdendo por metade do alvo ou mais)
  function tipoDeVitoria(p) {
    const outro = 1 - p.vencedor;
    if (p.placar[outro] === 0) return { tipo: 'capote', rotulo: 'Capote de', detalhe: 'Sem levar nenhum ponto' };
    const parcial = [0, 0];
    let atras = 0;
    p.jogadas.forEach((j) => {
      parcial[j.dupla] += j.valor;
      atras = Math.max(atras, parcial[outro] - parcial[p.vencedor]);
    });
    if (atras >= p.alvo / 2) return { tipo: 'virada', rotulo: 'Virada de', detalhe: `Chegou a estar ${atras} pontos atrás` };
    return { tipo: 'normal', rotulo: 'Vitória de', detalhe: '' };
  }

  const minutos = (p) => Math.round((Date.parse(p.terminadaEm) - Date.parse(p.iniciadaEm)) / 60000);

  function estatisticas() {
    const duplas = new Map();
    const dados = (nome) => {
      if (!duplas.has(nome)) duplas.set(nome, { nome, jogos: 0, vitorias: 0, sequencia: 0, marcadas: { 3: 0, 6: 0, 9: 0, 12: 0 } });
      return duplas.get(nome);
    };
    let goleada = null;
    let melhorSequencia = { nome: '', vezes: 0 };
    [...lista].reverse().forEach((p) => { // da mais antiga para a mais nova
      p.nomes.forEach((nome, i) => {
        const d = dados(nome);
        d.jogos++;
        if (i === p.vencedor) {
          d.vitorias++;
          d.sequencia++;
          if (d.sequencia > melhorSequencia.vezes) melhorSequencia = { nome, vezes: d.sequencia };
        } else d.sequencia = 0;
      });
      p.jogadas.forEach((j) => { if (j.valor >= 3) dados(p.nomes[j.dupla]).marcadas[j.valor]++; });
      const diferenca = p.placar[p.vencedor] - p.placar[1 - p.vencedor];
      if (!goleada || diferenca >= goleada.diferenca) goleada = { partida: p, diferenca };
    });
    const total = lista.reduce((s, p) => s + Math.max(0, minutos(p)), 0);
    return {
      partidas: lista.length,
      duracaoMedia: lista.length ? Math.round(total / lista.length) : 0,
      goleada: goleada && goleada.partida,
      melhorSequencia,
      duplas: [...duplas.values()].sort((a, b) => b.vitorias - a.vitorias || a.jogos - b.jogos),
    };
  }

  // ---------- Textos ----------
  const formatoData = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  const textoMinutos = (min) => {
    if (!Number.isFinite(min) || min < 1) return 'menos de 1 min';
    if (min < 60) return `${min} min`;
    return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
  };

  return {
    get lista() { return lista; },
    sincronizar, montar, remover, limpar, importar,
    vitoriasDaNoite, vitoriasDaSerie, tipoDeVitoria, estatisticas,
    data: (p) => formatoData.format(new Date(p.terminadaEm)),
    duracao: (p) => textoMinutos(minutos(p)),
    textoMinutos,
    aoMudar: (fn) => ouvintes.push(fn),
  };
})();

// ---------- Aba "Histórico" do menu ----------
(function () {
  const $ = (id) => document.getElementById(id);
  const caixa = $('lista-historico');
  const resumo = $('resumo-historico');
  const apagarTudo = $('apagar-historico');
  const estatisticas = $('estatisticas');
  if (!caixa) return;

  // Elementos criados com textContent (os nomes são digitados pelo usuário)
  function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  function placarFinal(p) {
    const linha = el('span', 'hist-placar');
    const numero = (i) => {
      const n = el(i === p.vencedor ? 'b' : 'span', '', String(p.placar[i]));
      if (i === p.vencedor) n.dataset.dupla = i;
      return n;
    };
    linha.append(`${p.nomes[0]} `, numero(0), ' x ', numero(1), ` ${p.nomes[1]}`);
    return linha;
  }

  function item(p) {
    const li = el('li', 'hist-item');
    const resumoBtn = el('button', 'hist-resumo');
    resumoBtn.type = 'button';
    resumoBtn.setAttribute('aria-expanded', 'false');
    const topo = el('span', 'hist-linha');
    topo.append(placarFinal(p));
    const { tipo } = Historico.tipoDeVitoria(p);
    const meta = el('span', 'hist-meta', [
      Historico.data(p),
      Historico.duracao(p),
      p.alvo !== 12 ? `até ${p.alvo}` : '',
      tipo === 'capote' ? 'capote' : tipo === 'virada' ? 'virada' : '',
      p.serie ? `melhor de ${p.serie.melhorDe}` : '',
    ].filter(Boolean).join(' · '));
    resumoBtn.append(topo, meta);

    const detalhes = el('div', 'hist-detalhes');
    detalhes.hidden = true;
    const titulo = el('p', 'hist-detalhes-titulo', `Jogadas (${p.jogadas.length})`);
    const jogadas = el('ol', 'hist-jogadas');
    const parcial = [0, 0];
    p.jogadas.forEach((j) => {
      parcial[j.dupla] += j.valor;
      const chip = el('li', 'hist-jogada', j.valor < 0 ? `\u2212${-j.valor}` : `+${j.valor}`);
      chip.dataset.dupla = j.dupla;
      chip.title = `${p.nomes[j.dupla]} ${chip.textContent} (${parcial[0]} x ${parcial[1]})`;
      jogadas.append(chip);
    });
    const enviar = el('button', 'btn hist-acao', 'Compartilhar');
    enviar.type = 'button';
    enviar.dataset.soWeb = '';
    enviar.addEventListener('click', () => Compartilhar.partida(p));
    const apagar = el('button', 'btn hist-acao hist-apagar', 'Apagar esta partida');
    apagar.type = 'button';
    apagar.addEventListener('click', () => {
      if (confirm('Apagar esta partida do histórico?')) Historico.remover(p.id);
    });
    detalhes.append(titulo, jogadas, enviar, apagar);

    resumoBtn.addEventListener('click', () => {
      const abrir = detalhes.hidden;
      detalhes.hidden = !abrir;
      resumoBtn.setAttribute('aria-expanded', String(abrir));
    });
    li.append(resumoBtn, detalhes);
    return li;
  }

  function mostrarEstatisticas() {
    const e = Historico.estatisticas();
    const geral = el('dl', 'est-geral');
    const linha = (nome, valor) => geral.append(el('dt', '', nome), el('dd', '', valor));
    linha('Duração média', Historico.textoMinutos(e.duracaoMedia));
    linha('Maior goleada', `${e.goleada.nomes[e.goleada.vencedor]}, ${e.goleada.placar[e.goleada.vencedor]} x ${e.goleada.placar[1 - e.goleada.vencedor]}`);
    linha('Maior sequência', `${e.melhorSequencia.nome}, ${e.melhorSequencia.vezes} ${e.melhorSequencia.vezes === 1 ? 'vitória' : 'vitórias seguidas'}`);
    const duplas = e.duplas.slice(0, 8).map((d) => {
      const bloco = el('div', 'est-dupla');
      bloco.append(
        el('b', '', d.nome),
        el('span', '', `${d.vitorias} de ${d.jogos} (${Math.round((100 * d.vitorias) / d.jogos)}%)`),
        el('small', '', `Trucos ${d.marcadas[3]} · Seis ${d.marcadas[6]} · Noves ${d.marcadas[9]} · Dozes ${d.marcadas[12]}`)
      );
      return bloco;
    });
    $('estatisticas-corpo').replaceChildren(geral, ...duplas);
  }

  function mostrar() {
    const lista = Historico.lista;
    const vazio = !lista.length;
    apagarTudo.hidden = vazio;
    estatisticas.hidden = vazio;
    $('exportar-backup').disabled = vazio;
    if (vazio) {
      resumo.textContent = 'Nenhuma partida terminada ainda. Elas aparecem aqui quando uma dupla vence.';
      caixa.replaceChildren();
      return;
    }
    // Vitórias por nome de dupla (os nomes podem mudar de uma partida para outra)
    const vitorias = new Map();
    lista.forEach((p) => {
      const nome = p.nomes[p.vencedor];
      vitorias.set(nome, (vitorias.get(nome) || 0) + 1);
    });
    const ranking = [...vitorias].sort((a, b) => b[1] - a[1]).slice(0, 4)
      .map(([nome, n]) => `${nome} ${n}`).join(' · ');
    resumo.textContent = `${lista.length} ${lista.length === 1 ? 'partida' : 'partidas'}. Vitórias: ${ranking}`;
    mostrarEstatisticas();
    caixa.replaceChildren(...lista.map(item));
  }

  apagarTudo.addEventListener('click', () => {
    if (confirm('Apagar todo o histórico de partidas? Isso não pode ser desfeito.')) Historico.limpar();
  });

  // ---------- Backup (arquivo .json) ----------
  const aviso = $('aviso-backup');
  const arquivo = $('arquivo-backup');
  const TAMANHO_MAXIMO = 5 * 1024 * 1024;

  $('exportar-backup').addEventListener('click', () => {
    const dados = {
      app: 'placar-truco', versao: 1, exportadoEm: new Date().toISOString(),
      historico: Historico.lista, duplas: Duplas.lista,
    };
    Compartilhar.baixar(new Blob([JSON.stringify(dados)], { type: 'application/json' }),
      `placar-truco-backup-${new Date().toISOString().slice(0, 10)}.json`);
    aviso.textContent = `Backup salvo com ${Historico.lista.length} ${Historico.lista.length === 1 ? 'partida' : 'partidas'}.`;
  });

  $('importar-backup').addEventListener('click', () => arquivo.click());
  arquivo.addEventListener('change', async () => {
    const f = arquivo.files[0];
    arquivo.value = ''; // permite escolher o mesmo arquivo de novo
    if (!f) return;
    try {
      if (f.size > TAMANHO_MAXIMO) throw new Error('grande');
      const dados = JSON.parse(await f.text());
      if (!dados || dados.app !== 'placar-truco' || !Array.isArray(dados.historico)) throw new Error('formato');
      const { novas, invalidas } = Historico.importar(dados.historico);
      Duplas.importar(dados.duplas);
      aviso.textContent = (novas ? `${novas} ${novas === 1 ? 'partida nova' : 'partidas novas'} no histórico.` : 'Nenhuma partida nova: todas já estavam aqui.')
        + (invalidas ? ` ${invalidas} com erro ${invalidas === 1 ? 'foi ignorada' : 'foram ignoradas'}.` : '');
    } catch {
      aviso.textContent = 'Este arquivo não é um backup do Placar de Truco.';
    }
  });

  mostrar();
  Historico.aoMudar(mostrar);
})();
