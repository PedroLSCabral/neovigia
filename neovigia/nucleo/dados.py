"""Carga e limpeza das duas bases do projeto.

- base ECVD (neonatal_df.csv): 48.982 nascidos vivos (24.491 óbitos neonatais e
  24.491 sobreviventes sorteados). É a base do Estudo de Caso e alimenta a aba
  "Por quê", para que os números do produto sejam os mesmos da fase 2.
- base territorial (neo_analise.csv): 45.590 registros da segunda versão do
  linkage SIM x SINASC. Tem o município de residência da mãe e alimenta as abas
  "Onde", "Meu estado" e os laudos.

Nas duas, os sobreviventes foram sorteados ao acaso entre todos os nascidos
vivos de 2023 que não morreram, por isso a proporção de óbitos (50%) é uma
construção da amostra e não uma taxa.
"""
from functools import lru_cache

import numpy as np
import pandas as pd

from . import config as cfg

CATEGORICAS_9 = ["GESTACAO", "GRAVIDEZ", "PARTO", "IDANOMAL", "TPAPRESENT", "SEXO", "LOCNASC"]
NUMERICAS_99 = ["IDADEMAE", "APGAR5", "CONSPRENAT", "SEMAGESTAC", "MESPRENAT"]
NUMERICAS = CATEGORICAS_9 + NUMERICAS_99 + ["PESO"]

FAIXAS_PESO = [0, 1000, 1500, 2500, 4000, 10_000]
ROTULOS_PESO = ["< 1.000 g", "1.000–1.499 g", "1.500–2.499 g", "2.500–3.999 g", "≥ 4.000 g"]
ROTULOS_GESTACAO = {1: "< 22", 2: "22–27", 3: "28–31", 4: "32–36", 5: "37–41", 6: "≥ 42"}
FAIXAS_APGAR = [-1, 3, 6, 10]
ROTULOS_APGAR = ["0–3", "4–6", "7–10"]


def _limpar(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    for c in NUMERICAS:
        if c in df.columns:
            df[c] = pd.to_numeric(df[c], errors="coerce")
    # Códigos de "ignorado" do SINASC viram ausentes (não números falsos).
    for c in CATEGORICAS_9:
        if c in df.columns:
            df.loc[df[c] == 9, c] = np.nan
    for c in NUMERICAS_99:
        if c in df.columns:
            df.loc[df[c] >= 99, c] = np.nan
    df["obito"] = pd.to_numeric(df["obitos_neo"]).astype(int)
    df["faixa_peso"] = pd.cut(df["PESO"], FAIXAS_PESO, right=False, labels=ROTULOS_PESO)
    df["faixa_gestacao"] = df["GESTACAO"].map(ROTULOS_GESTACAO)
    df["faixa_apgar"] = pd.cut(df["APGAR5"], FAIXAS_APGAR, labels=ROTULOS_APGAR)
    return df


@lru_cache(maxsize=1)
def base_ecvd() -> pd.DataFrame:
    return _limpar(pd.read_csv(cfg.BASE_ECVD, dtype=str))


@lru_cache(maxsize=1)
def base_territorio() -> pd.DataFrame:
    df = pd.read_csv(cfg.BASE_TERRITORIO, sep=";", dtype=str, encoding="utf-8-sig")
    df = _limpar(df)
    # CODMUNRES veio com um zero à esquerda (7 dígitos); os 2 primeiros do
    # código IBGE de 6 dígitos são a UF.
    cod = df["CODMUNRES"].str.lstrip("0").str.zfill(6)
    df["cod_uf"] = cod.str[:2]
    df = df[df["cod_uf"].isin(cfg.UFS)].copy()
    df["uf"] = df["cod_uf"].map(lambda c: cfg.UFS[c][0])
    df["regiao"] = df["cod_uf"].map(lambda c: cfg.UFS[c][2])
    return df
