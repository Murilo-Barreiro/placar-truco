// Testes de ponta a ponta do Placar de Truco, num navegador de verdade.
//
// Uso (na raiz do projeto):   npm test
// Só alguns grupos:           npm test -- placar sons
// Requer: Node.js e o Microsoft Edge instalado (o playwright-core usa o Edge do sistema,
// sem baixar navegador). Para usar o Chrome: NAVEGADOR=chrome npm test
//
// Sobe um servidor local próprio (sem cache), roda os grupos de verificação e termina
// com código 1 se alguma falhar. Capturas de tela vão para tests/capturas/ (fora do Git).
import http from 'node:http';
import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright-core';

const RAIZ = normalize(join(dirname(fileURLToPath(import.meta.url)), '..'));
const CAPTURAS = join(RAIZ, 'tests', 'capturas');
const CANAL = process.env.NAVEGADOR === 'chrome' ? 'chrome' : 'msedge';
mkdirSync(CAPTURAS, { recursive: true });

// ---------- Utilitários ----------
let falhas = 0;
// Os grupos rodam ao mesmo tempo: cada um guarda as próprias linhas, impressas juntas no fim
const contexto = new AsyncLocalStorage();
function confere(cond, msg) {
  const { nome, linhas } = contexto.getStore();
  linhas.push(`${cond ? 'OK   ' : 'FALHA'} [${nome}] ${msg}`);
  if (!cond) falhas++;
}

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.woff2': 'font/woff2',
};

function servir() {
  return new Promise((pronto) => {
    const servidor = http.createServer(async (req, res) => {
      let caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (caminho.endsWith('/')) caminho += 'index.html';
      const arquivo = normalize(join(RAIZ, caminho));
      if (!arquivo.startsWith(RAIZ + sep)) { res.writeHead(403).end(); return; }
      try {
        const dados = await readFile(arquivo);
        res.writeHead(200, { 'Content-Type': TIPOS[extname(arquivo)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(dados);
      } catch {
        res.writeHead(404).end('404');
      }
    });
    servidor.listen(0, '127.0.0.1', () => pronto(servidor));
  });
}

// Arquivos que o service worker guarda (lidos do próprio sw.js)
const SW = readFileSync(join(RAIZ, 'sw.js'), 'utf8');
const ARQUIVOS_SW = [...SW.match(/const ARQUIVOS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const VERSAO_SW = SW.match(/const VERSAO = '([^']+)'/)[1];
const SONS = [...readFileSync(join(RAIZ, 'sounds.js'), 'utf8').matchAll(/\{ id: '([^']+)', nome: '([^']+)'/g)].map((m) => ({ id: m[1], nome: m[2] }));

const j = (dupla, valor) => ({ dupla, valor, horario: '' });

// Nenhuma espera passa de 8 s: uma falha aparece rápido
async function novaPagina(browser, url, { w = 390, h = 844, antes } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  if (antes) await ctx.addInitScript(antes);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  return { ctx, page, erros };
}

const btn = (page, d, v) => page.locator(`.dupla[data-dupla="${d}"] .ponto[data-valor="${v}"]`);
const pontos = (page) => page.$$eval('.pontos', (els) => els.map((e) => e.textContent).join('x'));
const somProntos = (page) => page.waitForFunction(() => [...document.querySelectorAll('[data-som]')].every((b) => !b.disabled), null, { timeout: 10000 });
async function definirPartida(page, jogadas, extra = {}) {
  await page.evaluate(([jg, ex]) => {
    localStorage.setItem('truco:partida', JSON.stringify({ iniciadaEm: '', jogadas: jg, ...ex }));
    Object.entries(ex.ls || {}).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
  }, [jogadas, extra]);
  await page.reload();
}

// ---------- Grupos ----------
async function testarPlacar(browser, url) {
  const { ctx, page, erros } = await novaPagina(browser, url);
  confere(await pontos(page) === '0x0', 'começa 0 x 0');
  confere(await btn(page, 0, -1).isDisabled(), '−1 desligado no 0');
  for (const v of [6, 3, 1]) await btn(page, 0, v).click();
  for (const v of [6, 1]) await btn(page, 1, v).click();
  confere(await pontos(page) === '10x7', 'marca 10 x 7');
  await page.reload();
  confere(await pontos(page) === '10x7', 'placar continua após recarregar');
  await btn(page, 0, 3).click();
  confere(await pontos(page) === '13x7' && (await page.textContent('#vitoria-final')) === 'Nós 13 x 7 Eles', '10 + 3 = 13 encerra ("Nós 13 x 7 Eles")');
  confere(await btn(page, 1, 1).isDisabled(), 'pontos desligados após o fim');
  await page.click('#vitoria-desfazer');
  confere(await page.isHidden('#vitoria') && await pontos(page) === '10x7', 'desfazer na vitória reabre');
  await btn(page, 0, 6).click();
  confere(await pontos(page) === '16x7', '10 + 6 = 16');
  await page.click('#vitoria-desfazer');
  for (let i = 0; i < 3; i++) await btn(page, 1, -1).click();
  confere(await pontos(page) === '10x4', '−1 três vezes: 10 x 4');
  const salvo = await page.evaluate(() => JSON.parse(localStorage.getItem('truco:partida')));
  confere(salvo.jogadas.at(-1).valor === -1 && salvo.alvo === 12, 'jogadas salvas (−1 como valor -1) com alvo 12');
  await page.click('#nome-1');
  await page.fill('.nome-input', 'Os do Zap');
  await page.keyboard.press('Enter');
  await page.reload();
  confere((await page.textContent('#nome-1')) === 'Os do Zap', 'nome editado continua após recarregar');
  await page.click('#nova');
  confere(await pontos(page) === '0x0', 'nova partida (com confirmação) zera');
  for (const v of [9, 1, 1, 12]) await btn(page, 1, v).click();
  confere(await pontos(page) === '0x23' && (await page.textContent('#vitoria-nome')) === 'Os do Zap', '11 + 12 = 23, vitória com o nome editado');
  confere(erros.length === 0, 'sem erros no console' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

async function testarLayout(browser, url) {
  const PLACARES = [
    [0, 9, [j(1, 9)]],
    [13, 16, [j(0, 9), j(0, 1), j(1, 6), j(1, 6), j(1, 3), j(1, 1), j(0, 3)]],
    [23, 11, [j(0, 9), j(0, 1), j(0, 1), j(1, 9), j(1, 1), j(1, 1), j(0, 12)]],
  ];
  // Nada pode se sobrepor: números, botões de ponto, nomes, fichas/barra e o botão do menu
  const medir = () => {
    const r = (e) => e.getBoundingClientRect();
    const cruza = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
    const visivel = (e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed';
    const numeros = [...document.querySelectorAll('.pontos')];
    const pontos = [...document.querySelectorAll('.ponto')];
    const nomes = [...document.querySelectorAll('.nome')];
    const fichas = [...document.querySelectorAll('.barra button, #abrir-ajustes')].filter(visivel);
    const problemas = [];
    numeros.forEach((n) => { const a = r(n), w = r(n.parentElement); if (a.left < w.left - 1 || a.right > w.right + 1 || a.top < w.top - 1 || a.bottom > w.bottom + 1) problemas.push('número sai da área'); });
    fichas.forEach((f) => {
      const a = r(f);
      if (a.left < 0 || a.top < 0 || a.right > innerWidth + 0.5 || a.bottom > innerHeight + 0.5) problemas.push('ficha fora da tela: ' + (f.id || f.className));
      [...numeros, ...pontos, ...nomes].forEach((o) => { if (cruza(a, r(o))) problemas.push(`${f.id || f.className} cobre ${o.className}`); });
    });
    fichas.forEach((f, i) => fichas.slice(i + 1).forEach((g) => { if (cruza(r(f), r(g))) problemas.push('fichas encostadas'); }));
    if (document.documentElement.scrollWidth > innerWidth) problemas.push('rolagem lateral');
    return problemas;
  };
  for (const [w, h, nome] of [[390, 844, 'retrato'], [844, 390, 'paisagem'], [320, 568, 'retrato-320']]) {
    const { ctx, page } = await novaPagina(browser, url, { w, h });
    for (const [a, b, jog] of PLACARES) {
      await definirPartida(page, jog);
      await page.evaluate(() => { document.getElementById('vitoria').hidden = true; });
      const prob = await page.evaluate(medir);
      confere(prob.length === 0 && await pontos(page) === `${a}x${b}`, `${nome} ${a} x ${b}: nada se sobrepõe` + (prob.length ? ' (' + [...new Set(prob)].join('; ') + ')' : ''));
    }
    // Nome longo não fica embaixo do botão do menu nem das fichas
    await page.evaluate(() => localStorage.setItem('truco:nomes', JSON.stringify(['Os Patos de Ribeirão', 'Zap Futebol Clube'])));
    await definirPartida(page, []);
    const probNomes = await page.evaluate(medir);
    confere(probNomes.length === 0, `${nome}: nomes longos sem sobreposição` + (probNomes.length ? ' (' + [...new Set(probNomes)].join('; ') + ')' : ''));
    confere(await page.$$eval('.barra button', (bs) => bs.length) === 4, `${nome}: menu de sons, 2 fixados e nova partida`);
    await page.screenshot({ path: join(CAPTURAS, `layout-${nome}.png`) });
    // Vitória: o cartão cabe e a barra de sons continua tocável
    await page.evaluate(() => localStorage.removeItem('truco:nomes'));
    await definirPartida(page, [j(0, 9), j(0, 3)]);
    await page.waitForTimeout(350);
    const vit = await page.evaluate(() => {
      const c = document.querySelector('.cartao').getBoundingClientRect(), v = document.getElementById('vitoria').getBoundingClientRect();
      const fichas = [...document.querySelectorAll('.barra button')];
      const tocaveis = fichas.every((f) => { const r = f.getBoundingClientRect(); return f.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
      const foraDoCartao = fichas.every((f) => { const r = f.getBoundingClientRect(); return r.bottom <= c.top || r.top >= c.bottom || r.right <= c.left || r.left >= c.right; });
      return { cabe: c.top >= v.top && c.bottom <= v.bottom && c.top >= 0 && c.bottom <= innerHeight, tocaveis, foraDoCartao };
    });
    confere(vit.cabe, `${nome}: cartão de vitória cabe`);
    confere(vit.tocaveis && vit.foraDoCartao, `${nome}: na vitória, a barra de sons continua tocável`);
    await page.screenshot({ path: join(CAPTURAS, `vitoria-${nome}.png`) });
    await ctx.close();
  }
}

async function testarHistorico(browser, url) {
  const { ctx, page, erros } = await novaPagina(browser, url, { w: 375, h: 812 });
  const hist = () => page.evaluate(() => JSON.parse(localStorage.getItem('truco:historico') || '[]'));
  confere((await hist()).length === 0, 'começa vazio');
  for (const v of [6, 3]) await btn(page, 0, v).click();
  await btn(page, 1, 1).click();
  await btn(page, 0, 3).click();
  let h = await hist();
  confere(h.length === 1 && h[0].placar.join() === '12,1' && h[0].vencedor === 0 && h[0].nomes.join() === 'Nós,Eles' && h[0].alvo === 12 && h[0].jogadas.length === 4,
    'vitória entra no histórico (placar, vencedor, nomes, alvo e jogadas)');
  await page.click('#vitoria-desfazer');
  confere((await hist()).length === 0, 'desfazer a vitória tira do histórico');
  await btn(page, 0, 6).click();
  await page.click('#vitoria-nova');
  confere((await hist()).length === 1, 'nova partida mantém a partida terminada');
  await page.click('#nome-1');
  await page.fill('.nome-input', 'Os do Zap');
  await page.keyboard.press('Enter');
  for (const v of [12]) await btn(page, 1, v).click();
  await page.click('#vitoria-nova');
  await page.reload();
  h = await hist();
  confere(h.length === 2 && h[0].nomes[1] === 'Os do Zap' && h[0].vencedor === 1 && h[1].vencedor === 0, 'duas partidas, a mais recente primeiro, continuam após recarregar');
  // Menu, aba Histórico
  await page.click('#abrir-ajustes');
  await page.waitForTimeout(250);
  confere(await page.isVisible('#sec-ajustes') && await page.isHidden('#sec-historico'), 'menu abre na aba Ajustes');
  await page.focus('#aba-ajustes');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  confere(await page.isVisible('#sec-historico') && await page.evaluate(() => document.activeElement.id === 'aba-historico'), 'seta → troca para a aba Histórico');
  confere((await page.textContent('#resumo-historico')).startsWith('2 partidas. Vitórias:'), 'resumo: "2 partidas. Vitórias: …"');
  const itens = await page.$$eval('.hist-placar', (els) => els.map((e) => e.textContent));
  confere(itens.join('|') === 'Nós 0 x 12 Os do Zap|Nós 15 x 1 Eles', 'lista com o placar final de cada partida: ' + itens.join(' | '));
  await page.click('.hist-item:nth-child(2) .hist-resumo');
  confere(await page.$$eval('.hist-item:nth-child(2) .hist-jogada', (els) => els.map((e) => e.textContent).join(' ')) === '+6 +3 +1 +6', 'tocar mostra as jogadas em sequência');
  await page.screenshot({ path: join(CAPTURAS, 'historico.png') });
  await page.click('.hist-item:nth-child(2) .hist-apagar');
  confere((await hist()).length === 1 && await page.$$eval('.hist-item', (els) => els.length) === 1, 'apagar uma partida (com confirmação)');
  await page.click('#apagar-historico');
  confere((await hist()).length === 0 && (await page.textContent('#resumo-historico')).startsWith('Nenhuma partida'), 'apagar histórico (com confirmação)');
  confere(erros.length === 0, 'sem erros no console' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

async function testarSons(browser, url) {
  const { ctx, page, erros } = await novaPagina(browser, url, { w: 375, h: 812 });
  await somProntos(page);
  confere(SONS.length >= 7, `${SONS.length} sons na lista (sounds.js)`);
  const dur = await page.evaluate(async (ids) => {
    const c = new OfflineAudioContext(1, 1, 44100); const o = {};
    for (const id of ids) o[id] = (await c.decodeAudioData(await (await fetch(`assets/sounds/${id}.mp3`)).arrayBuffer())).duration;
    return o;
  }, SONS.map((s) => s.id));
  confere(Object.values(dur).every((d) => d > 0.5 && d < 12), 'todos os sons decodificam, com 0,5 a 12 s: ' + Object.entries(dur).map(([k, v]) => `${k} ${v.toFixed(1)}s`).join(', '));
  const barra = () => page.$$eval('#sons .som', (bs) => bs.map((b) => b.dataset.som).join());
  confere(await barra() === 'espada,sirene', 'barra padrão: espada e sirene');
  const tocando = (sel) => page.$eval(sel, (b) => b.classList.contains('tocando') && b.getAttribute('aria-pressed') === 'true');
  await page.click('#sons .som[data-som="sirene"]');
  confere(await tocando('#sons .som[data-som="sirene"]'), 'sirene toca');
  await page.click('#sons .som[data-som="sirene"]');
  confere(!(await tocando('#sons .som[data-som="sirene"]')), 'segundo toque para');
  await page.click('#abrir-sons');
  const nomes = await page.$$eval('#lista-sons .som-item', (bs) => bs.map((b) => b.textContent.trim()));
  confere(nomes.join('|') === SONS.map((s) => s.nome).join('|'), 'menu lista todos os sons, na ordem');
  confere(await page.evaluate(() => document.getElementById('placar').inert), 'placar fica inerte com o menu aberto');
  await page.click('#lista-sons .som-item[data-som="tambor"]');
  confere(await tocando('#lista-sons .som-item[data-som="tambor"]'), 'tambor toca pelo menu');
  await page.click('#lista-sons .som-item[data-som="tambor"]');
  await page.click('.fixar[data-fixar="tensao"]');
  confere(await barra() === 'sirene,tensao', 'fixar um 3º tira o mais antigo: sirene e tensão');
  await page.keyboard.press('Escape');
  confere(await page.isHidden('#painel-sons') && await page.evaluate(() => document.activeElement.id === 'abrir-sons'), 'Esc fecha e devolve o foco');
  await page.reload();
  confere(await barra() === 'sirene,tensao', 'fixados continuam após recarregar');
  await page.click('#abrir-sons');
  await page.waitForTimeout(300);
  await page.mouse.click(190, 40);
  confere(await page.isHidden('#painel-sons') && await pontos(page) === '0x0', 'tocar fora fecha o menu sem marcar ponto');
  confere(erros.length === 0, 'sem erros no console' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

async function testarAjustes(browser, url) {
  const { ctx, page, erros } = await novaPagina(browser, url, { w: 375, h: 812, antes: () => { window.__vib = 0; navigator.vibrate = () => { window.__vib++; return true; }; } });
  const abrir = async () => { await page.click('#abrir-ajustes'); await page.waitForTimeout(250); };
  await abrir();
  const caixa = await page.$eval('#painel-ajustes', (p) => { const r = p.getBoundingClientRect(); return r.left > 0 && r.right < innerWidth - 40 && r.bottom <= innerHeight; });
  confere(caixa, 'barra lateral flutuante, com o placar visível à direita');
  for (let i = 0; i < 3; i++) await page.click('#alvo-mais');
  confere((await page.textContent('#alvo-valor')) === '15', 'pontos para vencer: 15');
  await page.click('#fechar-ajustes');
  for (const v of [9, 3]) await btn(page, 0, v).click();
  confere(await page.isHidden('#vitoria'), 'com alvo 15, 12 não encerra');
  await btn(page, 0, 3).click();
  confere(await page.isVisible('#vitoria'), 'com alvo 15, 15 encerra');
  await page.click('#vitoria-desfazer');
  await abrir();
  for (let i = 0; i < 4; i++) await page.click('#alvo-menos');
  await page.click('#fechar-ajustes');
  confere(await page.isVisible('#vitoria'), 'baixar o alvo para 11 com 12 no placar encerra na hora');
  await page.click('#vitoria-desfazer');
  await abrir();
  while (!(await page.isDisabled('#alvo-menos'))) await page.click('#alvo-menos');
  confere((await page.textContent('#alvo-valor')) === '3' && await page.isVisible('#vitoria'), 'mínimo 3 (com 9 no placar, a partida termina)');
  while ((await page.textContent('#alvo-valor')) !== '12') await page.click('#alvo-mais');
  confere(await page.isHidden('#vitoria'), 'voltar o alvo para 12 reabre a partida');
  const tema = () => page.evaluate(() => [document.documentElement.dataset.theme, document.querySelector('meta[name=theme-color]').content]);
  await page.click('[data-tema="claro"]');
  confere((await tema()).join() === 'claro,#e9e7e0', 'tema claro (e cor da barra do navegador)');
  await page.screenshot({ path: join(CAPTURAS, 'ajustes-claro.png') });
  await page.click('[data-tema="auto"]');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForTimeout(100);
  confere((await tema())[0] === 'claro', 'automático segue o celular (claro)');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(100);
  confere((await tema())[0] === 'escuro', 'automático segue o celular (escuro)');
  await page.$eval('#volume', (r) => { r.value = '0'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  confere((await page.textContent('#volume-valor')) === 'Mudo', 'volume 0: "Mudo"');
  await page.click('[data-ajuste="vibrar"]');
  await page.click('#fechar-ajustes');
  const v0 = await page.evaluate(() => window.__vib);
  await btn(page, 1, 1).click();
  confere(await page.evaluate(() => window.__vib) === v0, 'vibrar desligado: marcar não vibra');
  await abrir();
  await page.click('#restaurar-ajustes');
  const a = await page.evaluate(() => JSON.parse(localStorage.getItem('truco:ajustes')));
  confere(a.alvo === 12 && a.tema === 'escuro' && a.volume === 1 && a.vibrar && a.telaLigada, 'restaurar padrões');
  confere(erros.length === 0, 'sem erros no console' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

async function testarNativo(browser, url) {
  const { ctx, page } = await novaPagina(browser, url, {
    antes: () => {
      window.__ch = [];
      window.Capacitor = { isNativePlatform: () => true, registerPlugin: (n) => new Proxy({}, { get: (_, m) => (a) => { window.__ch.push(n + '.' + m + (a ? ' ' + JSON.stringify(a) : '')); return Promise.resolve(); } }) };
    },
  });
  await page.waitForTimeout(300);
  const chamadas = () => page.evaluate(() => window.__ch.splice(0));
  let c = await chamadas();
  confere(c.includes('KeepAwake.keepAwake') && c.includes('SystemBars.setStyle {"style":"DARK"}'), 'ao abrir: tela ligada e barra de status do tema escuro');
  confere(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length)) === 0, 'sem service worker no app nativo');
  await btn(page, 0, 3).click();
  c = await chamadas();
  confere(c.includes('Haptics.vibrate {"duration":15}'), 'marcar vibra pelo plugin nativo');
  await btn(page, 0, 9).click();
  c = await chamadas();
  confere(c.includes('KeepAwake.allowSleep'), 'fim de partida libera a tela');
  confere(await page.isHidden('#vitoria-compartilhar') && await page.$$eval('[data-so-web]', (e) => e.length > 2 && e.every((x) => getComputedStyle(x).display === 'none')), 'compartilhar, gravar e backup ficam escondidos (precisam de plugins)');
  await ctx.close();
}

// Partida pronta de histórico: placar final com jogadas simples
const terminada = (id, nomes, vencedor, perdedor, { minutosAtras = 60, serie = null } = {}) => {
  const t = (m) => new Date(Date.now() - m * 60000).toISOString();
  const jogadas = [];
  if (perdedor) jogadas.push({ dupla: 1 - vencedor, valor: perdedor, horario: t(minutosAtras + 20) });
  jogadas.push({ dupla: vencedor, valor: 12, horario: t(minutosAtras) });
  const placar = vencedor === 0 ? [12, perdedor] : [perdedor, 12];
  return { id, iniciadaEm: t(minutosAtras + 20), terminadaEm: t(minutosAtras), alvo: 12, nomes, placar, vencedor, jogadas, serie };
};
const guardar = async (page, chaves) => {
  await page.evaluate((c) => Object.entries(c).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))), chaves);
  await page.reload();
};
const abrirMenu = async (page, aba) => {
  await page.click('#abrir-ajustes');
  if (aba) await page.click(`#aba-${aba}`);
};
const semErros = (erros) => confere(erros.length === 0, 'sem erros no console' + (erros.length ? ': ' + erros.join(' | ') : ''));

async function testarPartida(browser, url) {
  const { ctx, page, erros } = await novaPagina(browser, url);
  const selos = () => page.$$eval('.selo', (e) => e.map((x) => x.textContent).join('|'));
  // Mão de onze e mão de ferro
  await definirPartida(page, [j(0, 9), j(0, 1)]);
  confere(await selos() === '|', '10 pontos: sem aviso');
  await btn(page, 0, 1).click();
  confere(await selos() === 'Mão de onze|' && await page.locator('.dupla.onze').count() === 1, '11 pontos: "Mão de onze" só no painel da dupla');
  await btn(page, 1, 9).click(); await btn(page, 1, 1).click(); await btn(page, 1, 1).click();
  confere(await selos() === 'Mão de ferro|Mão de ferro', '11 x 11: "Mão de ferro"');
  await btn(page, 0, -1).click();
  confere(await selos() === '|Mão de onze', '−1 tira o aviso');
  await guardar(page, { 'truco:ajustes': { alvo: 15 } });
  await definirPartida(page, [j(0, 12), j(0, 1), j(0, 1)], { alvo: 15 });
  confere(await selos() === 'Falta 1 ponto|', 'com alvo 15, 14 pontos: "Falta 1 ponto"');

  // Placar da noite: só hoje, só contra a mesma dupla, mesmo trocando de lado
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const cantos = () => page.$$eval('.vitorias', (e) => e.map((x) => (x.hidden ? '-' : x.querySelector('b').textContent)).join());
  confere(await cantos() === '-,-', 'sem partidas hoje: canto vazio');
  await guardar(page, { 'truco:historico': [
    terminada('a', ['Nós', 'Eles'], 0, 3, { minutosAtras: 0 }), terminada('b', ['Eles', 'Nós'], 0, 3, { minutosAtras: 0 }),
    terminada('c', ['Nós', 'Outros'], 0, 3, { minutosAtras: 0 }), terminada('d', ['Nós', 'Eles'], 0, 3, { minutosAtras: 60 * 48 }),
  ] });
  confere(await cantos() === '1,1', 'placar da noite: 1 x 1 (ignora outro dia e outra dupla; acerta lado trocado)');
  await btn(page, 0, 12).click();
  confere(await cantos() === '2,1' && (await page.textContent('#vitoria-extra')).includes('Hoje: 2 x 1'), 'vitória soma no placar da noite e aparece no cartão');
  await page.click('#vitoria-desfazer');
  confere(await cantos() === '1,1', 'desfazer a vitória volta o placar da noite');

  // Melhor de 3
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await abrirMenu(page);
  await page.click('[data-serie="3"]');
  await page.click('#fechar-ajustes');
  const bolinhas = () => page.$$eval('.vitorias', (e) => e.map((x) => `${x.querySelectorAll('.cheia').length}/${x.querySelectorAll('i').length}`).join());
  const cartao = () => page.evaluate(() => ['rotulo', 'nome', 'extra', 'nova-texto'].map((k) => document.getElementById('vitoria-' + k).textContent).join('|'));
  confere(await bolinhas() === '0/2,0/2', 'melhor de 3: 2 bolinhas vazias por dupla');
  await btn(page, 1, 1).click(); await btn(page, 0, 12).click();
  confere(await bolinhas() === '1/2,0/2' && (await cartao()) === 'Vitória de|Nós|Melhor de 3: 1 x 0|Próxima partida', '1ª vitória: série 1 x 0, botão "Próxima partida"');
  await page.click('#vitoria-nova');
  await page.reload();
  await btn(page, 0, 1).click(); await btn(page, 1, 12).click(); await page.click('#vitoria-nova');
  confere(await bolinhas() === '1/2,1/2', 'série continua entre partidas e ao recarregar: 1 x 1');
  await btn(page, 1, 1).click(); await btn(page, 0, 12).click();
  confere((await cartao()) === 'Melhor de 3 vencida por|Nós|Melhor de 3: 2 x 1|Nova série', '2ª vitória: série vencida, botão "Nova série"');
  await page.click('#vitoria-desfazer');
  confere(await bolinhas() === '1/2,1/2', 'desfazer devolve a série a 1 x 1');
  await btn(page, 0, 12).click(); await page.click('#vitoria-nova');
  confere(await bolinhas() === '0/2,0/2', 'nova série começa zerada');
  await btn(page, 0, 3).click(); await page.click('#nova');
  confere(await page.evaluate(() => JSON.parse(localStorage.getItem('truco:partida')).serie.melhorDe) === 3 && await bolinhas() === '0/2,0/2', 'partida abandonada não conta na série');

  // Quem dá as cartas
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  confere(await page.locator('.cartas:visible').count() === 0, 'marca das cartas desligada por padrão');
  await guardar(page, { 'truco:ajustes': { cartas: true }, 'truco:nomes': ['Ana e Bia', 'Eles'] });
  const carteador = () => page.$$eval('.cartas', (e) => e.map((x) => (x.hidden ? '-' : x.textContent)).join());
  const ordem = [await carteador()];
  for (const v of [1, 3, 1, 1]) { await btn(page, 0, v).click(); ordem.push(await carteador()); }
  confere(ordem.join(' ') === 'Ana,- -,Jogador 1 Bia,- -,Jogador 2 Ana,-', 'passa a cada mão, alternando as duplas: ' + ordem.join(' '));
  await btn(page, 0, -1).click();
  confere(await carteador() === 'Ana,-', 'a correção com −1 não passa as cartas');
  await page.click('.cartas:visible');
  confere(await carteador() === '-,Jogador 1' && await pontos(page) === '5x0', 'tocar na marca passa para o próximo sem mudar o placar');
  await btn(page, 0, 12).click(); await page.click('#vitoria-nova');
  confere(await carteador() === 'Bia,-', 'a partida seguinte continua a vez');
  semErros(erros);
  await ctx.close();
}

async function testarFrente(browser, url) {
  // Também confere que os avisos novos cabem: 11 x 11, carteador, vitórias da noite
  for (const [w, h, nome] of [[390, 844, 'retrato'], [844, 390, 'paisagem'], [320, 568, 'retrato-320'], [360, 960, 'retrato-alto']]) {
    const { ctx, page } = await novaPagina(browser, url, { w, h });
    for (const frente of [false, true]) {
      for (const [serie, maoEscura] of [[0, true], [5, true], [0, false], [5, false]]) {
        await guardar(page, {
          'truco:ajustes': { frente, cartas: true, serie, maoEscura }, 'truco:nomes': ['Fernandinh e Guilhermin', 'Zap Futebol Clube'],
          'truco:historico': Array.from({ length: 12 }, (_, i) => terminada('h' + i, ['Fernandinh e Guilhermin', 'Zap Futebol Clube'], 0, 3, { minutosAtras: 0 })),
        });
        await definirPartida(page, [j(0, 9), j(0, 1), j(0, 1), j(1, 9), j(1, 1), j(1, 1)]);
        const prob = await page.evaluate(() => {
          const r = (e) => e.getBoundingClientRect();
          const ve = (s) => [...document.querySelectorAll(s)].filter((e) => r(e).width > 0);
          const itens = ve('.pontos, .nome, .selo, .vitorias, .cartas, .ponto, .barra button, #abrir-ajustes');
          const nomeDe = (e) => e.id || e.className;
          const p = [];
          itens.forEach((a, i) => {
            const x = r(a);
            if (x.left < 0 || x.top < 0 || x.right > innerWidth + 0.5 || x.bottom > innerHeight + 0.5) p.push(nomeDe(a) + ' fora da tela');
            itens.slice(i + 1).forEach((b) => { const y = r(b); if (!(x.right <= y.left + 0.5 || y.right <= x.left + 0.5 || x.bottom <= y.top + 0.5 || y.bottom <= x.top + 0.5)) p.push(`${nomeDe(a)} x ${nomeDe(b)}`); });
          });
          return [...new Set(p)];
        });
        confere(prob.length === 0, `${nome}${frente ? ' frente a frente' : ''}${serie ? ' com série' : ''}${maoEscura ? ' no escuro' : ''}: 11 x 11 com todos os avisos, nada se sobrepõe` + (prob.length ? ' (' + prob.join('; ') + ')' : ''));
        if (!serie && !maoEscura) await page.screenshot({ path: join(CAPTURAS, `avisos-${nome}${frente ? '-frente' : ''}.png`) });
      }
    }
    const lado = await page.evaluate(() => { const [a, b] = [...document.querySelectorAll('.dupla')].map((e) => e.getBoundingClientRect()); return { eles: b.top < a.top, girado: getComputedStyle(document.querySelectorAll('.dupla')[1]).transform.startsWith('matrix(-1') }; });
    const emPe = h > w;
    confere(lado.eles === emPe && lado.girado === emPe, emPe ? `${nome}: Eles em cima e virado` : `${nome}: deitado, ninguém gira`);
    if (nome === 'retrato') {
      await btn(page, 1, -1).click();
      confere(await pontos(page) === '11x10', 'botões do painel virado funcionam');
      await page.click('#nome-1');
      confere(await page.$eval('.dupla[data-dupla="1"]', (e) => getComputedStyle(e).transform) === 'none', 'painel desvira para editar o nome');
    }
    await ctx.close();
  }
}

async function testarVitoria(browser, url) {
  const { ctx, page, erros } = await novaPagina(browser, url, { antes: () => {
    window.__share = [];
    navigator.canShare = () => window.__modo !== 'baixar';
    navigator.share = async (d) => { window.__share.push(d.files[0]); };
  } });
  await somProntos(page);
  const texto = (id) => page.textContent('#vitoria-' + id);
  await btn(page, 0, 12).click();
  confere(await texto('rotulo') === 'Capote de' && await texto('extra') === 'Sem levar nenhum ponto', '12 x 0: "Capote de"');
  await page.click('#vitoria-nova');
  await btn(page, 1, 9).click(); await btn(page, 0, 12).click();
  confere(await texto('rotulo') === 'Virada de' && (await texto('extra')).startsWith('Chegou a estar 9 pontos atrás'), 'perdia por 9 e venceu: "Virada de"');

  // Compartilhar
  await page.click('#vitoria-compartilhar');
  await page.waitForFunction(() => window.__share.length === 1);
  const img = await page.evaluate(async () => {
    const f = window.__share[0]; const b = await createImageBitmap(f);
    const u = new Uint8Array(await f.arrayBuffer()); let s = ''; u.forEach((x) => { s += String.fromCharCode(x); });
    return { tipo: f.type, nome: f.name, l: b.width, a: b.height, dados: btoa(s) };
  });
  confere(img.tipo === 'image/png' && img.l === 1080 && img.a === 1080 && /^placar-truco-\d{4}-\d\d-\d\d\.png$/.test(img.nome), `compartilhar manda uma imagem 1080 x 1080 (${img.nome})`);
  writeFileSync(join(CAPTURAS, 'compartilhar.png'), Buffer.from(img.dados, 'base64'));
  await page.evaluate(() => { window.__modo = 'baixar'; });
  const [baixado] = await Promise.all([page.waitForEvent('download'), page.click('#vitoria-compartilhar')]);
  confere(baixado.suggestedFilename().endsWith('.png'), 'sem "Compartilhar" no aparelho: baixa a imagem');

  // Som da vitória
  await page.click('#vitoria-nova');
  await abrirMenu(page);
  const opcoes = await page.$$eval('#som-vitoria option', (o) => o.map((x) => x.textContent));
  confere(opcoes[0] === 'Nenhum' && opcoes.length === SONS.length + 1 && await page.inputValue('#som-vitoria') === '', 'som da vitória: começa em "Nenhum" e lista todos os sons');
  await page.selectOption('#som-vitoria', 'trombone');
  const toca = () => page.evaluate(() => [...document.querySelectorAll('[data-som].tocando')].map((b) => b.dataset.som).join());
  confere(await toca() === 'trombone', 'escolher já toca uma prévia');
  await page.reload();
  await somProntos(page);
  await btn(page, 0, 3).click();
  confere(await toca() === '', 'marcar ponto continua sem som');
  await btn(page, 0, 9).click();
  confere(await toca() === 'trombone', 'fechar a partida toca o som escolhido');
  await page.click('#vitoria-desfazer');
  confere(await toca() === '', 'desfazer para o som');
  await btn(page, 0, 9).click();
  await page.reload();
  await somProntos(page);
  confere(await toca() === '' && await page.isVisible('#vitoria'), 'reabrir o app na vitória não toca sozinho');
  semErros(erros);
  await ctx.close();
}

async function testarGravacao(browser, url) {
  const { ctx, page, erros } = await novaPagina(browser, url, { w: 375, h: 812 });
  await ctx.grantPermissions(['microphone']);
  await somProntos(page);
  await page.click('#abrir-sons');
  await page.click('#gravar-som');
  await page.waitForSelector('#gravar-som.gravando');
  confere((await page.textContent('#gravar-rotulo')).startsWith('Parar ('), 'gravar mostra o tempo e o botão de parar');
  await page.waitForTimeout(2200);
  await page.click('#gravar-som');
  await page.waitForSelector('#novo-som:not([hidden])');
  await page.click('#novo-som [type=submit]');
  confere((await page.textContent('#aviso-som')).startsWith('Dê um nome'), 'não salva sem nome');
  await page.fill('#novo-som-nome', '<b>Truco</b> do Zé');
  await page.click('#ouvir-som');
  confere(await page.textContent('#ouvir-som') === 'Parar', 'dá para ouvir antes de salvar');
  await page.screenshot({ path: join(CAPTURAS, 'gravar-som.png') });
  await page.click('#novo-som [type=submit]');
  await page.waitForSelector('#lista-sons .apagar-som');
  const meu = page.locator('#lista-sons .som-linha', { has: page.locator('.apagar-som') });
  confere(await meu.locator('.som-item').innerText() === '<b>Truco</b> do Zé' && await page.isHidden('#novo-som'), 'som salvo entra na lista, com o nome como texto');
  await meu.locator('[data-fixar]').click();
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('#sons .som').length === 2 && document.querySelector('#sons [data-som^="meu-"]'));
  confere(true, 'continua salvo e fixado na barra ao recarregar');
  await page.click('#sons [data-som^="meu-"]');
  confere(await page.$eval('#sons [data-som^="meu-"]', (b) => b.classList.contains('tocando')), 'toca pela barra');
  // Arquivo de áudio
  await page.click('#abrir-sons');
  await page.setInputFiles('#arquivo-som', join(RAIZ, 'assets/sounds/buzina.mp3'));
  await page.waitForSelector('#novo-som:not([hidden])');
  await page.click('#descartar-som');
  confere(await page.isHidden('#novo-som') && await meu.count() === 1, 'arquivo de áudio abre o rascunho; descartar não salva');
  await page.setInputFiles('#arquivo-som', join(RAIZ, 'README.md'));
  await page.waitForFunction(() => document.getElementById('aviso-som').textContent.includes('não pôde ser lido'));
  confere(true, 'arquivo que não é áudio: avisa');
  await meu.locator('.apagar-som').click();
  await page.waitForFunction(() => !document.querySelector('.apagar-som'));
  confere(await page.$$eval('#sons .som', (b) => b.map((x) => x.dataset.som).join()) === 'sirene', 'apagar tira da lista e da barra');
  await page.reload();
  await somProntos(page);
  confere(await page.locator('.apagar-som').count() === 0, 'continua apagado ao recarregar');
  semErros(erros);
  await ctx.close();
}

async function testarDuplas(browser, url) {
  const { ctx, page, erros } = await novaPagina(browser, url, { w: 375, h: 812 });
  const nomes = () => page.$$eval('.nome-texto', (e) => e.map((x) => x.textContent).join('|'));
  const editar = async (i, nome) => { await page.click('#nome-' + i); await page.fill('.nome-input', nome); await page.keyboard.press('Enter'); };
  await page.click('#nome-0');
  confere(await page.locator('.sugestoes').count() === 0, 'sem duplas salvas: sem sugestões');
  await page.keyboard.press('Escape');
  await editar(0, 'Os Patos'); await editar(0, 'Zap FC');
  await page.click('#nome-1');
  confere(await page.$$eval('.sugestoes button', (b) => b.map((x) => x.textContent).join()) === 'Zap FC,Os Patos', 'nomes usados viram sugestão, o mais recente primeiro');
  await page.screenshot({ path: join(CAPTURAS, 'sugestoes.png') });
  await page.click('.sugestoes button:has-text("Os Patos")');
  confere(await nomes() === 'Zap FC|Os Patos', 'tocar na sugestão troca o nome');
  await page.click('#nome-0');
  await page.click('.sugestoes button:has-text("Os Patos")');
  confere(await nomes() === 'Os Patos|Zap FC', 'escolher o nome da outra dupla troca as duas de lado');
  await page.click('#nome-0'); await page.fill('.nome-input', 'Nada'); await page.keyboard.press('Escape');
  confere(await nomes() === 'Os Patos|Zap FC', 'Esc cancela a edição');

  await abrirMenu(page, 'duplas');
  await page.click('[aria-label="Esquecer Zap FC"]');
  confere(await page.$$eval('.dupla-salva span', (e) => e.map((x) => x.textContent).join()) === 'Os Patos', 'esquecer uma dupla salva');
  const sortear = () => page.click('#sorteio [type=submit]');
  await sortear();
  confere((await page.textContent('#sorteio-resultado')).startsWith('Escreva o nome'), 'sorteio pede os quatro nomes');
  const campos = page.locator('.sorteio-jogador');
  for (const [i, n] of ['Ana', 'Bia', 'Caio', 'ana'].entries()) await campos.nth(i).fill(n);
  await sortear();
  confere((await page.textContent('#sorteio-resultado')).startsWith('Há nomes repetidos'), 'sorteio recusa nome repetido');
  await campos.nth(3).fill('Davi');
  const parceiros = {}; const cartas = {};
  for (let i = 0; i < 60; i++) {
    await page.$eval('#sorteio', (f) => f.requestSubmit());
    const t = await page.textContent('#sorteio-resultado');
    const m = t.match(/^(\w+) e (\w+) contra (\w+) e (\w+)\. (\w+) começa dando as cartas\.$/);
    if (!m || new Set(m.slice(1, 5)).size !== 4) { confere(false, 'sorteio mal formado: ' + t); break; }
    const par = m[1] === 'Ana' ? m[2] : m[2] === 'Ana' ? m[1] : m[3] === 'Ana' ? m[4] : m[3];
    parceiros[par] = (parceiros[par] || 0) + 1; cartas[m[5]] = (cartas[m[5]] || 0) + 1;
  }
  confere(Object.keys(parceiros).length === 3 && Object.keys(cartas).length === 4, '60 sorteios: Ana cai com todos e todos começam alguma vez: ' + JSON.stringify([parceiros, cartas]));
  await page.screenshot({ path: join(CAPTURAS, 'duplas.png') });
  const [d0, d1, quem] = (await page.textContent('#sorteio-resultado')).match(/^(.+) contra (.+)\. (\w+) começa/).slice(1);
  await page.evaluate(() => localStorage.setItem('truco:ajustes', JSON.stringify({ cartas: true })));
  await page.evaluate(() => Ajustes.definir('cartas', true));
  await page.click('#usar-sorteio');
  confere(await nomes() === `${d0}|${d1}` && await page.isHidden('#painel-ajustes') && await page.locator('.cartas:visible span').innerText() === quem, `"Jogar com estas duplas": ${d0} x ${d1}, ${quem} dá as cartas`);
  semErros(erros);
  await ctx.close();
}

async function testarBackup(browser, url) {
  const { ctx, page, erros } = await novaPagina(browser, url, { w: 375, h: 812 });
  await guardar(page, { 'truco:duplas': ['Zap FC'], 'truco:historico': [
    terminada('p3', ['Nós', 'Eles'], 0, 0, { minutosAtras: 10 }), terminada('p2', ['Nós', 'Eles'], 0, 9, { minutosAtras: 60 }), terminada('p1', ['Nós', 'Eles'], 1, 3, { minutosAtras: 120 }),
  ] });
  await abrirMenu(page, 'historico');
  await page.click('#estatisticas summary');
  const est = (await page.innerText('#estatisticas-corpo')).replace(/\s+/g, ' ');
  confere(est.includes('Duração média 20 min') && est.includes('Maior goleada Nós, 12 x 0') && est.includes('Maior sequência Nós, 2 vitórias seguidas'), 'estatísticas gerais: duração, goleada e sequência');
  confere(est.includes('Nós 2 de 3 (67%) Trucos 1 · Seis 0 · Noves 0 · Dozes 2') && est.includes('Eles 1 de 3 (33%) Trucos 0 · Seis 0 · Noves 1 · Dozes 1'), 'por dupla: vitórias e trucos, seis, noves e dozes: ' + est.slice(-110));
  await page.screenshot({ path: join(CAPTURAS, 'estatisticas.png') });
  const [arquivo] = await Promise.all([page.waitForEvent('download'), page.click('#exportar-backup')]);
  const caminho = join(CAPTURAS, 'backup.json');
  await arquivo.saveAs(caminho);
  const dados = JSON.parse(readFileSync(caminho, 'utf8'));
  confere(dados.app === 'placar-truco' && dados.historico.length === 3 && dados.duplas.join() === 'Zap FC', 'exportar: arquivo com 3 partidas e as duplas');
  const hist = () => page.evaluate(() => JSON.parse(localStorage.getItem('truco:historico')).map((p) => p.id).join());
  const aviso = async (trecho) => page.waitForFunction((t) => document.getElementById('aviso-backup').textContent.includes(t), trecho, { timeout: 5000 }).then(() => true, () => false);
  await page.setInputFiles('#arquivo-backup', caminho);
  confere(await aviso('todas já estavam aqui') && await hist() === 'p3,p2,p1', 'importar de novo não duplica');
  await page.evaluate(() => { Historico.remover('p2'); Historico.remover('p3'); Duplas.esquecer('Zap FC'); });
  dados.historico.push({ id: 'ruim', nomes: ['a'], placar: [1] }, { ...dados.historico[0], id: 'x', vencedor: 7 });
  writeFileSync(caminho, JSON.stringify(dados));
  await page.setInputFiles('#arquivo-backup', caminho);
  confere(await aviso('2 partidas novas') && await aviso('2 com erro') && await hist() === 'p3,p2,p1' && await page.evaluate(() => Duplas.lista.join()) === 'Zap FC', 'importar junta as que faltam, em ordem, e ignora as estragadas');
  await page.setInputFiles('#arquivo-backup', join(RAIZ, 'package.json'));
  confere(await aviso('não é um backup') && await hist() === 'p3,p2,p1', 'arquivo de outro tipo: avisa e não mexe em nada');
  semErros(erros);
  await ctx.close();
}

async function testarCores(browser, url) {
  const { ctx, page, erros } = await novaPagina(browser, url, { w: 375, h: 812 });
  const tom = (nome) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim().toLowerCase(), nome);
  const originais = [await tom('--nos'), await tom('--eles')];
  confere(originais.join() === '#f2b632,#5ab4ee', 'padrão: amarelo e azul');
  await abrirMenu(page);
  confere(await page.isHidden('#roda-caixa') && await page.isHidden('#cores-originais'), 'roda fechada e sem "Voltar" enquanto as cores são as originais');
  const buracos = await page.$$eval('.ajuste-texto', (e) => e.filter((x) => x.getBoundingClientRect().bottom - x.lastElementChild.getBoundingClientRect().bottom > 12 && x.parentElement.classList.contains('ajuste-coluna')).map((x) => x.textContent.trim()));
  confere(buracos.length === 0, 'sem espaço sobrando entre o texto e o controle nos ajustes' + buracos.join(' | '));
  await page.click('[data-cor="corNos"]');
  await page.locator('#roda').scrollIntoViewIfNeeded();
  const clicarNaRoda = async (graus, raio) => {
    const c = await page.locator('#roda').boundingBox();
    const a = (graus * Math.PI) / 180;
    await page.mouse.click(c.x + c.width / 2 + Math.sin(a) * raio * c.width / 2, c.y + c.height / 2 - Math.cos(a) * raio * c.height / 2);
  };
  await clicarNaRoda(120, 0.95);
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [r, g, b] = rgb(await tom('--nos'));
  confere(g > 240 && r < 40 && b < 40, `tocar no verde da roda pinta Nós de verde (${[r, g, b]})`);
  confere(await tom('--eles') === originais[1], 'a cor de Eles não muda');
  const pinoNoLugar = await page.evaluate(() => { const a = document.getElementById('roda').getBoundingClientRect(); const p = document.getElementById('roda-pino').getBoundingClientRect(); const g = Math.atan2(p.x + p.width / 2 - a.x - a.width / 2, a.y + a.height / 2 - p.y - p.height / 2) * 180 / Math.PI; return Math.round(g); });
  confere(Math.abs(pinoNoLugar - 120) <= 3, `o pino fica onde se tocou (${pinoNoLugar}°)`);
  await page.screenshot({ path: join(CAPTURAS, 'cores-roda.png') });
  await page.focus('#roda');
  const antes = await tom('--nos');
  await page.keyboard.press('ArrowRight');
  confere(await tom('--nos') !== antes && await page.getAttribute('#roda', 'aria-valuetext') === 'verde', 'setas do teclado também mudam a cor');
  const escolhida = await tom('--nos');
  await page.reload();
  confere(await tom('--nos') === escolhida, 'continua ao recarregar');
  confere(await page.evaluate(() => localStorage.getItem('truco:cores-css') === document.getElementById('cores-escolhidas').textContent), 'cor pronta para o início da página (não pisca)');

  // Cores parecidas
  await abrirMenu(page);
  await page.evaluate(() => { Ajustes.definir('corNos', '#ff2020'); Ajustes.definir('corEles', '#ff3030'); });
  confere((await page.textContent('#cores-aviso')).includes('parecidas'), 'avisa quando as duas cores são parecidas');
  await page.click('#cores-originais');
  confere(await tom('--nos') === originais[0] && await tom('--eles') === originais[1] && await page.textContent('#cores-aviso') === '', '"Voltar às cores originais"');
  await page.evaluate(() => Ajustes.definir('corEles', '#ff00ff'));
  await page.click('#restaurar-ajustes');
  confere(await tom('--eles') === originais[1], '"Restaurar padrões" também volta as cores');

  // Contraste de verdade, medido nas cores que chegam à tela, em volta da roda toda
  const piores = await page.evaluate(() => {
    const lum = (c) => { const v = c.map((x) => { const y = x / 255; return y <= 0.04045 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const ct = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const st = getComputedStyle(document.documentElement);
    const cor = (n) => { const h = st.getPropertyValue(n).trim(); return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); };
    const pior = { nome: 99, texto1: 99, botao: 99, ferro: 99 };
    for (const tema of ['escuro', 'claro']) {
      Ajustes.definir('tema', tema);
      for (let h = 0; h < 360; h += 15) for (const s of [1, 0.5, 0.05]) {
        Ajustes.definir('corNos', Cores.daRoda(h, s));
        pior.nome = Math.min(pior.nome, ct(cor('--nos-texto'), cor('--painel')));
        pior.texto1 = Math.min(pior.texto1, ct(cor('--texto'), cor('--nos-suave')));
        pior.botao = Math.min(pior.botao, ct(cor('--on-nos'), cor('--nos')));
        pior.ferro = Math.min(pior.ferro, ct(cor('--nos-ferro'), [13, 15, 14]));
      }
    }
    return Object.fromEntries(Object.entries(pior).map(([k, v]) => [k, +v.toFixed(2)]));
  });
  confere(Object.values(piores).every((v) => v >= 4.5), '144 cores nos dois temas: contraste mínimo de 4,5 em tudo ' + JSON.stringify(piores));
  semErros(erros);
  await ctx.close();
}

async function testarEscuro(browser, url) {
  const { ctx, page, erros } = await novaPagina(browser, url);
  const noEscuro = () => page.evaluate(() => document.documentElement.hasAttribute('data-ferro'));
  const visiveis = () => page.$$eval('.ponto', (e) => e.filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.valor).join());
  await definirPartida(page, [j(0, 9), j(0, 1), j(0, 1), j(1, 9), j(1, 1)]);
  confere(!await noEscuro(), '11 x 10: tela normal');
  await btn(page, 1, 1).click();
  confere(await noEscuro() && await page.locator('.cortina').count() === 1, '11 x 11: escurece com a abertura');
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(CAPTURAS, 'escuro-abertura.png') });
  await page.mouse.click(190, 700); // em cima de um botão: só fecha a abertura
  confere(await page.locator('.cortina').count() === 0 && await pontos(page) === '11x11', 'toque durante a abertura só a fecha, sem marcar ponto');
  confere(await visiveis() === '-1,1,-1,1', 'ficam só o −1 e o +1');
  confere(await page.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(0, 0, 0)' && await page.getAttribute('meta[name="theme-color"]', 'content') === '#000000', 'fundo e barra do celular pretos');
  await page.reload();
  confere(await noEscuro() && await page.locator('.cortina').count() === 0, 'ao recarregar continua escuro, sem repetir a abertura');
  await btn(page, 0, -1).click();
  confere(!await noEscuro() && (await visiveis()).split(',').length === 12, '−1 volta à tela normal, com todos os botões');
  await btn(page, 0, 1).click();
  await page.waitForFunction(() => !document.querySelector('.cortina'), null, { timeout: 5000 });
  confere(true, 'a abertura some sozinha');
  await btn(page, 0, 1).click();
  confere(!await noEscuro() && await page.isVisible('#vitoria') && await page.getAttribute('meta[name="theme-color"]', 'content') !== '#000000', 'na vitória a luz volta');
  await page.click('#vitoria-desfazer');
  confere(await noEscuro() && await page.locator('.cortina').count() === 0, 'desfazer a vitória volta ao escuro');
  // Tema claro no meio da mão: o placar segue preto e o menu explica; desligando, clareia
  const painel = () => page.$eval('.dupla', (e) => getComputedStyle(e).backgroundColor);
  await abrirMenu(page);
  await page.click('[data-tema="claro"]');
  confere(await painel() === 'rgb(3, 4, 3)' && await page.isVisible('.so-no-escuro'), 'tema claro durante a mão: placar preto e o menu explica por quê');
  await page.click('[data-ajuste="maoEscura"]');
  await page.click('#fechar-ajustes');
  confere(!await noEscuro() && (await visiveis()).split(',').length === 12 && (await page.$$eval('.selo', (e) => e[0].textContent)) === 'Mão de ferro', 'desligado nos ajustes: tela normal, só com o aviso');
  confere((await page.$eval('.dupla', (e) => getComputedStyle(e).backgroundImage)).includes('rgb(247, 246, 242)') && await page.locator('.so-no-escuro').evaluate((e) => getComputedStyle(e).display) === 'none', 'e o placar fica claro na hora, sem a explicação no menu');
  // Outro alvo
  await guardar(page, { 'truco:ajustes': { alvo: 15 } });
  await definirPartida(page, [j(0, 12), j(0, 1), j(0, 1), j(1, 12), j(1, 1), j(1, 1)], { alvo: 15 });
  confere(await noEscuro(), 'com alvo 15, escurece no 14 x 14');
  semErros(erros);
  await ctx.close();

  // Celular com "reduzir movimento": a abertura aparece parada e o número não pulsa
  const calmo = await novaPagina(browser, url);
  await calmo.page.emulateMedia({ reducedMotion: 'reduce' });
  await definirPartida(calmo.page, [j(0, 9), j(0, 1), j(0, 1), j(1, 9), j(1, 1)]);
  await btn(calmo.page, 1, 1).click();
  await calmo.page.waitForTimeout(300);
  const parado = await calmo.page.evaluate(() => [getComputedStyle(document.querySelector('.cortina')).opacity, getComputedStyle(document.querySelector('.pontos')).animationName].join());
  confere(parado === '1,none', `"reduzir movimento": abertura visível e sem animação (${parado})`);
  await calmo.ctx.close();

  // Telas
  for (const [w, h, nome, tema, frente] of [[390, 844, 'retrato', 'escuro', false], [844, 390, 'paisagem', 'escuro', false], [320, 568, 'retrato-320', 'claro', true]]) {
    const n = await novaPagina(browser, url, { w, h });
    await guardar(n.page, { 'truco:ajustes': { tema, frente, cartas: true }, 'truco:nomes': ['Os Patos', 'Zap FC'] });
    await definirPartida(n.page, [j(0, 9), j(0, 1), j(0, 1), j(1, 9), j(1, 1), j(1, 1)]);
    const fora = await n.page.$$eval('.pontos, .ponto, .nome, .selo, .cartas', (e) => e.map((x) => x.getBoundingClientRect()).filter((r) => r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)).length);
    const alvo = await n.page.$$eval('.ponto', (e) => Math.min(...e.map((x) => x.getBoundingClientRect()).filter((r) => r.width).map((r) => Math.min(r.width, r.height))));
    confere(fora === 0 && alvo >= 48, `${nome}, tema ${tema}: tudo na tela, botões com ${Math.round(alvo)}px`);
    await n.page.screenshot({ path: join(CAPTURAS, `escuro-${nome}.png`) });
    await n.ctx.close();
  }
}

async function testarAcessibilidade(browser, url) {
  const { ctx, page } = await novaPagina(browser, url);
  await somProntos(page);
  await page.keyboard.press('Tab');
  const total = await page.$$eval('button:not([disabled])', (bs) => bs.filter((b) => b.offsetParent !== null).length);
  const semAnel = new Set(); const vistos = new Set();
  for (let i = 0; i < total + 2; i++) {
    const info = await page.evaluate(() => {
      const e = document.activeElement; if (!e || e.tagName !== 'BUTTON') return null;
      const s = getComputedStyle(e);
      return { id: e.id || e.className + (e.dataset.valor || e.dataset.som || '') + (e.closest('[data-dupla]')?.dataset.dupla || ''), ok: s.outlineStyle === 'solid' && s.outlineWidth === '3px' && s.outlineOffset === '2px' };
    });
    if (info) { vistos.add(info.id); if (!info.ok) semAnel.add(info.id); }
    await page.keyboard.press('Tab');
  }
  confere(vistos.size >= total && semAnel.size === 0, `anel de foco em ${vistos.size}/${total} botões`);
  const emoji = await page.evaluate(() => (document.body.innerText.match(/\p{Extended_Pictographic}/gu) || []).join(''));
  confere(emoji === '', 'nenhum emoji na interface');
  const rotulos = await page.$$eval('.dupla[data-dupla="0"] .ponto', (bs) => bs.map((b) => b.getAttribute('aria-label')).join('|'));
  confere(rotulos === 'Tirar 1 de Nós|Marcar 1 para Nós|Marcar 3 para Nós|Marcar 6 para Nós|Marcar 9 para Nós|Marcar 12 para Nós', 'aria-label dos botões de ponto');
  await ctx.close();
}

async function testarOffline() {
  const servidor = await servir(); // próprio: este teste desliga o servidor
  const url = `http://127.0.0.1:${servidor.address().port}/`;
  const perfil = join(tmpdir(), 'placar-truco-teste-' + process.pid);
  rmSync(perfil, { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(perfil, { channel: CANAL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  confere(await page.evaluate(() => !!navigator.serviceWorker.controller), 'service worker controla a página');
  const cache = await page.evaluate(async () => { const n = await caches.keys(); return { n, q: (await (await caches.open(n[0])).keys()).length }; });
  confere(cache.n.join() === 'placar-truco-' + VERSAO_SW && cache.q === ARQUIVOS_SW.length, `cache ${cache.n.join()} com ${cache.q} de ${ARQUIVOS_SW.length} arquivos`);
  const cdp = await ctx.newCDPSession(page);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  confere(installabilityErrors.length === 0, 'instalável (sem erros do navegador)' + (installabilityErrors.length ? ': ' + JSON.stringify(installabilityErrors) : ''));
  for (const v of [6, 3, 1]) await btn(page, 0, v).click();
  servidor.closeAllConnections();
  await new Promise((r) => servidor.close(r));
  await ctx.setOffline(true);
  await page.reload();
  confere(await pontos(page) === '10x0', 'servidor desligado: app abre com o placar salvo');
  await somProntos(page).then(() => confere(true, 'sons carregam do cache'), () => confere(false, 'sons carregam do cache'));
  confere(await page.$eval('.pontos', (e) => getComputedStyle(e).fontFamily.startsWith('"Barlow Condensed"')) && await page.evaluate(() => document.fonts.check('800 20px "Barlow Condensed"')), 'fontes carregam do cache');
  await btn(page, 0, 3).click();
  confere(await page.isVisible('#vitoria'), 'offline: 13 encerra a partida');
  await ctx.close();
  rmSync(perfil, { recursive: true, force: true });
}

// ---------- Execução ----------
const GRUPOS = {
  placar: testarPlacar, layout: testarLayout, 'histórico': testarHistorico, sons: testarSons, ajustes: testarAjustes,
  partida: testarPartida, 'avisos e frente a frente': testarFrente, 'vitória': testarVitoria, 'gravação': testarGravacao,
  cores: testarCores, 'mão no escuro': testarEscuro, duplas: testarDuplas, 'estatísticas e backup': testarBackup,
  'app nativo (simulado)': testarNativo, acessibilidade: testarAcessibilidade, 'offline e instalação': testarOffline,
};
const EM_PARALELO = 5; // mais que isso não acelera e pode pesar no PC
const escolhidos = process.argv.slice(2); // npm test -- placar sons: só esses grupos
const fila = Object.entries(GRUPOS).filter(([nome]) => !escolhidos.length || escolhidos.some((e) => nome.startsWith(e)));

const servidor = await servir();
const url = `http://127.0.0.1:${servidor.address().port}/`;
console.log(`Servindo ${RAIZ} em ${url} | navegador: ${CANAL}\n`);
// Microfone de mentira (um bipe), sem pedir permissão: para testar a gravação
const browser = await chromium.launch({ channel: CANAL, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
async function trabalhar() {
  while (fila.length) {
    const [nome, testar] = fila.shift();
    const linhas = [];
    await contexto.run({ nome, linhas }, async () => {
      try { await testar(browser, url); } catch (e) { confere(false, `erro inesperado: ${e.message}`); }
    });
    console.log(linhas.join('\n'));
  }
}
await Promise.all(Array.from({ length: EM_PARALELO }, trabalhar));
await browser.close();
servidor.close();
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo');
process.exit(falhas ? 1 : 0);
