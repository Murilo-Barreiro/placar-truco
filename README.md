# Placar de Truco

Placar de truco paulista para usar na mesa: duas duplas, botões **+1, +3, +6, +9 e +12**,
desfazer, tela de vitória e dois botões de efeito sonoro ("Espada" e "Sirene de polícia").
É um PWA em HTML, CSS e JS puros, sem build e sem dependências. Depois da primeira
visita, funciona 100% offline. O mesmo código também vira o app Android do Google Play,
empacotado com o Capacitor (veja "App Android").

## Como funciona

- A partida termina quando uma dupla chega aos **pontos para vencer** (12 por padrão, de 3 a 30
  nos ajustes) ou mais. O placar mostra o valor real, sem teto: 10 + 3 = **13**, 10 + 6 = **16**.
- **−1** em cada dupla corrige o placar (um ponto por toque, nunca abaixo de 0). Fica na
  linha do +1 e entra na lista de jogadas como `valor: -1`.
- Na tela de vitória, **Desfazer última jogada** reabre a partida (corrige um toque errado
  que encerrou o jogo).
- Toque no **nome da dupla** para editar. Os nomes ficam salvos no aparelho.
- A partida em andamento é salva sozinha (`localStorage`). Se a página recarregar ou
  fechar, ela continua de onde parou. Isso não é histórico: só a partida atual fica guardada.
- Com a partida em andamento, a tela fica sempre ligada (Screen Wake Lock, quando o
  navegador suporta) e os botões de ponto vibram de leve (Android). Os dois podem ser
  desligados nos ajustes.
- **Avisos:** a 1 ponto de vencer aparece "Mão de onze"; com as duas duplas assim, "Mão de ferro".
- **Placar da noite:** no canto de cada painel, as vitórias de hoje entre as duas duplas (a noite
  vira às 6h da manhã). Numa **série** (melhor de 3 ou de 5), o canto mostra bolinhas.
- **Vitória:** avisa capote (o outro lado zerado) e virada (esteve perdendo por metade dos pontos
  ou mais). "Compartilhar" manda uma imagem do resultado; onde não há essa opção, baixa a imagem.
  Dá para escolher um som que toca sozinho no fim da partida.
- **Histórico**: cada partida terminada entra no histórico (só no aparelho, `truco:historico`) com
  data, duração, nomes, placar, vencedor e as jogadas; se a vitória for desfeita, ela sai. A aba tem
  também **estatísticas** e **backup** (exportar e importar um arquivo, que junta sem duplicar).
  Continua guardado ao fechar o app. Atenção: no Safari do iPhone **sem instalar o app**, o navegador
  pode apagar os dados de um site que ficou 7 dias sem ser aberto; instalado na tela inicial, não.
- **Duplas:** os nomes usados viram sugestão ao editar um nome. O sorteio divide quatro jogadores em
  duplas e diz quem começa dando as cartas.
- **Sons gravados:** no menu de sons, "Gravar um som" ou "Usar um arquivo" (até 15 s cada, 12 no
  total). Ficam no IndexedDB do aparelho e não entram no backup.
- **Mão de ferro no escuro:** com as duas duplas a 1 ponto, a tela escurece e ficam só o −1 e o +1
  (nessa mão não se pede truco). Vem ligado; dá para desligar no menu.
- **Cores das duplas:** uma roda de cor para cada dupla em Ajustes. O app calcula os outros tons para
  o texto continuar legível nos dois temas. "Voltar às cores originais" traz o amarelo e o azul.
- **Opcionais** (desligados por padrão): **frente a frente** (com o celular em pé, Eles fica em cima
  e virado para o outro lado da mesa) e **quem dá as cartas** (passa a cada mão marcada; tocar na
  marca também passa).
- No app Android, compartilhar, gravar e backup ficam escondidos: precisam de plugins do Capacitor.
- **Menu** (ícone de três linhas, no canto superior esquerdo), aba **Ajustes**: barra lateral flutuante com
  pontos para vencer, série, tema (Automático, Escuro ou Claro), volume dos efeitos, vibração, tela
  ligada e "Restaurar padrões". Ficam salvos no aparelho (`truco:ajustes`). Mudar os pontos
  para vencer vale também para a partida em andamento: se baixar para menos do que uma dupla
  já tem, a partida termina na hora (e o Desfazer da vitória continua valendo); se as duas
  passarem do novo alvo empatadas, o próximo ponto decide.
- Sons: toque para tocar e toque de novo para parar. Marcar pontos não faz som.
  O botão de alto-falante na barra abre o menu com todos os sons (Espada, Sirene de polícia,
  Telefone tocando, Trombone triste, Rufar de tambor, Buzina de erro e Tensão). No menu, o alfinete escolhe os até 2 sons que ficam
  na barra (padrão: Espada e Sirene); ao fixar um terceiro, sai o fixado há mais tempo. A
  escolha fica salva no aparelho (`truco:sons-fixos`).

## Rodar localmente

Na pasta do projeto:

```
python tools/servidor-dev.py
```

Abra `http://localhost:8800`. Esse servidor manda o navegador não guardar cache, e em
`localhost` o app **não** registra o service worker, então cada mudança aparece ao recarregar
a página. Para testar o modo offline (service worker ligado), abra `http://127.0.0.1:8800`.

Qualquer servidor estático também serve (`npx serve`, `python -m http.server 8000`), mas aí o
cache do navegador pode mostrar arquivos antigos durante o desenvolvimento.

> Se você abrir pelo IP do computador no celular (ex.: `http://192.168.0.10:8000`),
> o app funciona, mas sem offline nem tela ligada: fora de `localhost`, esses recursos
> exigem HTTPS. Para testar no celular de verdade, publique (veja abaixo).

## Publicar de graça (HTTPS)

O service worker só funciona em HTTPS. As duas opções abaixo já fornecem HTTPS.
Os caminhos do app são relativos, então ele funciona tanto na raiz do domínio quanto
numa subpasta.

**GitHub Pages**
1. Crie um repositório no GitHub e envie todos os arquivos desta pasta.
2. No repositório, abra **Settings → Pages**. Em *Source*, escolha **Deploy from a branch**,
   branch `main`, pasta `/ (root)`, e salve.
3. Em um ou dois minutos, o app estará em `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.

**Netlify**
1. Abra <https://app.netlify.com/drop> (é preciso uma conta gratuita).
2. Arraste a pasta do projeto para a página. O Netlify gera um endereço `https://...netlify.app`.

### Publicar uma atualização

Depois de mudar qualquer arquivo, aumente a versão no topo do `sw.js`
(`const VERSAO = 'v1'` → `'v2'`) antes de publicar. Sem isso, quem já instalou continua
vendo a versão antiga em cache. Com a versão nova, o app se atualiza sozinho em
segundo plano e a mudança aparece na próxima vez que ele for aberto.

## Instalar no celular

Abra o endereço publicado uma vez **com internet**, para o app baixar tudo para o modo offline.

- **Android (Chrome):** menu **⋮ → Instalar app** (ou *Adicionar à tela inicial*).
- **iPhone/iPad (Safari):** botão **Compartilhar → Adicionar à Tela de Início**.

Depois disso, o ícone "Truco" abre o app em tela cheia, também sem internet.

## App Android (Google Play)

O app da loja é o mesmo site, empacotado com o [Capacitor](https://capacitorjs.com):
os arquivos vão **dentro** do app (funciona offline desde a instalação e não pede
permissão de internet). Só muda o seguinte, no `app.js`, quando existe `window.Capacitor`:
a vibração e a tela ligada usam plugins nativos (`@capacitor/haptics` e
`@capacitor-community/keep-awake`), e o service worker não é registrado.

- ID do app: `br.app.placardetruco` (permanente depois do primeiro envio ao Play).
- Material da loja (textos, imagens e respostas dos formulários): pasta `loja/`, começando por
  `loja/google-play.md`.
- Política de privacidade: `privacidade.html` (publique junto com o site).

### Ferramentas (já instaladas neste PC, sem administrador)

- JDK 21: `%USERPROFILE%\Android\jdk-21` (o Gradle acha pelo `org.gradle.java.home`
  em `%USERPROFILE%\.gradle\gradle.properties`).
- Android SDK: `%USERPROFILE%\Android\sdk` (apontado em `android/local.properties`).
- Node.js e `npm install` na raiz do projeto (instala o Capacitor).

### Atualizar o app depois de mudar o site

```
npm run android
```

Isso copia os arquivos do site para `www/` (`tools/copiar-web.mjs`) e de lá para o projeto Android.
Se acrescentar um arquivo novo ao site, inclua-o também em `tools/copiar-web.mjs`.

### Testar no celular (APK de teste)

1. No celular: **Configurações → Sobre o telefone →** toque 7 vezes em **Número da versão**; depois
   **Opções do desenvolvedor → Depuração USB** ligada. Conecte o cabo e aceite o aviso no celular.
2. No PC, dentro de `android/`:

```
.\gradlew.bat installDebug
```

### Criar a chave de upload (uma vez só)

O Google Play assina o app com uma chave dele ("Assinatura de apps do Google Play"); você só
precisa de uma **chave de upload** para provar que o envio é seu. Rode no PowerShell (ele pergunta
as senhas e o seu nome; escolha senhas fortes e anote):

```
& "$env:USERPROFILE\Android\jdk-21\bin\keytool.exe" -genkeypair -v -keystore "$env:USERPROFILE\Documents\chave-upload-truco.jks" -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

Depois copie `android/keystore.properties.exemplo` para `android/keystore.properties` e preencha as
senhas. **Guarde o `.jks` e as senhas fora do projeto e com cópia de segurança.** Os dois estão
no `.gitignore` e nunca devem ir para o Git.

### Gerar o pacote para a loja (`.aab`)

1. Aumente `versionCode` (e, se quiser, `versionName`) em `android/app/build.gradle`.
   O Play não aceita dois envios com o mesmo `versionCode`.
2. Rode:

```
npm run android
```

```
cd android; .\gradlew.bat bundleRelease
```

3. O arquivo sai em `android/app/build/outputs/bundle/release/app-release.aab`. É ele que vai para o
   Play Console.

### Ícones e abertura

`python tools/gerar_icones.py` gera os ícones do site, os do Android (adaptável, redondo e legado),
as imagens de abertura e `loja/icone-play-512.png`.

## Adicionar mais sons

1. Coloque o arquivo em `assets/sounds/` (MP3, curto).
2. Desenhe um ícone SVG no estilo do design system (grade 24×24, só traço,
   `stroke="currentColor"`, `stroke-width="2.2"`, pontas arredondadas; veja `design/icones/`).
   Nada de emoji. Em `sounds.js`, acrescente o markup em `ICONES`, com
   `class="icone" viewBox="0 0 24 24" aria-hidden="true"`.
3. Em `sounds.js`, inclua um item na lista `SONS`:
   `{ id: 'buzina', nome: 'Buzina', icone: 'buzina', arquivo: 'assets/sounds/buzina.mp3' }`
4. Em `sw.js`, inclua o caminho em `ARQUIVOS` e aumente `VERSAO`.
5. Registre a fonte e a licença em `CREDITS.md`.
6. Para o app Android: `npm run android` e gere um novo pacote.

## Estrutura

```
index.html             página única
tokens.css             tokens do design system (cores dos temas, espaços, raios, fontes);
                       gerado de design/tokens.json, não edite à mão
styles.css             visual dos componentes, só com variáveis de tokens.css
paineis.js             abrir/fechar dos painéis flutuantes (menu de sons e ajustes)
ajustes.js             ajustes salvos no aparelho, tema e o menu lateral (abas)
historico.js           histórico, placar da noite, série, estatísticas, backup e a aba Histórico
cores.js               roda de cor e os tons calculados de cada dupla
compartilhar.js        imagem do resultado e downloads
duplas.js              duplas salvas, sorteio e a aba Duplas
meus-sons.js           gravação de sons (microfone ou arquivo), guardados no IndexedDB
app.js                 estado da partida, placar, desfazer, nomes, tela ligada
sounds.js              lista de sons, sons fixados, volume e reprodução (Web Audio)
sw.js                  service worker: cache para uso offline, com versão
manifest.webmanifest   dados de instalação do PWA
assets/icons/          ícones (normal, maskable e apple-touch-icon)
assets/sounds/         espada.mp3, sirene.mp3
assets/fonts/          Barlow Condensed e Atkinson Hyperlegible (woff2, para uso offline)
design/                design system de referência: guia visual, tokens, CSS dos
                       componentes, ícones e prints (não é carregado pelo app)
tools/                 scripts que geraram os ícones e os sons, cópia do site para o app
                       Android e o gráfico de destaque da loja (não fazem parte do app)
privacidade.html       política de privacidade (link exigido pelo Google Play)
package.json           Capacitor e plugins (só para o app Android)
capacitor.config.json  configuração do app Android (ID, nome, barras do sistema)
android/               projeto Android gerado pelo Capacitor
loja/                  material do Google Play: textos, ícone, destaque e capturas
tests/                 testes de ponta a ponta (npm test)
CREDITS.md             origem e licença dos sons, ícones e fontes
```

A partida fica salva em `localStorage` na chave `truco:partida`, como uma lista de jogadas
(`{ dupla, valor, horario }`). O placar é sempre calculado a partir dessa lista. Essa mesma
lista será a base do histórico na versão 2.

## Testes

Testes de ponta a ponta num navegador de verdade, em `tests/app.test.mjs`. Na raiz do projeto:

```
npm install
```

```
npm test
```

Usam o Microsoft Edge instalado no PC (o `playwright-core` não baixa navegador; para usar o
Chrome: `$env:NAVEGADOR="chrome"; npm test`). O próprio teste sobe um servidor local e roda os
grupos ao mesmo tempo, em menos de 1 minuto (`npm test -- placar sons` roda só esses):

- **placar:** 10 + 3 = 13 e 10 + 6 = 16 encerram, desfazer na vitória, −1, nomes, nova partida,
  salvamento ao recarregar;
- **layout:** placares de 0 a 23 cabem em retrato, paisagem e 320 px, junto com a barra e a vitória;
- **sons:** todos decodificam, tocam e param, menu de sons, fixar (sai o mais antigo), fechar sem
  marcar ponto;
- **ajustes:** pontos para vencer, tema claro/automático, volume, vibração, restaurar padrões;
- **recursos da partida:** mão de onze, placar da noite, série, quem dá as cartas, frente a frente, cores, mão no escuro;
- **vitória, gravação, duplas, estatísticas e backup;**
- **app nativo (simulado):** vibração e tela ligada pelos plugins, sem service worker;
- **acessibilidade:** anel de foco, nenhum emoji, `aria-label` dos botões;
- **offline e instalação:** service worker com todos os arquivos, instalável, e o app abrindo
  com o servidor **desligado**.

Capturas de tela ficam em `tests/capturas/` (fora do Git). Rode antes de cada `git push`.

## Compatibilidade

- **Vibração:** não existe no iPhone (o Safari não implementa `navigator.vibrate`). Lá, o
  toque simplesmente não vibra.
- **Tela sempre ligada:** Chrome/Android e Safari 16.4+. Em versões antigas do iOS, ela pode
  não funcionar no app instalado na tela inicial. Sem suporte, o app segue normalmente.
- **Som no iPhone:** o primeiro toque em qualquer lugar da tela libera o áudio (exigência do
  iOS). No iOS 17+, os sons tocam mesmo com a chave de silencioso ligada.
