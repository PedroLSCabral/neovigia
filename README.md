# NeoPredict · mortalidade neonatal no Brasil (SIM × SINASC 2023)

Projeto em três fases sobre óbitos neonatais (0 a 27 dias de vida), feito na UFPB (Ciência de Dados e Inteligência Artificial).

**Autores:** Júlia Moraes · Luiz Eduardo · Pedro Lucas

| Fase | Disciplina | O que tem | Pasta |
|---|---|---|---|
| 0 | Linkage | Linkage probabilístico SIM × SINASC (Fellegi-Sunter, `recordlinkage`) | `fase0_linkage/` |
| 1 | Aprendizado de Máquina | Análise exploratória e modelos (rede neural, árvore, SVM) | `fase1_ml/` |
| 2 | Visualização de Dados · ECVD | Estudo de caso exploratório (relatório e slides) | — |
| 3 | Visualização de Dados · PFVD | **NeoVigia**: painel em tela única (D3) e laudo automatizado para gestores de saúde | `neovigia/` |

## NeoVigia (Projeto Final)

O NeoVigia é um painel de vigilância da mortalidade neonatal para secretarias de saúde. Tudo cabe em uma tela, sem rolagem. O mapa em mosaico das 27 UFs é o seletor do painel inteiro: clicar num estado atualiza o ranking, a lente do estado e o laudo, com transições animadas.

| Lente | Pergunta | Base |
|---|---|---|
| 1 · Onde | Onde os bebês morrem mais? Seis indicadores no mapa e no ranking com IC 95% | linkage com município |
| 2 · Estado | O que pesa no estado escolhido e onde a gestão pode agir | linkage com município |
| 3 · Por quê | Quais fatores se associam ao óbito (os gráficos do ECVD, revisados) | base do ECVD |
| 4 · Laudo | O PDF de duas páginas do estado escolhido | — |

### Como abrir

Dê duplo clique em `neovigia/abrir_painel.bat`, ou abra `neovigia/web/index.html` no navegador. O painel não precisa de servidor nem de internet: D3, dados e fontes estão na própria pasta.

Atalhos: `1`–`4` trocam a lente, `←` `→` trocam o estado, clique duplo num estado abre a lente do estado.

### Online

O painel é publicado no GitHub Pages: https://pedrolscabral.github.io/neovigia/

A publicação é automática. Cada push na `main` que mexa em `neovigia/web/`, nas fontes ou nos laudos roda o workflow `.github/workflows/pages.yml`. O site leva só o painel, as fontes e os 27 laudos; as bases CSV não vão para o site.

### Como regenerar os dados e os laudos

```bash
cd neovigia
pip install -r requirements.txt
python gerar.py            # web/dados.js + 27 laudos em PDF + prévias
python gerar.py --rapido   # só web/dados.js
```

### Estrutura

```
neovigia/
├── abrir_painel.bat       # abre o painel no navegador padrão
├── gerar.py               # exporta os dados do painel, os laudos e as prévias
├── laudo.py               # gerador do laudo em PDF (matplotlib)
├── nucleo/
│   ├── config.py          # identidade visual (cores, fontes, tamanhos) e constantes
│   ├── dados.py           # carga e limpeza das duas bases
│   ├── metricas.py        # taxas por UF, odds ratio, Mantel-Haenszel, fração atribuível, alertas
│   └── formato.py         # números no padrão brasileiro e contraste de texto
├── web/
│   ├── index.html         # o painel (estrutura)
│   ├── estilo.css         # o painel (visual)
│   ├── painel.js          # o painel (D3: mosaico, ranking, lentes, transições)
│   ├── dados.js           # gerado por gerar.py
│   ├── previas/           # miniaturas dos laudos (gerado)
│   └── vendor/d3.min.js   # D3 v7, incluído para funcionar sem internet
├── static/fontes/         # Inter (licença OFL), no painel e no PDF
└── saidas/laudos/         # os 27 laudos em PDF
dados/
├── neonatal_df.csv        # base do ECVD (48.982 registros)
└── neo_analise.csv        # linkage v2 com município de residência (45.590 registros)
docs/
└── decisoes_visuais.md    # cada escolha estética e a sua justificativa
```

### Método, em resumo

- **Bases.** As duas vêm do linkage SIM × SINASC 2023 e têm metade óbitos e metade sobreviventes **sorteados ao acaso entre todos os nascidos vivos do país** (desenho caso-controle).
  - A aba *Por quê* usa a base do ECVD, para manter os números da fase 2.
  - O resto do painel usa a versão 2 do linkage, que tem o município de residência. 89,5% dos óbitos coincidem entre as duas versões.
- **Taxa por UF.** Cada sobrevivente sorteado representa cerca de 110 nascidos vivos (2.537.561 nascidos vivos no SINASC 2023 ÷ 22.795 sobreviventes na amostra). Então:
  - `TMN_UF = óbitos_UF / (óbitos_UF + sobreviventes_UF × 110) × 1000`;
  - o IC de 95% sai do log da chance.
- **Odds ratio** com IC de Woolf. Na aba do estado, usamos a **OR de Mantel-Haenszel**, ajustada pela idade gestacional.
- **Fração atribuível** de Miettinen: `% de óbitos expostos × (OR − 1) / OR`. Mede associação, não causa.
- **Validação.** A taxa nacional estimada (9,0 ‰) fica 7% acima da oficial (8,4 ‰, 21.224 óbitos segundo o Ministério da Saúde). O desvio é atribuído a pares falsos no linkage.

### Dados de origem

Os microdados do SIM (`DO23OPEN.csv`) e do SINASC (`SINASC_2023.csv`) são públicos no OpenDataSUS/DATASUS. Eles não estão no repositório por causa do tamanho, e só são necessários para refazer o linkage (`fase0_linkage/`).
