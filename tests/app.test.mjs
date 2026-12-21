// Testes de ponta a ponta do Placar de Truco, num navegador de verdade.
//
// Uso (na raiz do projeto):   npm test
// Requer: Node.js e o Microsoft Edge instalado (o playwright-core usa o Edge do sistema,
// sem baixar navegador). Para usar o Chrome: NAVEGADOR=chrome npm test
//
// Sobe um servidor local próprio (sem cache), roda os grupos de verificação e termina
// com código 1 se alguma falhar. Capturas de tela vão para tests/capturas/ (fora do Git).
import http from 'node:http';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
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
let grupo = '';
function confere(cond, msg) {
  console.log(`${cond ? 'OK   ' : 'FALHA'} [${grupo}] ${msg}`);
  if (!cond) falhas++;
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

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

async function novaPagina(browser, url, { w = 390, h = 844, antes } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  if (antes) await ctx.addInitScript(antes);
  const page = await ctx.newPage();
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
  grupo = 'placar';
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
  grupo = 'layout';
  for (const [w, h, nome] of [[390, 844, 'retrato'], [844, 390, 'paisagem'], [320, 568, 'retrato-320']]) {
    const { ctx, page } = await novaPagina(browser, url, { w, h });
    for (const [a, b, jog] of [[0, 9, [j(1, 9)]], [13, 16, [j(0, 9), j(0, 1), j(1, 6), j(1, 6), j(1, 3), j(1, 1), j(0, 3)]], [23, 11, [j(0, 9), j(0, 1), j(0, 1), j(1, 9), j(1, 1), j(1, 1), j(0, 12)]]]) {
      await definirPartida(page, jog);
      await page.evaluate(() => { document.getElementById('vitoria').hidden = true; });
      const ok = await page.evaluate(() => [...document.querySelectorAll('.pontos')].every((e) => {
        const r = e.getBoundingClientRect(), w = e.parentElement.getBoundingClientRect();
        return r.left >= w.left - 1 && r.right <= w.right + 1 && r.top >= w.top - 1 && r.bottom <= w.bottom + 1;
      }) && document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.barra button')].every((b) => b.getBoundingClientRect().right <= innerWidth + 0.5));
      confere(ok && await pontos(page) === `${a}x${b}`, `${nome} ${a} x ${b}: números e barra cabem, sem rolagem`);
    }
    // Botão de ajustes no canto superior esquerdo, sem cobrir o nome (mesmo longo)
    await page.evaluate(() => localStorage.setItem('truco:nomes', JSON.stringify(['Os Patos de Ribeirão', 'Eles'])));
    await definirPartida(page, []);
    const pos = await page.evaluate(() => {
      const b = document.getElementById('abrir-ajustes').getBoundingClientRect();
      const n = document.getElementById('nome-0').getBoundingClientRect();
      const p = document.querySelector('.dupla').getBoundingClientRect();
      const cruza = !(b.right <= n.left || n.right <= b.left || b.bottom <= n.top || n.bottom <= b.top);
      return { cruza, canto: b.left >= p.left && b.top >= p.top && b.left < p.left + 12 && b.top < p.top + 12, barra: document.querySelectorAll('.barra button').length };
    });
    confere(pos.canto && !pos.cruza, `${nome}: ajustes no canto superior esquerdo, sem cobrir um nome longo`);
    confere(pos.barra === 4, `${nome}: barra de baixo com 4 botões (sons, 2 fixados, nova partida)`);
    await page.screenshot({ path: join(CAPTURAS, `layout-${nome}.png`) });
    await page.evaluate(() => localStorage.removeItem('truco:nomes'));
    await definirPartida(page, [j(0, 9), j(0, 3)]);
    await page.waitForTimeout(350);
    const cartao = await page.evaluate(() => { const c = document.querySelector('.cartao').getBoundingClientRect(), v = document.getElementById('vitoria').getBoundingClientRect(); return c.top >= v.top && c.bottom <= v.bottom; });
    confere(cartao, `${nome}: cartão de vitória cabe`);
    await ctx.close();
  }
}

async function testarSons(browser, url) {
  grupo = 'sons';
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
  await page.mouse.click(190, 150);
  confere(await page.isHidden('#painel-sons') && await pontos(page) === '0x0', 'tocar fora fecha o menu sem marcar ponto');
  confere(erros.length === 0, 'sem erros no console' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await ctx.close();
}

async function testarAjustes(browser, url) {
  grupo = 'ajustes';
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
  grupo = 'app nativo (simulado)';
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
  await ctx.close();
}

async function testarAcessibilidade(browser, url) {
  grupo = 'acessibilidade';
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

async function testarOffline(browser, servidor, url) {
  grupo = 'offline e instalação';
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
const servidor = await servir();
const url = `http://127.0.0.1:${servidor.address().port}/`;
console.log(`Servindo ${RAIZ} em ${url} | navegador: ${CANAL}\n`);
const browser = await chromium.launch({ channel: CANAL });
try {
  await testarPlacar(browser, url);
  await testarLayout(browser, url);
  await testarSons(browser, url);
  await testarAjustes(browser, url);
  await testarNativo(browser, url);
  await testarAcessibilidade(browser, url);
  await browser.close();
  await testarOffline(browser, servidor, url); // por último: derruba o servidor
} catch (e) {
  falhas++;
  console.log(`FALHA [${grupo}] erro inesperado: ${e.message}`);
  await browser.close().catch(() => {});
  servidor.close();
}
await espera(100);
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo');
process.exit(falhas ? 1 : 0);
