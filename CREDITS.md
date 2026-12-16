# Créditos e licenças

## Sons (`assets/sounds/`)

Gravações reais do [Freesound](https://freesound.org), todas com licença
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.pt-br) (domínio público: pode
usar, mudar e distribuir, inclusive comercialmente, sem pedir permissão nem dar crédito; o
crédito abaixo é cortesia). Licença conferida na página de cada som em dezembro de 2026.

| Arquivo | Som original | Autor | Edição feita aqui |
|---|---|---|---|
| `espada.mp3` | [Sword draw unsheathe](https://freesound.org/people/SamsterBirdies/sounds/581594/) | SamsterBirdies | Silêncios cortados (1,5 s) |
| `sirene.mp3` | [police siren.wav](https://freesound.org/people/vlammenos/sounds/52906/) | vlammenos | Primeiros 7,5 s, com o som sumindo no fim |
| `telefone.mp3` | [Telephone Ring (old German W48)](https://freesound.org/people/meisterleise/sounds/332073/) | meisterleise | O toque gravado repetido 3 vezes, com pausas (8,2 s) |
| `trombone.mp3` | [wah wah sad trombone.wav](https://freesound.org/people/kirbydx/sounds/175409/) | kirbydx | Silêncios cortados (4,7 s) |
| `tambor.mp3` | [drumroll.wav](https://freesound.org/people/adriann/sounds/191718/) | adriann | Silêncios cortados (6 s, crescendo com prato no fim) |
| `buzina.mp3` | [Wrong Answer](https://freesound.org/people/-Andreas/sounds/648462/) | -Andreas | Silêncios cortados (1,1 s) |
| `tensao.mp3` | [Dun Dun Duuun v.01](https://freesound.org/people/divenorth/sounds/215558/) | divenorth | Silêncios cortados (4,7 s) |

Em todos: mixados para mono, volume igualado entre os sons (pico máximo de -1 dBFS) e
codificados em MP3 de 128 kbps a partir da prévia em alta qualidade do Freesound.

### Trocar ou acrescentar sons

Substitua o arquivo **mantendo o nome** (ou acrescente um novo, veja o README). Use MP3 (o
Safari do iOS não toca `.ogg`), mono, curto. No Freesound, filtre por licença
"Creative Commons 0". Depois, atualize a tabela acima e aumente `VERSAO` no `sw.js`.

As versões sintéticas antigas (geradas por código) podem ser recriadas com
`python tools/gerar_sons.py`, que grava em `tools/sinteticos/`.

## Ícones (`assets/icons/`)

Desenhados por código em `tools/gerar_icones.py` (Pillow), também dedicados ao
domínio público (CC0 1.0). Os caracteres "4" e "♣" foram desenhados com as fontes
do sistema (Segoe UI) no momento da geração.

## Fontes (`assets/fonts/`)

| Família | Pesos | Autor | Licença |
|---|---|---|---|
| Barlow Condensed | 600, 700, 800 | Jeremy Tribby | [SIL Open Font License 1.1](https://openfontlicense.org) |
| Atkinson Hyperlegible | 400, 700 | Braille Institute | [SIL Open Font License 1.1](https://openfontlicense.org) |

Arquivos `.woff2` obtidos via [Fontsource](https://fontsource.org). Barlow Condensed é
usada nos números (placar, botões de ponto, vitória) e Atkinson Hyperlegible no texto.

## Bibliotecas do app Android

Vão dentro do app publicado no Google Play (o site não usa nenhuma delas).

| Biblioteca | Versão | Licença |
|---|---|---|
| [Capacitor](https://capacitorjs.com) (`@capacitor/core`, `@capacitor/android`) | 8.6.3 | MIT |
| `@capacitor/haptics` | 8.0.2 | MIT |
| `@capacitor-community/keep-awake` | 8.0.1 | MIT |

O projeto Android também usa bibliotecas AndroidX do Google (Apache 2.0), trazidas pelo Capacitor.
