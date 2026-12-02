# Aplicar o Design System no Placar de Truco

Instruções para o agente que vai mudar o app. Leia este arquivo inteiro antes de começar, depois `GUIA-VISUAL.md` (as regras do sistema) e olhe as imagens em `referencia/` (o resultado esperado, tema escuro).

Design System publicado (fonte da verdade, mesmo conteúdo desta pasta): https://claude.ai/artifact/USPUXBpJZ7rm33iBgfV4su

## O que tem nesta pasta

| Arquivo | Para quê |
|---|---|
| `GUIA-VISUAL.md` | Regras: cores, tipografia, espaço, movimento, foco, texto. Siga à risca. |
| `tokens.json` | Fonte dos tokens (cores dos temas escuro e claro, tipos, espaços, raios, sombras). |
| `tokens.css` | Os mesmos tokens já compilados em variáveis CSS (`--fundo`, `--nos`, `--espaco-3`…) + `@font-face`. Vai para a raiz do app. |
| `componentes-referencia.css` | CSS de referência de cada componente, com classes `tr-*`. É a especificação visual: traduza para as classes do app (tabela abaixo), não copie as classes `tr-`. |
| `fonts/` | Barlow Condensed (600, 700, 800) e Atkinson Hyperlegible (400, 700), woff2, licença OFL 1.1. |
| `icones/` | Ícones de traço 24px (`stroke="currentColor"`, traço 2.2) para usar inline no HTML. |
| `referencia/` | Prints de cada componente e da tela inteira (`TelaPlacar.png`), e a tela no tema claro. |

## Regras gerais

- Mantenha a arquitetura: HTML, CSS e JS puros, sem build, sem dependências, sem framework, 100% offline.
- **Não mude comportamento**: regras de pontuação, desfazer, localStorage (`truco:partida`, `truco:nomes`), wake lock, vibração e áudio continuam iguais.
- **Mantenha os nomes de classe e ids atuais do app** (o JS depende deles). Só traduza o visual. Pode acrescentar elementos e classes novas.
- Nenhum valor de cor, espaço, raio ou fonte escrito à mão no `styles.css`: use sempre as variáveis de `tokens.css`. `color-mix()` não é mais necessário (os tons já existem como tokens).
- Nenhum emoji na interface.

## Passo a passo

### 1. Arquivos novos
1. Copie `design/fonts/*.woff2` para `assets/fonts/`.
2. Copie `design/tokens.css` para a raiz do app (`tokens.css`). Os `@font-face` já apontam para `assets/fonts/`.
3. Deixe a pasta `design/` no projeto como referência (não é carregada pelo app).

### 2. `index.html`
- `<html lang="pt-BR" data-theme="escuro">`.
- `<link rel="stylesheet" href="tokens.css">` **antes** de `styles.css`.
- `<meta name="theme-color" content="#080a09">` (= `--fundo`).
- Em cada `.dupla`, troque o topo para:
  ```html
  <div class="dupla-topo">
    <button class="nome" id="nome-0" type="button"><span class="nome-texto">Nós</span><svg class="icone" …editar.svg…></svg></button>
    <span class="marca" aria-hidden="true"></span>
  </div>
  ```
  (remova o `.nome::after { content: " ✎" }` do CSS; o ícone `editar` entra inline).
- Troque `<div class="trofeu">🏆</div>` pelo SVG `icones/trofeu.svg` inline com a classe `trofeu`.
- Nos botões da vitória, ponha os ícones antes do texto: `nova-partida.svg` em "Nova partida", `desfazer.svg` em "Desfazer última jogada".
- Os SVGs de Desfazer e Nova partida na barra já são os mesmos de `icones/`.

### 3. `styles.css` — reescrever com tokens
Reescreva o arquivo seguindo `componentes-referencia.css`, regra por regra, com este mapa de classes:

| Referência (`tr-*`) | App |
|---|---|
| `[data-dupla="nos"]` / `[data-dupla="eles"]` | `[data-dupla="0"]` / `[data-dupla="1"]` (e `:root` com os valores da dupla 0 como padrão) |
| `.tr-dupla`, `.tr-dupla-topo`, `.tr-marca` | `.dupla`, `.dupla-topo`, `.marca` |
| `.tr-nome`, `.tr-nome-texto`, `.tr-nome-campo` | `.nome`, `.nome-texto`, `.nome-input` |
| `.tr-pontos-area`, `.tr-pontos`, `.tr-ganho` | `.pontos-wrap`, `.pontos`, `.ganho` |
| `.tr-botoes`, `.tr-ponto`, `.tr-ponto-nome` | `.botoes`, `.ponto`, `.ponto-nome` |
| `.tr-barra`, `.tr-acao` | `.barra`, `.acao` |
| `.tr-sons`, `.tr-som`, `.tocando` | `.sons`, `.som`, `.tocando` |
| `.tr-icone` | `.icone` (svg) e `.acao svg` |
| `.tr-botao`, `.tr-botao.primario` | `.btn`, `.btn.primario` |
| `.tr-vitoria`, `.tr-cartao`, `.tr-trofeu`, `.tr-rotulo`, `.tr-vencedor`, `.tr-final`, `.tr-acoes-vitoria` | `.vitoria`, `.cartao`, `.trofeu`, `.rotulo`, `.vencedor`, `.final`, `.acoes-vitoria` |

Pontos que não podem se perder:
- Cada dupla expõe `--cor`, `--cor-texto`, `--cor-on`, `--cor-suave`, `--cor-ativo`, ligadas a `--nos*` (dupla 0) ou `--eles*` (dupla 1). Componentes só usam essas.
- Texto na cor da dupla usa `--cor-texto` (nunca `--cor`); preenchimento usa `--cor` com texto `--cor-on`.
- Números (placar, ganho, botões de ponto, vencedor, placar final) em `var(--font-numeros)` com `tabular-nums`; o resto em `var(--font-texto)`.
- Placar: `font-size: min(90cqh, 62cqw)`, peso 800.
- Botões têm `box-shadow: var(--relevo)`; no `:active` o relevo some, escala 0,96 e o fundo vai para `--pressionado` (ou `--cor-ativo` nos pontos).
- Desabilitado: `opacity: var(--desabilitado)`.
- Foco: `outline: 3px solid var(--foco); outline-offset: 2px`.
- Mantenha: `100dvh`, safe areas, sem seleção de texto, sem overscroll, container queries, layout paisagem (painéis lado a lado), `@media (max-height: 500px)`, `@media (max-width: 520px)` e `prefers-reduced-motion`.
- Painel: fundo `--painel`, borda 1px `--linha`, raio `--raio-lg`. Sem a borda superior colorida de 4px: a identidade agora é a `.marca` (28×4px, pílula, `--cor`) sob o nome.

### 4. `app.js`
- Botões de ponto: depois do texto `+N`, acrescente `<span class="ponto-nome">` com: 3 → `truco`, 6 → `seis`, 9 → `nove`, 12 → `doze` (sem legenda no +1). Mantenha o `aria-label` atual ("Marcar 3 para Nós").
- Nome da dupla: `render()` deve escrever o nome em `.nome-texto` (não em `textContent` do botão, que apagaria o ícone).
- Vitória: troque `style.setProperty('--cor', …)` por `cartao.dataset.dupla = vencedor`.
- Placar final: monte `Nós 13 x 8 Eles` com o número do vencedor dentro de `<b>` criando os nós com `document.createElement`/`textContent`. **Não use `innerHTML`** (os nomes são digitados pelo usuário).

### 5. `sounds.js`
- Troque o campo `icone` (emoji) por um SVG inline: `espada.svg` para Espada, `sirene.svg` para Sirene de polícia. Guarde o markup do SVG numa constante (ex.: `ICONES = { espada: '<svg …>', sirene: '<svg …>' }`) e use `icone: 'espada'` na lista `SONS`. Como o markup é fixo e do próprio app, `innerHTML` nele é aceitável; o rótulo continua via `textContent`.
- Atualize a instrução do README sobre "Adicionar mais sons" para pedir um ícone SVG no mesmo estilo, não emoji.

### 6. `manifest.webmanifest`
- `theme_color` e `background_color`: `#080a09`.

### 7. `sw.js`
- Inclua em `ARQUIVOS`: `tokens.css` e os cinco `assets/fonts/*.woff2`.
- Aumente `VERSAO` (ex.: `'v1'` → `'v2'`).

### 8. Ícone do app (opcional, mas recomendado)
- Em `tools/gerar_icones.py`: `FUNDO = (8, 10, 9, 255)` e `AMBAR = (242, 182, 50, 255)`. Rode o script para regenerar os PNGs.

### 9. Documentação
- `CREDITS.md`: nova seção "Fontes (`assets/fonts/`)" com Barlow Condensed (Jeremy Tribby) e Atkinson Hyperlegible (Braille Institute), ambas SIL Open Font License 1.1, obtidas via Fontsource.
- `README.md`: atualizar a "Estrutura" (`tokens.css`, `assets/fonts/`, `design/`).

## Tema claro (opcional)
`tokens.css` já tem `[data-theme="claro"]`. Se quiser oferecer, basta trocar o atributo no `<html>` (por exemplo um botão em configurações, salvo em `localStorage`). Sem isso, o app fica no escuro, que é o padrão.

## Checklist de aceite
- [ ] A tela em retrato bate com `referencia/TelaPlacar.png`; a vitória com `referencia/CartaoVitoria.png`.
- [ ] Fontes carregam offline (DevTools → Network → Offline, recarregar).
- [ ] Nenhum emoji na interface; nenhum hex/px solto no `styles.css` fora de valores estruturais (ex.: `22vmin` de fallback).
- [ ] Paisagem: painéis lado a lado; cartão de vitória com botões lado a lado em telas baixas.
- [ ] Marcar ponto, desfazer (inclusive depois da vitória), editar nome, nova partida com confirmação e sons funcionam como antes.
- [ ] Foco por teclado visível em todos os botões.
- [ ] `VERSAO` do `sw.js` aumentada.
