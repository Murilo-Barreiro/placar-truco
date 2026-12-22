# Google Play: material para o Play Console

Tudo o que o Play Console pede, pronto para copiar. Os arquivos de imagem estão nesta pasta.

## Arquivos

| Onde no Play Console | Arquivo |
|---|---|
| Ícone do app (512×512) | `icone-play-512.png` |
| Gráfico de recursos (1024×500) | `destaque-1024x500.png` |
| Capturas de tela do telefone (mín. 2) | `capturas/*.png` |
| App (pacote) | `app-release.aab` (gerado com a sua chave; veja "Gerar o pacote" no README) |

## Detalhes do app (Presença na loja → Página principal da loja)

**Nome do app** (máx. 30):
```
Placar de Truco Paulista
```

**Descrição breve** (máx. 80):
```
Marque os pontos do truco: +1, truco, seis, nove e doze. Funciona sem internet.
```

**Descrição completa** (máx. 4000):
```
Um placar de truco paulista feito para ficar na mesa: números enormes que dá para ler de longe, botões grandes para marcar com uma mão e tela escura para não ofuscar ninguém.

Como funciona
- Duas duplas, cada uma com +1, +3 (truco), +6 (seis), +9 (nove) e +12 (doze).
- Quem chega a 12 pontos ou mais vence. O placar mostra o valor real: 10 + truco vira 13.
- Errou o toque? Desfaça a última jogada, quantas vezes precisar, inclusive a que encerrou a partida.
- Toque no nome da dupla para trocar "Nós" e "Eles" pelo nome que quiser.

Feito para a mesa
- A tela fica ligada enquanto a partida está rolando.
- Vibração curta a cada ponto marcado.
- Funciona em pé ou deitado.
- Se o app fechar, a partida continua de onde parou.

Sons para zoar
- Espada e sirene de polícia, sempre à mão. Toque de novo para parar.

Sem internet, sem cadastro
- Funciona 100% offline.
- Sem anúncios, sem login e sem coleta de dados.
```

**Notas da versão** (máx. 500), na hora de enviar o pacote:
```
Primeira versão: placar para duas duplas com +1, truco, seis, nove e doze, desfazer, nomes editáveis, sons de espada e sirene, tela sempre ligada durante a partida e funcionamento sem internet.
```

## Configurações do app

| Pergunta | Resposta |
|---|---|
| App ou jogo | **App** |
| Categoria | **Entretenimento** |
| Tags | Entretenimento; Ferramentas (escolha as mais próximas que o Console oferecer) |
| E-mail de contato | o seu e-mail (aparece publicamente na loja) |
| Site | opcional: o endereço da versão web, quando publicar |
| Gratuito ou pago | **Gratuito** (não dá para mudar para pago depois) |

## Conteúdo do app (Política → Conteúdo do app)

| Seção | Resposta |
|---|---|
| Política de privacidade | URL pública de `privacidade.html` (veja "Antes de enviar") |
| Anúncios | **Não**, o app não contém anúncios |
| Acesso ao app | **Todas as funcionalidades estão disponíveis sem acesso especial** |
| Classificação do conteúdo | Questionário abaixo |
| Público-alvo | Marque **13–15, 16–17 e 18+**. Não marque faixas abaixo de 13 (ativam as regras do programa Famílias). "Pode atrair crianças?": **Não** |
| Segurança dos dados | Abaixo |
| ID de publicidade | **Não**, o app não usa o ID de publicidade |
| App governamental / recursos financeiros / saúde / notícias | **Não** em todos |

### Questionário de classificação (IARC)

- Categoria: **Utilitário, produtividade, comunicação ou outro** (é um marcador de pontos, não um jogo de cartas).
- Violência, sexo, linguagem imprópria, drogas: **Não**.
- Jogos de azar ou apostas simuladas: **Não** (só marca pontos; não há apostas nem prêmios).
- Usuários interagem ou trocam conteúdo: **Não** (os nomes das duplas ficam só no aparelho).
- Compartilha localização: **Não**. Compras digitais: **Não**.
- Resultado esperado: **Livre** (L).

### Segurança dos dados

- O app coleta ou compartilha algum dos tipos de dados exigidos? **Não**.
  O placar, os nomes e o histórico ficam só no aparelho e não são transmitidos, então não contam como "coleta"
  para o Google. Com isso o formulário termina aqui.

## Antes de enviar

1. **Publicar a política de privacidade.** Troque `SEU-EMAIL-DE-CONTATO` em `privacidade.html` pelo
   seu e-mail e publique o site (GitHub Pages ou Netlify, veja o README). A URL fica
   `https://.../privacidade.html`.
2. **Criar a chave de upload e gerar o `.aab`** (README, seção "App Android").
3. **Teste interno** (opcional, recomendado): Testar → Teste interno. Sobe em minutos e você instala
   pela própria Play Store para conferir tudo.
4. **Teste fechado obrigatório** (contas pessoais novas): Testar → Teste fechado → crie uma faixa,
   adicione uma lista com os e-mails Google de **pelo menos 12 pessoas**, envie o `.aab` e compartilhe
   o link de participação. As 12 pessoas precisam aceitar o convite e manter o app instalado por
   **14 dias seguidos**. Depois disso, o Console libera o pedido de acesso à produção (com um
   questionário sobre o teste).
5. **Produção:** Produção → Criar versão → envie o mesmo `.aab` (ou um novo, com `versionCode` maior).

Confira os limites e as regras no próprio Console: o Google muda esses requisitos de tempos em tempos.
