---
name: site-que-converte
description: Processo de conversão para qualquer site ou página. Antes de escrever o texto ou o código, pesquisa o comprador, os concorrentes e as avaliações reais, escreve um brief com uma única promessa e só então constrói, com cada afirmação ligada a uma fonte. Use esta skill SEMPRE, sem esperar o usuário pedir, quando for criar, refazer, redesenhar, melhorar ou revisar um site, landing page, homepage, página de vendas, página de produto, página de preços, página de captura ou site institucional, inclusive quando o pedido falar só de design ("deixa mais bonito", "faz um site pra X") e não mencionar conversão. Ela vem antes das skills de design visual e define o conteúdo e a estrutura que elas vão vestir.
---

# Site que converte

Baseado no método de Tobi Adonadon ("How to Make Claude Build Websites That Actually Convert", nov/2026), que ele diz ter dobrado as conversões de 3 SaaS.

## Por que isto existe

Páginas que não vendem quase nunca têm problema de design. Elas parecem prontas, mas falam para ninguém. Sem contexto, o Claude escreve a média de todas as páginas que já leu: "otimize seu fluxo de trabalho", "a plataforma completa para equipes de todos os tamanhos". O texto não está errado, só que o comprador lê e não sente nada.

A solução não é um prompt melhor, é mais contexto: quem compra, o que os concorrentes já prometem e as palavras exatas que os compradores usam quando estão irritados. Por isso a pesquisa vem antes do código, todas as vezes.

## O fluxo (6 passos)

Faça os passos 1 a 4 antes de tocar em qualquer código. Depois do passo 4, mostre o brief ao usuário e peça confirmação antes de construir ou alterar a página. Ele pode corrigir a promessa em uma linha, e isso evita reconstruir tudo depois.

Se já existe uma página, siga os seis passos. Se o site é novo:
- no passo 1, leia o que existe sobre o produto (pitch, documentos, app, conversa com o usuário) e responda às 5 perguntas com o que se sabe. O que não se sabe vira pergunta ao usuário.
- os passos 2 e 3 continuam valendo: o mercado e os compradores já existem mesmo que o site ainda não.

Se o usuário pedir explicitamente para pular a pesquisa, faça a versão curta: as 5 perguntas, a promessa única e as regras de integridade. Avise o que ficou de fora.

### 1. Ler a página como um comprador

```
leia [url] como alguém que nunca ouviu falar de nós.
tire screenshots de página inteira com 1440 e 390 de largura.
liste o texto em ordem: título, subtítulo, seções, botões, prova, preços.
depois responda em uma linha cada, citando a página:
o que é? para quem é? o que eu ganho? por que devo acreditar? o que faço agora?
se a página não diz, escreva "não está na página".
```

Para os screenshots, use o Playwright já instalado (`chromium.launch()`, viewport 1440 e 390, `fullPage: true`). O normal é a página responder tudo, mas com as palavras da categoria, quase a mesma frase com que um concorrente abre. É aí que está o trabalho. Tudo que der "não está na página" é a primeira coisa a corrigir.

### 2. Estudar 3–5 concorrentes

O comprador nunca vê sua página sozinha: ele tem quatro abas abertas.

```
encontre os 3-5 concorrentes com quem um comprador de [produto] nos compara.
tire screenshot de cada homepage em 1440 e anote:
o título, a prova que mostram e onde, o botão principal,
e como é o hero (layout, tipografia, cor, imagem).
termine com o que todos dizem e o que nenhum diz.
```

A última linha é a que importa: o que ninguém no mercado diz costuma ser o seu título. Estude os concorrentes para achar a lacuna, não para copiar o modelo.

### 3. Roubar as palavras das avaliações de 1–2 estrelas

Compradores não dizem "otimize seu fluxo". Eles descrevem a tarde que perderam.

```
encontre avaliações de 1-2 estrelas (e algumas de 4-5) de [nós] e [concorrentes]
no G2, Capterra, Trustpilot, App Store, Google Play e Reddit
(no Brasil, inclua também Reclame Aqui e as avaliações do Google).
copie de 15 a 25 delas palavra por palavra, cada uma com o link.
agrupe pela dor que descrevem.
nunca reescreva uma citação e nunca invente uma.
```

O link importa: uma citação sem fonte é só o Claude chutando de novo. Não parafraseie: "usuários acham complexo" é texto morto, a frase do próprio comprador não é.

### 4. Escrever o brief antes da página

Este é o passo que todo mundo pula. Uma página, com:

- **Para quem**: uma pessoa real, num momento específico (não uma persona inventada tipo "Sarah, 34 anos").
- **A dor, nas palavras dela**: citações do passo 3, com link.
- **Uma promessa**, só uma, em uma linha. Se você não consegue escrever a promessa em uma linha, a página também não vai conseguir. As outras promessas descem para seções abaixo.
- **Objeções**: cada uma com o lugar da página onde é respondida.
- **Ordem das seções.**
- **O que fica**: logo, cores, fontes e números reais da marca.

Mostre o brief ao usuário e espere a confirmação.

### 5. Reconstruir com contexto de design real

Construa com o brief, os screenshots dos concorrentes e as citações à vista. Se é um projeto com código, use o código dele, mantendo a marca. Se não é, faça um arquivo HTML.

O texto é metade do trabalho. A outra metade é parecer uma empresa pela qual vale pagar. Use referências fortes: páginas que o usuário gosta, a marca dele, as fontes dele. Use também as skills de design disponíveis (por exemplo `website-design:landing-page`, `website-design:web-design-system`, `frontend-design`, `artifact-design`) para a parte visual. Esta skill decide **o que** a página diz e em que ordem. As de design decidem **como** ela parece.

Comece pelo hero, que é a parte que todo mundo vê. Refaça o hero, compare, e só então siga para o resto da página.

### 6. Comparar e dar fonte a cada afirmação

Coloque o antigo e o novo lado a lado, no desktop e no celular. Para cada mudança, responda: por quê? Qual citação, qual concorrente, qual fato?

Entregue uma tabela curta com **mudança → motivo → fonte**.

Deixe claro ao usuário que isso é uma reconstrução, não um resultado. A única forma de saber se converte mais é publicar e medir (taxa de conversão antes e depois, de preferência com teste A/B ou ao menos o mesmo período de tráfego).

## Regras de integridade (inegociáveis)

Prova falsa custa mais confiança do que nenhuma prova, e pode ser propaganda enganosa. Então:

- Não invente depoimentos, logos de clientes, números, notas, preços, prêmios ou "usado por X empresas".
- Toda afirmação na página nova precisa ter fonte (do usuário, do site atual, de uma avaliação com link). Afirmação sem fonte sai da página.
- Se falta uma prova, ela vira um placeholder visível (`[DEPOIMENTO REAL AQUI]`, `[Nº REAL DE CLIENTES]`) para o usuário preencher com algo real.
- Citações de avaliações vão palavra por palavra. Antes de usar uma citação de terceiro na página publicada, avise o usuário para confirmar se pode usá-la.

## Os seis erros

1. Começar pelo design: uma versão mais bonita da promessa errada continua não vendendo.
2. Três promessas no título: escolha uma, as outras descem.
3. Parafrasear as avaliações.
4. Copiar um concorrente.
5. Deixar o Claude inventar prova.
6. Refazer tudo de uma vez: faça o hero primeiro.

## Por onde começar quando houver várias páginas

Escolha a página com mais tráfego. Faça os passos 1 a 4, refaça o hero, compare, publique. Depois faça o resto da página, e só então as outras páginas.
