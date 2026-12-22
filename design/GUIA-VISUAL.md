Placar de Truco é um app de mesa: o celular fica deitado entre as cartas e as pessoas leem o placar de longe, tocam rápido e de qualquer lado. Tudo aqui serve a isso: números enormes, alvos de toque grandes, poucas palavras e escuro por padrão para não ofuscar ninguém no bar.

## Princípios

- **O número manda.** O placar é a maior coisa da tela e não divide atenção com nada. Decoração nunca passa na frente dele.
- **Duas duplas, duas cores.** Âmbar é sempre Nós (`nos`), azul é sempre Eles (`eles`). Azul × âmbar foi escolhido por ser seguro para daltonismo; não troque por verde × vermelho.
- **Leitura de longe, toque de perto.** Nenhum alvo abaixo de `alvo-min` (48px). Rótulos curtos, sem frases.
- **Escuro é o tema principal.** `escuro` é o primeiro tema e o padrão do app; `claro` existe para mesas ao ar livre e para as telas futuras. Todo componente funciona nos dois.

## Voz e texto

- Português do Brasil, coloquial de mesa de truco. Frases curtas, sem ponto de exclamação.
- Caixa de frase: "Nova partida", "Desfazer última jogada", "Sirene de polícia". Nunca TUDO EM MAIÚSCULAS.
- Nomes de dupla padrão: "Nós" e "Eles". O usuário pode trocar (até 24 caracteres).
- Os valores dos botões são sinal + número (`+3`). Abaixo, o nome da jogada em minúsculas: truco (+3), seis (+6), nove (+9), doze (+12). O +1 não leva legenda.
- O botão de correção é `−1`, com o sinal de menos tipográfico (U+2212), nunca o hífen. Não leva legenda.
- Confirmações dizem a consequência: "Começar uma nova partida? O placar atual será zerado."
- Resultado final no formato `Nós 13 x 8 Eles`, com o número de quem venceu em `nos-texto`/`eles-texto`.
- Sem emoji na interface. Use os ícones de `assets/Icones`.

## Cor

- Superfícies em camadas, do mais fundo ao mais alto: `fundo` (página e barra) → `painel` (painel da dupla, cartão) → `elevado` (botões neutros) → `pressionado` (estado ativo). O tom é um preto levemente esverdeado, de feltro de mesa.
- `linha` é só um filete de 1px entre superfícies; nunca carrega significado.
- Texto: `texto` para tudo que importa, inclusive o número do placar; `texto-suave` para rótulos secundários. Os dois passam de 4,5:1 em `fundo`, `painel` e `elevado` nos dois temas.
- Cada dupla tem cinco tokens. Para `nos` (e igual para `eles`): `nos` preenche (faixa da dupla, botão primário), `nos-texto` é texto e contorno na cor da dupla, `on-nos` é texto sobre `nos`, `nos-suave` é o fundo do +1, `nos-ativo` é o botão de ponto pressionado. No tema claro `nos` não tem contraste como texto, por isso existe `nos-texto`.
- Em um componente, nunca escreva `var(--nos)` direto: marque o elemento com `data-dupla="nos"` ou `data-dupla="eles"` e use `--cor`, `--cor-texto`, `--cor-on`, `--cor-suave` e `--cor-ativo` (definidos em `components/bundle.css`).
- `tocando` (vermelho de copas) só aparece no botão de som enquanto ele toca, sempre junto do pulso `halo-tocando` e de `aria-pressed="true"`. Não use como cor de erro.
- `veu` escurece o placar atrás do cartão de vitória e do menu de sons.
- O `−1` é uma correção, não uma jogada: fundo `elevado` e texto `texto-suave`, para não competir com o +1 ao lado.

## Tipografia

- Duas famílias, ambas com arquivo em `fonts/` (licença OFL, funcionam offline no PWA):
  - **Barlow Condensed** (`numeros`, 600–800) para tudo que é número ou placar: `placar`, `ganho`, `vencedor`, `botao-ponto`, `placar-final`. Por ser condensada, dois dígitos cabem enormes mesmo em paisagem. Sempre com `font-variant-numeric: tabular-nums`.
  - **Atkinson Hyperlegible** (`texto`, 400 e 700) para palavras: `nome-dupla`, `botao`, `corpo`, `som`, `legenda`. Foi desenhada para máxima legibilidade, o que importa quando se lê de longe.
- O `placar` é fluido: `min(90cqh, 62cqw)` dentro da área do número (container query). 160px é só a referência do tamanho.
- Pesos: 800 para números de placar, 700 para rótulos e botões, 400 só para texto corrido.

## Espaço, forma e profundidade

- O passo da tela de jogo é `espaco-3` (6px): gap entre painéis, entre botões e padding do placar. A tela é densa de propósito, para o número ganhar espaço.
- `espaco-5` a `espaco-9` ficam para o cartão de vitória e para as telas futuras (histórico, configurações).
- Raios: `raio-md` (14px) em todo botão, `raio-lg` (16px) no painel, `raio-xl` (22px) no cartão, `raio-sm` (10px) no nome, `raio-pill` na marca da dupla.
- Profundidade de tecla: botões têm `relevo` (sombra interna de 3px embaixo). Ao pressionar, o relevo some, o botão encolhe para 96% e o fundo vai para `pressionado` (ou `cor-ativo` nos botões de ponto).
- A única sombra externa é `cartao`, no cartão de vitória e no menu de sons.
- Desabilitado é sempre opacidade `desabilitado` (0,35), nunca outra cor.

## Movimento

- Marcar ponto: o número dá um "pop" de 380ms (escala 1,14 e cor da dupla no pico) e um `+N` em `ganho` sobe e some em 800ms. Marcar não faz som; vibra 15ms no Android. No `−1` é igual, mas o `−1` que sobe é `texto-suave`.
- Menu de sons: o painel sobe 24px (`espaco-8`) e aparece em 220ms; o véu em 200ms.
- Som tocando: pulso de 600ms em `halo-tocando`, alternando.
- Vitória: véu e cartão aparecem em 250ms.
- Com `prefers-reduced-motion: reduce`, toda animação e transição é desligada.

## Foco e acessibilidade

- Anel de foco: 3px sólido em `foco`, afastado 2px (`outline-offset`). Passa de 14:1 em todas as superfícies.
- O número do placar é um `<output aria-live="polite">`. Botões de ponto têm `aria-label` "Marcar 3 para Nós"; o `−1` tem "Tirar 1 de Nós" e fica desabilitado com o placar em 0 (nunca negativo).
- Botões de som são toggles: `aria-pressed` acompanha o estado `tocando`, na barra e no menu ao mesmo tempo.
- O cartão de vitória é `role="dialog"` com `aria-modal` e leva o foco para "Nova partida".
- O menu de sons é `role="dialog"` com `aria-modal`; enquanto aberto, placar e barra ficam `inert`. Fecha com Esc, com o X ou tocando no véu (esse toque não marca ponto) e devolve o foco ao botão que o abriu. O botão de abrir tem `aria-label` "Todos os sons" e `aria-expanded`. O alfinete é toggle (`aria-pressed`) com `aria-label` "Fixar na barra: Espada" / "Tirar da barra: Espada".

## Iconografia

- Ícones de traço em grade de 24px, traço 2.2, pontas arredondadas, sempre inline como SVG com `stroke="currentColor"` para herdar a cor. Ficam em `assets/Icones`.
- `desfazer` e `nova-partida` vêm do app. `editar`, `espada`, `sirene` e `trofeu` substituem os caracteres ✎ ⚔️ 🚨 🏆 que o app usava.
- `sons` (alto-falante, abre o menu de sons), `alfinete` (fixar na barra), `fechar`, `telefone` (telefone antigo de mesa) e `trombone` entraram com o menu de sons; depois vieram `tambor` (caixa com baquetas), `buzina` ("X" de resposta errada) e `tensao` (triângulo de alerta). Estão em `icones/` nesta pasta.
- `desfazer` hoje só aparece no cartão de vitória ("Desfazer última jogada").
- `cartas`, `compartilhar`, `microfone` (sons gravados) e `lixeira` (apagar som) seguem o mesmo traço.
- `ajustes` (três linhas finas, o "menu sanduíche", com traço 1.8 em vez de 2.2) abre a barra lateral de ajustes.
- O ícone do app (duas cartas, com o 4 de paus por cima) está em `assets/App`.

## Layout

- Retrato: os dois painéis empilhados. Paisagem: lado a lado. A barra inferior fica sempre embaixo, respeitando `safe-area-inset`.
- Ordem da barra: menu de sons à esquerda (só o ícone `sons`, largura `alvo-botao`), os até 2 sons fixados no meio, Nova partida à direita. Não há Desfazer na barra: correções são pelo `−1` de cada dupla.
- Botão do menu: fora da barra, no canto superior esquerdo do painel de Nós, quadrado de `alvo-min`, sem fundo, ícone `ajustes` (três linhas finas, traço 1.8) em `texto-suave` com opacidade 0,75. Ao tocar, ou com a barra lateral aberta, fica opaco, com fundo `elevado`. O topo de cada painel reserva `alvo-min` dos dois lados, para o nome da dupla nunca passar por baixo dele.
- Ajustes: barra lateral flutuante que entra pela esquerda (desliza `espaco-8` e aparece em 220ms), com a altura da tela menos `espaco-3` em cima e embaixo, até 360px de largura e sempre deixando uma faixa do placar visível à direita, sob o `veu`. Mesmo cartão do menu de sons (`painel`, borda `linha`, `raio-xl`, sombra `cartao`) e mesmo comportamento (Esc, X, toque no véu, foco). Grupos separados por um filete `linha`, com título em `texto-suave` 13px: Partida (pontos para vencer, com − e +), Aparência (tema), Som (volume), Mesa (chaves de vibrar e tela ligada), e "Restaurar padrões" no fim.
- Controles dos ajustes: − e + são quadrados de `alvo-min` com `relevo`, e o número entre eles usa `numeros` 32px; a escolha de tema é um grupo de 3 botões sobre `fundo`, e o escolhido fica `elevado` com `relevo`; o volume é um `input range` com `accent-color: texto`; as chaves liga/desliga ocupam a linha inteira (alvo grande), e ligadas ficam com o trilho em `texto` e a bolinha em `fundo`. Quando falta largura, o controle desce para baixo do texto.
- Botões de ponto: linha de cima com `−1` (1 coluna) e `+1` (3 colunas, fundo `cor-suave`); linha de baixo com +3, +6, +9 e +12.
- Em telas com menos de 520px de largura, botões de som empilham ícone sobre rótulo e as ações ficam com 62px; com 360px ou menos, ações com 56px.
- Menu de sons: painel que sobe de baixo (`painel`, borda `linha`, `raio-xl`, sombra `cartao`, até 560px de largura) sobre o `veu`. Título "Sons", dica "Toque para tocar. Use o alfinete para deixar até 2 sons na barra." e uma linha por som: botão de tocar (ícone + nome, altura `alvo-botao`) e o alfinete (quadrado de `alvo-botao`). Alfinete fixado fica invertido: fundo `texto`, ícone `fundo`. No máximo 2 fixados; fixar um terceiro tira o fixado há mais tempo. Em telas largas, duas colunas.
- Nada de rolar a página, selecionar texto ou menu de toque longo na tela de jogo.

## Avisos do placar

- Mão de onze (a 1 ponto de vencer): o `selo` toma o lugar da `marca` (pílula em `cor`, texto `cor-on`, 13px), o painel ganha borda `cor-texto` e um degradê de `cor-suave` até 45% da altura, e nome e vitórias passam para `texto`. Textos: "Mão de onze", "Mão de ferro" (as duas duplas) ou "Falta 1 ponto" quando o alvo não é 12.
- Canto superior direito do painel (quadrado de `alvo-min`): troféu e vitórias da noite em `texto-suave`, só se houver partida hoje; numa série, bolinhas de 10px em `cor-texto`, cheias a cada vitória.
- Quem dá as cartas (opcional): ícone `cartas` e o nome, à esquerda do número, em `cor-texto` 12px. É um botão: tocar passa para o próximo.
- Frente a frente (opcional, só em retrato): Eles em cima, girado 180°; Nós embaixo, com o botão do menu. Ao editar o nome, o painel desvira.
- Vitória: o rótulo vira "Capote de", "Virada de" ou "Melhor de 3 vencida por" em `cor-texto` nos casos especiais, com uma linha de detalhe em `texto-suave` sob o placar.
- Imagem para compartilhar: 1080 x 1080, com as cores do tema ativo e borda na cor de quem venceu.

## Mão de ferro no escuro

Com as duas duplas a 1 ponto (ligado por padrão, dá para desligar), só o placar e a barra mudam; o menu segue o tema.

- Fundo preto nos dois temas, painéis quase pretos, bordas neutras e cores das duplas apagadas (`--nos-ferro`, `--eles-ferro`). Texto sempre com contraste de 4,5 ou mais.
- Ficam só o −1 e o +1: nessa mão não se pede truco.
- Abertura de 2,6 s em tela preta: "Mão de ferro" e "No escuro. Ninguém vê as cartas." Um toque fecha e não marca ponto. Não repete ao reabrir o app.
- O número pulsa devagar (4 s), menos com "reduzir movimento". Na vitória, a luz volta.

## Cores das duplas

- Amarelo (Nós) e azul (Eles) são o padrão. Em Ajustes, uma roda por dupla: matiz no ângulo, força no raio (200px, pino de 32px).
- A pessoa escolhe uma cor só. `cores.js` calcula `cor-texto`, `cor-suave`, `cor-ativo`, `cor-on` e `cor-ferro` para os dois temas e ajusta a luz até o contraste chegar a 4,5. Por isso um azul muito escuro aparece um pouco mais claro que na roda.
- Se as duas cores forem parecidas, o app avisa, mas não impede.

## Menu e histórico

- O botão de três linhas abre o menu lateral, com abas (`role="tablist"`, setas ← → trocam de aba) sob o título "Menu": Ajustes, Duplas e Histórico. As abas usam o mesmo visual do grupo de tema (aba ativa `elevado` com `relevo` sobre `fundo`).
- Histórico: resumo em `texto-suave` ("12 partidas. Vitórias: Nós 7 · Eles 5") e uma lista de cartões `elevado`. Cada cartão mostra o placar final em `numeros` (o número de quem venceu na cor da dupla) e, embaixo, data, duração e o alvo quando não for 12. Tocando, abre as jogadas como fichas pequenas em `cor-suave` da dupla que marcou (`+3`, `−1`…) e "Apagar esta partida". No fim, "Apagar histórico". As duas exclusões pedem confirmação.

## Usando este sistema

- Carregue `tokens.css` e `components/bundle.css`. As classes começam com `tr-` e não dependem de framework: o app é HTML, CSS e JS puros.
- Defina o tema no `<html>` com `data-theme="escuro"` (padrão) ou `data-theme="claro"`. Para o PWA, `theme-color` e `background_color` = `fundo`. No app, o tema vem dos ajustes (Automático segue o celular); um script no `<head>` aplica o tema salvo antes de desenhar a página, e a `theme-color` acompanha o `fundo` do tema ativo.
- Copie os arquivos de `fonts/` para o app e liste-os no cache do service worker para funcionarem offline.
