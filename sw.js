'use strict';

// Versionamento do cache: ao publicar qualquer mudança nos arquivos abaixo,
// aumente VERSAO. O navegador instala o novo service worker, baixa tudo de novo
// e apaga o cache antigo; a nova versão aparece na próxima vez que o app abrir.
const VERSAO = 'v14';
const PREFIXO = 'placar-truco-';
const CACHE = PREFIXO + VERSAO;

// Tudo o que o app precisa para funcionar 100% offline.
// './' é a página inicial (index.html); não listamos "index.html" porque alguns
// servidores (ex.: `npx serve`) redirecionam esse endereço para '/'.
const ARQUIVOS = [
  './',
  'tokens.css',
  'styles.css',
  'paineis.js',
  'ajustes.js',
  'cores.js',
  'compartilhar.js',
  'duplas.js',
  'historico.js',
  'app.js',
  'sounds.js',
  'meus-sons.js',
  'manifest.webmanifest',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-192.png',
  'assets/icons/icon-maskable-512.png',
  'assets/icons/apple-touch-icon.png',
  'assets/icons/favicon-32.png',
  'assets/sounds/espada.mp3',
  'assets/sounds/sirene.mp3',
  'assets/sounds/telefone.mp3',
  'assets/sounds/trombone.mp3',
  'assets/sounds/tambor.mp3',
  'assets/sounds/buzina.mp3',
  'assets/sounds/tensao.mp3',
  'assets/fonts/BarlowCondensed-600.woff2',
  'assets/fonts/BarlowCondensed-700.woff2',
  'assets/fonts/BarlowCondensed-800.woff2',
  'assets/fonts/AtkinsonHyperlegible-400.woff2',
  'assets/fonts/AtkinsonHyperlegible-700.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // cache: 'reload' evita pegar arquivos velhos do cache HTTP do navegador
      .then((cache) => cache.addAll(ARQUIVOS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(
        nomes.filter((n) => n.startsWith(PREFIXO) && n !== CACHE).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

// Estratégia "cache primeiro": tudo vem do cache (rápido e offline). Só vai à
// rede o que não estiver no cache. Navegações (abrir o app por qualquer
// endereço dentro do escopo) recebem a página inicial do cache.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./').then((pagina) => pagina || fetch(req))
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((resp) => resp || fetch(req))
  );
});
