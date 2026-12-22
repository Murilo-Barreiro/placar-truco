// Copia para www/ só os arquivos que o app usa, para o Capacitor empacotar.
// O site continua sendo servido da raiz do projeto, sem build; www/ é gerada.
// Uso: npm run web   (ou npm run android, que copia e sincroniza o projeto Android)
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const destino = join(raiz, 'www');

const ARQUIVOS = [
  'index.html',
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
  'assets/fonts',
  'assets/sounds',
  'assets/icons',
];

rmSync(destino, { recursive: true, force: true });
mkdirSync(destino);
for (const item of ARQUIVOS) {
  cpSync(join(raiz, item), join(destino, item), { recursive: true });
}
console.log(`www/ atualizada (${ARQUIVOS.length} itens)`);
