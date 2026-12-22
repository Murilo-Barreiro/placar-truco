'use strict';

// ---------- Sons gravados pela pessoa ----------
// Grava pelo microfone (ou usa um arquivo de áudio do aparelho) e guarda no banco do
// navegador (IndexedDB). O áudio nunca sai do aparelho. O microfone só é pedido ao tocar
// em "Gravar um som" e é solto assim que a gravação para.
(function () {
  const $ = (id) => document.getElementById(id);
  const ui = {
    gravar: $('gravar-som'), rotulo: $('gravar-rotulo'), escolher: $('escolher-som'), arquivo: $('arquivo-som'),
    aviso: $('aviso-som'), form: $('novo-som'), nome: $('novo-som-nome'), ouvir: $('ouvir-som'), descartar: $('descartar-som'),
  };
  if (!ui.gravar || !Sons) return;

  const SEGUNDOS = 15;               // cada som, no máximo
  const MAXIMO = 12;                 // quantos sons gravados
  const TAMANHO_ARQUIVO = 10 * 1024 * 1024;

  // ---------- Banco ----------
  const pedido = (r) => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
  let banco = null;
  function abrirBanco() {
    if (!banco) {
      const r = indexedDB.open('truco', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('sons', { keyPath: 'id' });
      banco = pedido(r);
      banco.catch(() => { banco = null; });
    }
    return banco;
  }
  const loja = async (modo) => (await abrirBanco()).transaction('sons', modo).objectStore('sons');

  // ---------- Áudio ----------
  // Mono, sem o silêncio das pontas, com no máximo 15 s e volume parecido com o dos outros sons.
  function preparar(original) {
    const taxa = original.sampleRate;
    const soma = new Float32Array(original.length);
    for (let c = 0; c < original.numberOfChannels; c++) {
      const d = original.getChannelData(c);
      for (let i = 0; i < d.length; i++) soma[i] += d[i] / original.numberOfChannels;
    }
    let pico = 0;
    for (let i = 0; i < soma.length; i++) pico = Math.max(pico, Math.abs(soma[i]));
    if (pico < 0.005) return null; // só silêncio
    const limiar = pico * 0.05;
    let ini = 0;
    let fim = soma.length - 1;
    while (ini < fim && Math.abs(soma[ini]) < limiar) ini++;
    while (fim > ini && Math.abs(soma[fim]) < limiar) fim--;
    const folga = Math.round(taxa * 0.05);
    ini = Math.max(0, ini - folga);
    fim = Math.min(soma.length, fim + folga, ini + SEGUNDOS * taxa);
    const pronto = Sons.contexto.createBuffer(1, Math.max(1, fim - ini), taxa);
    const saida = pronto.getChannelData(0);
    const ganho = Math.min(0.89 / pico, 8);
    const curva = Math.min(folga, saida.length / 2); // entrada e saída suaves (sem estalo)
    for (let i = 0; i < saida.length; i++) {
      saida[i] = soma[ini + i] * ganho * Math.min(1, i / curva, (saida.length - i) / curva);
    }
    return pronto;
  }
  // decodeAudioData consome o ArrayBuffer: trabalha numa cópia
  const ler = async (dados) => preparar(await Sons.decodificar(dados.slice(0)));

  let quantidade = 0;
  function mostrar(registro, buffer) {
    quantidade++;
    Sons.adicionar({ id: registro.id, nome: registro.nome, icone: 'microfone', aoApagar: () => apagar(registro) }, buffer);
  }

  async function apagar(registro) {
    if (!confirm(`Apagar o som "${registro.nome}"?`)) return;
    try {
      await pedido((await loja('readwrite')).delete(registro.id));
      quantidade--;
      Sons.tirar(registro.id);
    } catch { ui.aviso.textContent = 'Não foi possível apagar este som.'; }
  }

  // ---------- Rascunho: ouvir, dar nome e salvar ----------
  let rascunho = null; // { dados, buffer }

  async function receber(blob) {
    ui.aviso.textContent = '';
    try {
      const dados = await blob.arrayBuffer();
      const buffer = await ler(dados);
      if (!buffer) { ui.aviso.textContent = 'Não saiu som nenhum. Chegue mais perto do microfone e tente de novo.'; return; }
      rascunho = { dados, buffer };
      ui.form.hidden = false;
      ui.nome.value = '';
      ui.nome.focus();
    } catch {
      ui.aviso.textContent = 'Este áudio não pôde ser lido. Tente outro arquivo.';
    }
  }

  let ouvindo = null;
  function pararDeOuvir() {
    if (ouvindo) { ouvindo.onended = null; ouvindo.stop(); ouvindo = null; }
    ui.ouvir.textContent = 'Ouvir';
  }
  ui.ouvir.addEventListener('click', () => {
    if (ouvindo) { pararDeOuvir(); return; }
    Sons.contexto.resume();
    ouvindo = Sons.contexto.createBufferSource();
    ouvindo.buffer = rascunho.buffer;
    ouvindo.connect(Sons.contexto.destination);
    ouvindo.onended = () => { ouvindo = null; pararDeOuvir(); };
    ouvindo.start();
    ui.ouvir.textContent = 'Parar';
  });

  function limparRascunho() {
    pararDeOuvir();
    rascunho = null;
    ui.form.hidden = true;
  }
  ui.descartar.addEventListener('click', limparRascunho);

  ui.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!rascunho) return;
    const nome = ui.nome.value.trim();
    if (!nome) { ui.aviso.textContent = 'Dê um nome para o som.'; ui.nome.focus(); return; }
    const { dados, buffer } = rascunho;
    const registro = { id: Sons.PROPRIO + novoId(), nome, dados, criadoEm: new Date().toISOString() };
    try {
      await pedido((await loja('readwrite')).add(registro));
      mostrar(registro, buffer);
      limparRascunho();
      ui.aviso.textContent = `"${nome}" salvo. Use o alfinete para deixar na barra.`;
    } catch {
      ui.aviso.textContent = 'Não foi possível salvar: falta espaço ou o navegador está em modo anônimo.';
    }
  });

  const cheio = () => {
    if (quantidade < MAXIMO) return false;
    ui.aviso.textContent = `Já são ${MAXIMO} sons gravados. Apague um para gravar outro.`;
    return true;
  };

  // ---------- Microfone ----------
  let gravador = null;
  let relogio = null;
  const modoAudio = (tipo) => { if (navigator.audioSession) navigator.audioSession.type = tipo; };

  function pararGravacao() {
    if (gravador && gravador.state !== 'inactive') gravador.stop();
  }

  async function comecarGravacao() {
    if (cheio()) return;
    limparRascunho();
    ui.aviso.textContent = '';
    ui.gravar.disabled = true;
    let microfone;
    try {
      modoAudio('play-and-record'); // no iPhone, o modo "playback" não deixa gravar
      microfone = await navigator.mediaDevices.getUserMedia({ audio: true });
      if ($('painel-sons').hidden) throw new Error('fechado'); // fechou o menu durante o pedido
      gravador = new MediaRecorder(microfone);
    } catch (e) {
      if (microfone) microfone.getTracks().forEach((t) => t.stop());
      modoAudio('playback');
      ui.aviso.textContent = e.name === 'NotAllowedError'
        ? 'Sem permissão para o microfone. Libere nas configurações do navegador ou use um arquivo de áudio.'
        : 'Não foi possível usar o microfone.';
      return;
    } finally {
      ui.gravar.disabled = false;
    }
    const partes = [];
    const inicio = Date.now();
    const contar = () => {
      const s = Math.floor((Date.now() - inicio) / 1000);
      ui.rotulo.textContent = `Parar (${s} de ${SEGUNDOS} s)`;
      if (s >= SEGUNDOS) pararGravacao();
    };
    gravador.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
    gravador.onstop = () => {
      clearInterval(relogio);
      microfone.getTracks().forEach((t) => t.stop());
      modoAudio('playback');
      const tipo = gravador.mimeType;
      gravador = null;
      ui.gravar.classList.remove('gravando');
      ui.rotulo.textContent = 'Gravar um som';
      if (partes.length) receber(new Blob(partes, { type: tipo }));
    };
    gravador.start();
    ui.gravar.classList.add('gravando');
    contar();
    relogio = setInterval(contar, 250);
  }

  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) {
    ui.gravar.addEventListener('click', () => { if (gravador) pararGravacao(); else comecarGravacao(); });
  } else {
    ui.gravar.hidden = true; // fora de HTTPS ou navegador antigo: só arquivo
  }
  Sons.aoFecharMenu(() => { pararGravacao(); pararDeOuvir(); });

  ui.escolher.addEventListener('click', () => { if (!cheio()) ui.arquivo.click(); });
  ui.arquivo.addEventListener('change', () => {
    const f = ui.arquivo.files[0];
    ui.arquivo.value = '';
    if (!f) return;
    if (f.size > TAMANHO_ARQUIVO) { ui.aviso.textContent = 'Arquivo grande demais (até 10 MB).'; return; }
    limparRascunho();
    receber(f);
  });

  // ---------- Ao abrir o app ----------
  (async () => {
    try {
      const registros = await pedido((await loja('readonly')).getAll());
      registros.sort((a, b) => (a.criadoEm < b.criadoEm ? -1 : 1));
      for (const r of registros) {
        const buffer = await ler(r.dados).catch(() => null);
        if (buffer) mostrar(r, buffer);
      }
      Sons.conferirFixos();
    } catch { /* sem banco (modo anônimo antigo): só os sons do app */ }
  })();
})();
