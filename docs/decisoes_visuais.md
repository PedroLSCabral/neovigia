# NeoVigia · decisões visuais e suas justificativas

Este documento registra cada escolha estética do produto, a alternativa que foi descartada e o motivo. É a base do roteiro de apresentação.

Os valores (cores, fontes, tamanhos) ficam em `neovigia/nucleo/config.py`. O laudo lê esse arquivo direto, e o painel recebe as cores pelo `web/dados.js`, gerado a partir dele por `gerar.py`. Um ajuste em `config.py` vale para os dois depois de rodar `python gerar.py`.

---

## 1. Ponto de partida: quem lê e para quê

**Usuário:** o gestor de uma secretaria de saúde (estadual ou municipal). É uma pessoa com formação na área, mas que não é estatística e tem pouco tempo. Ela precisa responder a três perguntas, nesta ordem:

1. **Onde** o problema é maior? (comparar territórios)
2. **Por quê** os bebês morrem? (quais fatores pesam)
3. **O que eu faço no meu estado?** (onde a rede pode agir)

O painel tem quatro lentes, *1 Onde → 2 Estado → 3 Por quê → 4 Laudo*, que seguem o mantra de Shneiderman (1996), "visão geral primeiro, depois zoom e filtro, detalhes sob demanda":

- **visão geral:** o mapa e o ranking do país;
- **zoom e filtro:** um clique num estado do mapa, que muda o foco do painel inteiro;
- **detalhes sob demanda:** o *hover* de cada marca e o laudo em PDF.

**Por que um painel e um laudo, e não só um deles:** o painel serve para explorar. O laudo serve para circular dentro da secretaria: vai anexado a um ofício, impresso numa reunião, enviado por e-mail. O sílabo cita "laudos automatizados" como entregável, e é assim que a informação de fato chega a quem decide.

## 1.1 Uma tela só, sem rolagem

**Escolha:** o painel inteiro cabe na janela, de 1366×768 (notebook) a 2560×1440 (monitor grande). Nada é escondido abaixo da dobra.

**Alternativa descartada:** a primeira versão, em Streamlit, empilhava gráficos numa página longa. Funcionava como relatório, mas não como painel: para comparar o mapa com o gráfico do estado era preciso rolar, e a comparação passava a depender da memória.

**Por quê:**
- **Painel é o que se vê de uma vez** (Few, 2006). Se a resposta exige rolar, o leitor perde a referência visual do que veio antes.
- **Na apresentação, a tela do projetor é a tela do painel.** Rolar ao vivo esconde o que acabou de ser dito.
- **Para caber, o tamanho acompanha a tela.** Os textos usam `clamp()` ligado à altura da janela: crescem em monitores grandes e nunca descem do mínimo (15 px no corpo, 13 px nos rótulos). O número de alertas e a altura das linhas dos gráficos também se ajustam à altura disponível.

## 1.2 O mapa é o controle

**Escolha:** o mosaico fica fixo à esquerda em três das quatro lentes, e **clicar num estado** muda o foco de tudo: o ranking, a lente do estado e o laudo. Não existe caixa de seleção.

**Alternativa descartada:** um *dropdown* "Estado em foco".

**Por quê:**
- **Visões coordenadas** (Roberts, 2007): quando o mesmo dado aparece em mais de um gráfico, selecionar num deles destaca nos outros. Passar o mouse num estado do mapa acende o mesmo estado no ranking, e vice-versa.
- **O leitor escolhe olhando o dado.** No *dropdown*, ele escolhe pelo nome e só depois vê onde o estado está. No mapa, já vê a cor, a vizinhança e a taxa antes de clicar.
- **Os seis indicadores ficam em botões sobre o mapa** (TMN, menos de 6 consultas, pré-natal tardio, mãe adolescente, parto fora do hospital, prematuridade). Trocar o botão recolore o mapa e reordena o ranking. É a mesma pergunta, "onde?", aplicada a outra variável sem trocar de tela.
- **Na lente Por quê, o mapa recolhe.** Aquela lente usa a base do ECVD, que não tem estado, então o mapa ali seria um controle que não controla nada. A coluna desliza para fora e os cinco gráficos ganham a largura toda.
- Atalhos de teclado (`1`–`4` para as lentes, `←` `→` para os estados) servem para a apresentação ao vivo e para quem não usa mouse.

## 1.3 Transições animadas, mas só quando informam

**Escolha:** quando algo muda, as marcas **se movem** até a posição nova (650 ms), em vez de o gráfico ser apagado e redesenhado.

**Por quê:**
- **A animação mostra o que mudou.** Ao trocar o indicador, os pontos do ranking trocam de lugar à vista: o leitor percebe quais estados subiram e quais desceram. Num redesenho seco, ele teria de comparar dois gráficos de memória. Heer e Robertson (2007) mostram que transições entre estados do mesmo gráfico melhoram a leitura dessa mudança.
- **Constância de objeto:** cada estado é sempre a mesma marca (chave = sigla), então ele "anda" de uma posição para outra, e não some num lugar para aparecer em outro.
- **O mapa recolore em onda**, da diagonal superior esquerda à inferior direita. A onda dura menos de um segundo e deixa claro que todos os quadrados mudaram juntos.
- **Os números contam até o valor novo** nos KPIs. Isso marca qual número mudou quando se troca de estado.
- **O limite:** a animação nunca passa de ~1 s, e o redimensionamento da janela redesenha sem animação, porque ali nada mudou no dado. Quem ativa "reduzir movimento" no sistema operacional recebe o painel sem animação nenhuma.

## 2. Sistema visual (vale para todas as figuras)

### 2.1 Cor: duas cores com significado fixo

| Papel | Cor | Onde aparece |
|---|---|---|
| Óbito / risco / acima da média | laranja `#EB6834` | histogramas, barras, forest plot, mosaico |
| Sobrevivente / proteção / abaixo da média | azul `#2A78D6` | idem |
| Brasil (referência) | cinza `#8C8C8C` | linhas de referência, pontos "Brasil" nos halteres |
| Neutro (≈ média) | cinza quente `#E4E2DE` | centro da escala divergente |

- **Mesmas cores do ECVD.** O professor já viu e aprendeu essa codificação na fase 2. Manter as cores aproveita esse aprendizado e mostra que o produto é continuação do estudo.
- **Validadas para daltonismo, e não no olho.** O par foi testado com simulação de protanopia e deuteranopia (modelo de Machado et al., 2009):
  - distância perceptual ΔE = 24,7 no pior caso, sendo 8 o alvo recomendado;
  - contraste maior que 3:1 com o fundo branco nas duas cores;
  - também não dependem de vermelho contra verde, a combinação que mais falha (Muth, 2020).
- **Por que laranja e não vermelho para óbito:** vermelho puro carrega alarme demais e é a cor que mais se confunde com verde e marrom para quem tem deficiência na percepção de vermelho e verde. O laranja ainda lê como "quente/perigo", mas com mais folga perceptual frente ao azul.
- **Cinza para o Brasil:** a referência nacional é contexto, não foco. O cinza recua e deixa o estado em laranja na frente (Knaflic, 2015: "o cinza é seu melhor amigo"). Por isso, nos halteres, o Brasil é cinza e o estado é colorido.

### 2.2 Escala divergente no mapa

- **Divergente, e não sequencial:** a pergunta do gestor é "estou acima ou abaixo da média?". Uma escala sequencial (claro→escuro) mostraria só "mais ou menos"; a divergente mostra o **lado**. As duas pontas usam as cores já conhecidas: laranja = acima (pior), azul = abaixo (melhor).
- **Meio cinza, nunca uma cor:** o centro precisa ler como "nada a destacar". Se o meio fosse um amarelo ou um verde, esses estados chamariam atenção sem motivo.
- **Cinco classes, e não um gradiente contínuo:** com classes discretas, o leitor consegue dizer "este estado está na faixa 5% a 15% acima" e comparar quadrados distantes. Num gradiente contínuo, dois tons próximos ficam indistinguíveis. Cinco classes ficam abaixo do limite de ~7 que o olho separa com segurança (Brewer, 2003).
- **Fronteiras simétricas (±5% e ±15%)** em torno do Brasil: o mesmo afastamento vale a mesma intensidade de cor nos dois lados.

### 2.3 Escala sequencial no mapa de calor

- **Um único matiz (laranja), do claro ao escuro**, porque aqui o dado é magnitude (proporção de óbitos), não lado.
- Nada de arco-íris: num arco-íris o olho enxerga "fronteiras" onde o dado é contínuo, e a ordem das cores não é intuitiva (Wilke, 2019, cap. 4).
- **O texto da célula troca entre preto e branco** pelo maior contraste WCAG com o fundo da célula, calculado no código (`cor_texto_sobre`). O valor fica legível nas células claras e nas escuras.

### 2.4 Tipografia

- **Inter**, uma sans-serif desenhada para telas:
  - números com largura fixa (`tabular-nums`), que mantêm os KPIs alinhados;
  - boa legibilidade em tamanhos pequenos;
  - distingue bem `1`, `l` e `I`, o que importa numa tela cheia de taxas.
- **Uma família só**, com quatro pesos (400/500/600/700). Os pesos fazem a hierarquia (título, achado, leitura, nota) sem misturar fontes.
- **Tamanhos mínimos:** 15–16 px no corpo e 13 px em rótulos e notas, nunca menos de 12 px. Pensado para projetor e para leitores com mais de 40 anos.
- **A fonte vai junto com o projeto** (`static/fontes`, licença OFL), no painel (WOFF2) e no laudo (TTF embutida no PDF). O visual é o mesmo em qualquer computador e não depende de internet no dia da apresentação.

### 2.5 Títulos que afirmam, não que descrevem

Cada gráfico tem como título a **conclusão**, e não o nome das variáveis:

- em vez de "Distribuição do peso ao nascer por desfecho",
- usamos "Os bebês que morreram pesavam, na mediana, 1.350 g a menos".

Abaixo do título vem uma linha de "como ler" em cinza (Knaflic, 2015). O gestor entende a mensagem mesmo sem decodificar o gráfico, e quem quiser conferir tem o gráfico logo abaixo.

**Os títulos ficam fora do gráfico** (em HTML, não dentro do SVG). Assim o texto quebra a linha naturalmente, segue a tipografia da página e não briga com a área de dados.

### 2.6 Tinta só onde há dado

Seguindo Tufte (1983), com "data-ink ratio" alto:

- sem moldura em volta dos gráficos, sem fundo cinza na área de plotagem, sem barra de ferramentas;
- grade só no eixo de valor, em cinza muito claro e **contínua** (grade tracejada lê como "projeção" ou "limite" e soma ruído);
- **rótulos diretos só nos números que contam a história**, como as medianas, os extremos da linha do pré-natal e o valor de cada OR. O resto fica no *hover*. Número em cada ponto vira poluição.
- **legenda só onde há mais de uma série**, e sempre no topo, antes do dado.

### 2.7 Cartões de KPI

- As lentes Onde e Estado abrem com quatro números grandes. A hierarquia vai de cima para baixo: primeiro o número e depois o gráfico que o explica, a "pirâmide invertida" dos painéis (Few, 2006).
- Cada cartão tem três níveis: **rótulo** (pequeno, em maiúsculas, cinza), **valor** (o maior texto da tela, em negrito) e **contexto** (o IC, ou o valor do Brasil para comparar). Um número sozinho não informa; o contexto do lado diz se ele é bom ou ruim.
- **Fundo cinza quente bem claro**, sem borda nem sombra. O cartão se separa da página sem competir com os gráficos.

## 3. Decisões gráfico a gráfico

### 3.1 Mapa em mosaico (lente Onde)

**Escolha:** cada estado é um quadrado do mesmo tamanho, na posição que mantém a vizinhança aproximada (*tile grid map*).

**Alternativa descartada:** o mapa coroplético tradicional (polígonos reais).

**Por quê:**
- No mapa real, a área do estado vira peso visual. O Amazonas ocupa cerca de 18% do território, mas responde por menos de 3% dos nascimentos; o Distrito Federal e Sergipe quase somem. A pergunta é sobre **bebês**, não sobre quilômetros quadrados.
- O mosaico dá a cada estado a mesma voz visual e ainda deixa reconhecer as regiões: o Norte em cima à esquerda, o Sul embaixo. Wilke (2019, cap. 15) apresenta o mosaico como alternativa ao coroplético quando a área distorce a leitura.
- Cada quadrado mostra a sigla e a taxa escritas, o que dispensa a legenda para ler valores; a cor serve à comparação rápida.
- **A legenda fica logo abaixo do mosaico**, sem caixa, com as cinco faixas escritas por extenso ("5% a 15% acima").
- **O estado em foco ganha borda preta grossa**, e não outra cor, porque a cor já está ocupada pela classe.
- **No painel, o texto do quadrado troca entre preto e branco** pelo contraste com a cor de fundo, pelo mesmo cálculo do mapa de calor.

### 3.2 Ranking com intervalo de confiança (lente Onde)

**Escolha:** um *dot plot* ordenado, com um ponto por estado e uma linha fina com o IC de 95%.

**Alternativa descartada:** um gráfico de barras ordenado.

**Por quê:**
- **Posição numa escala comum é a codificação que lemos com mais precisão** (Cleveland e McGill, 1984). O ponto usa exatamente isso.
- Barras fariam o olho comparar **áreas** e obrigariam o eixo a começar no zero, o que achataria as diferenças entre 7 e 16 por mil.
- **A incerteza aparece na própria marca.** Roraima tem só 193 óbitos e um IC largo; São Paulo tem um IC estreito. O gestor vê de imediato que nem toda diferença é real. A barra não comporta isso de forma limpa.
- Os pontos têm **as mesmas cores do mosaico**, então os dois gráficos lado a lado formam uma só leitura: o mapa diz *onde* e o ranking diz *quanto* e *com que certeza*.
- A linha vertical "Brasil" é **contínua e cinza**: é referência, não dado.
- Os pontos da classe neutra (cinza claro) ganham um contorno fino, senão sumiriam no fundo branco.
- **Rótulos de valor só nos pontos que importam:** o primeiro, o último e o estado em foco. Os outros 24 valores ficam no *hover*.
- **O título acima do ranking muda com o indicador** e sempre afirma o achado (na TMN: "O risco depende de onde se nasce: [maior] tem N× a taxa de [menor]"), pela regra da seção 2.5.

### 3.2b Régua das 27 taxas (lente Estado)

**Escolha:** uma linha com as 27 taxas como pontos pequenos e o estado em foco como um círculo grande, com contorno preto e o IC.

**Por quê:**
- Na lente Estado, a pergunta deixa de ser "qual é o ranking?" e vira "**onde este estado fica** no país?". A régua responde isso numa linha só, e deixa a altura da tela para os gráficos do estado.
- **Ao trocar de estado, o círculo desliza pela régua** até a posição nova. O gestor vê o deslocamento, e não só o número final.
- É a mesma régua do laudo em PDF: quem vê o painel reconhece o laudo, e vice-versa.

### 3.3 Forest plot das odds ratios (lente Por quê)

**Escolha:** pontos com IC numa **escala logarítmica**, com uma linha vertical em OR = 1.

**Por quê o log:** OR é uma razão. Na escala linear, OR = 0,5 (metade da chance) ficaria colada no 1, e OR = 2 (o dobro) ficaria longe; no log as duas ficam **à mesma distância** do 1, como devem. Sem o log, o Apgar (48) esmagaria todos os outros fatores no canto esquerdo.

**Cor pela direção:** laranja se OR > 1 (risco), azul se OR < 1. Mesma lógica de todo o produto.

**Ordenado pelo valor**, para que o olho desça do maior risco ao menor sem ter que procurar.

**Rótulo depois do fim do IC**, para o número não cruzar a linha.

### 3.4 Histograma do peso (lente Por quê)

**Escolha:** duas curvas em degrau sobrepostas, com o eixo em **% de cada grupo**.

**Alternativa descartada:** barras sobrepostas e opacas, como nos gráficos originais do notebook de ML.

**Por quê:**
- **Contorno forte com preenchimento quase transparente** (8% de opacidade). Barras opacas escondem uma à outra, e a mistura de laranja com azul gera um marrom que parece uma terceira categoria. Com o contorno, as duas formas ficam legíveis inteiras.
- **% do grupo, e não contagem:** compara a *forma* das distribuições mesmo que os grupos tivessem tamanhos diferentes.
- A **faixa de baixo peso** é um sombreado neutro atrás dos dados (camada inferior), com um rótulo discreto: dá contexto clínico sem competir com as curvas.
- **A mediana vira uma linha na cor do grupo**, com o rótulo direto ao lado. Isso dispensa legenda: o nome do grupo está escrito junto da sua curva.

### 3.5 Barras agrupadas (idade gestacional e Apgar)

- **Barras, porque as categorias são faixas discretas e ordenadas.** Com poucas categorias, comparar o comprimento de barras vizinhas é o mais preciso.
- **% de cada grupo**, pelo mesmo motivo do histograma.
- **Cantos levemente arredondados (4 px) e 2 px de espaço entre as barras**, em vez de borda. Separam as barras sem adicionar linhas.
- **O rótulo de valor fica acima da barra e o eixo y sai.** Com o número escrito, o eixo é redundante, e tirar a grade limpa o gráfico.

### 3.6 Mapa de calor peso × semanas (lente Por quê)

- **Duas variáveis ordinais cruzadas pedem uma matriz.** A cor mostra o padrão diagonal (pequeno e prematuro = quase sempre óbito) de uma vez.
- **O valor escrito em cada célula**, porque cor sozinha é imprecisa para ler números (Cleveland e McGill: saturação é das codificações menos precisas).
- **Células com menos de 30 bebês ficam brancas, com "n < 30".** Melhor um vazio honesto que um 100% vindo de 2 casos.
- **Eixo das semanas no topo:** a matriz se lê como uma tabela, com o cabeçalho em cima.

### 3.7 Linha do pré-natal (lente Por quê)

- **Linha com marcadores**, porque o número de consultas é uma sequência ordenada e a pergunta é a tendência.
- **Duas referências com papéis diferentes:**
  - a horizontal **cinza** marca 50%, a média da amostra, que existe só por construção;
  - a vertical **azul** marca 6 consultas, o mínimo do Ministério da Saúde. É azul porque é o lado "protetor".
- **Só dois rótulos de valor (84% e 33%)**, os mesmos citados no título.

### 3.8 Halteres: o estado contra o Brasil (lente Estado)

**Escolha:** um *dumbbell plot*, com dois pontos ligados por uma linha.

**Alternativa descartada:** barras agrupadas (estado ao lado do Brasil).

**Por quê:**
- A pergunta é sobre **diferença**. No haltere, o comprimento da linha *é* a diferença, e a posição do ponto laranja (à esquerda ou à direita do cinza) diz o sentido.
- Barras agrupadas obrigariam o olho a comparar a altura de duas barras e calcular a diferença de cabeça.
- Ocupa metade do espaço de barras agrupadas e não precisa do eixo no zero.
- **O rótulo do estado fica sempre do lado de fora do haltere**, nunca sobre o eixo, com uma regra no código.

### 3.9 Barras da parcela atribuível, com um traço para o Brasil (lente Estado)

**Escolha:** a barra é o estado e um traço preto vertical marca o valor do Brasil (estilo *bullet graph*, de Few).

**Por quê:**
- Aqui o dado é uma **quantidade** ("quanto dos óbitos está associado"), e quantidade se lê bem em comprimento de barra a partir do zero.
- O traço do Brasil é uma referência que não ocupa espaço: o gestor vê na hora se a barra "passa do traço".
- **O rótulo traz a % e o número absoluto** (≈ 83 óbitos). Percentual sozinho não mobiliza orçamento; número de bebês mobiliza.

### 3.10 Alertas (lente Estado e laudo)

- **Faixa com borda laranja à esquerda e fundo laranja bem claro:** chama a atenção sem ser um "erro" vermelho.
- **Texto gerado por regras fixas e transparentes** (por exemplo, "o IC inteiro está acima do Brasil" ou "diferença maior que 5 pontos percentuais"). Não há modelo de linguagem: a mesma entrada sempre gera a mesma frase.

## 4. Decisões do laudo (PDF)

- **A4 em retrato, duas páginas**, com o formato de documento de secretaria:
  - a página 1 responde "como estamos?" (KPIs, mapa, régua, alertas);
  - a página 2 responde "onde agir?" e traz o método.
- **A régua (strip plot) com as 27 taxas** substitui o ranking completo, que não caberia na página. Ela mostra a posição relativa numa só linha: o estado com contorno preto e o IC, os extremos nomeados e o Brasil marcado.
- **Faixa de cabeçalho cinza** com o nome do produto em laranja: identidade visual igual à do painel.
- **"Método em uma frase por número"** no fim: cada número do laudo tem uma frase que explica de onde veio, para que o documento se sustente sozinho, longe do painel.
- **A fonte vai embutida no PDF** (TTF), e o texto é selecionável e pesquisável.

## 5. O que deixamos de fora, e por quê

| Ideia | Por que não |
|---|---|
| Mapa por município | ~10 registros por município: taxas instáveis demais. Mostrar daria falsa precisão. |
| Gráfico de pizza ou rosca | Comparar ângulos é pior que comparar comprimentos (Cleveland e McGill). |
| Dois eixos y | Inventa correlações: o alinhamento das escalas é arbitrário. |
| Tema escuro | O painel vai para projetor e impressão; o fundo branco rende melhor nos dois. |
| Animação decorativa (entradas giratórias, efeitos de "pulo") | Só animamos o que muda no dado (seção 1.3). Movimento sem significado distrai e atrasa a leitura. |
| Rolagem e abas empilhadas | A comparação entre gráficos passaria a depender da memória (seção 1.1). |
| Paleta de arco-íris no mosaico | Ordem não intuitiva e fronteiras falsas entre as cores. |

## Referências

- Brewer, C. A. (2003). ColorBrewer: color advice for maps. colorbrewer2.org.
- Cleveland, W. S.; McGill, R. (1984). Graphical perception. *Journal of the American Statistical Association*, 79(387), 531–554.
- Few, S. (2006). *Information Dashboard Design*. O'Reilly.
- Heer, J.; Robertson, G. (2007). Animated transitions in statistical data graphics. *IEEE TVCG*, 13(6), 1240–1247.
- Knaflic, C. N. (2015). *Storytelling with Data*. Wiley.
- Machado, G. M.; Oliveira, M. M.; Fernandes, L. A. F. (2009). A physiologically-based model for simulation of color vision deficiency. *IEEE TVCG*, 15(6).
- Mantel, N.; Haenszel, W. (1959). Statistical aspects of the analysis of data from retrospective studies of disease. *JNCI*, 22(4).
- Miettinen, O. S. (1974). Proportion of disease caused or prevented by a given exposure. *American Journal of Epidemiology*, 99(5).
- Muth, L. C. (2020). How your colorblind and colorweak readers see your colors. Datawrapper Blog.
- Roberts, J. C. (2007). State of the art: coordinated & multiple views in exploratory visualization. *CMV 2007*, IEEE.
- Shneiderman, B. (1996). The eyes have it: a task by data type taxonomy for information visualizations. *IEEE Symposium on Visual Languages*.
- Tufte, E. R. (1983). *The Visual Display of Quantitative Information*. Graphics Press.
- Wilke, C. O. (2019). *Fundamentals of Data Visualization*. O'Reilly.
