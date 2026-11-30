"""Modelo de referência do NeoVigia: medidas epidemiológicas a partir de uma
amostra caso-controle.

1. Odds ratio (OR) com IC de 95% (método de Woolf). Válida em caso-controle.
2. Taxa de mortalidade neonatal (TMN) estimada por UF. Como os sobreviventes
   são uma amostra aleatória simples de todos os sobreviventes do país, cada
   sobrevivente da amostra "representa" 1/f nascidos vivos, com
   f = n_sobreviventes_amostra / (NV_Brasil - óbitos). Os óbitos do linkage são
   a contagem completa, então TMN_UF = óbitos_UF / (óbitos_UF + sobrev_UF / f).
3. Fração atribuível populacional (FAP) de Miettinen, a fórmula própria para
   caso-controle: FAP = p_c x (OR - 1) / OR, onde p_c é a proporção de óbitos
   expostos. Lê-se "parcela dos óbitos associada ao fator", sem causalidade.
   A OR usada aqui é a de Mantel-Haenszel, ajustada pela faixa de idade
   gestacional: gestações curtas têm menos tempo para consultas, e sem esse
   ajuste o peso do pré-natal sairia inflado (OR bruta 5,0 contra 1,8 ajustada).
   O resultado é uma estimativa conservadora.
"""
from dataclasses import dataclass

import numpy as np
import pandas as pd

from . import config as cfg
from .dados import base_ecvd, base_territorio

Z = 1.96


# ------------------------------------------------------------------ fatores
def fatores_ecvd(df: pd.DataFrame) -> dict[str, pd.Series]:
    """Os 11 fatores do forest plot do ECVD (série booleana; NaN = ignorado)."""
    def b(cond, valido):
        return cond.where(valido)
    idade = df["IDADEMAE"]
    return {
        "Apgar no 5º min < 7": b(df["APGAR5"] < 7, df["APGAR5"].notna()),
        "Anomalia congênita": b(df["IDANOMAL"] == 1, df["IDANOMAL"].notna()),
        "Peso < 2.500 g": b(df["PESO"] < 2500, df["PESO"].notna()),
        "Prematuro (< 37 sem.)": b(df["GESTACAO"] <= 4, df["GESTACAO"].notna()),
        "Apresentação não cefálica": b(df["TPAPRESENT"].isin([2, 3]), df["TPAPRESENT"].notna()),
        "< 6 consultas de pré-natal": b(df["CONSPRENAT"] < 6, df["CONSPRENAT"].notna()),
        "Gravidez múltipla": b(df["GRAVIDEZ"] >= 2, df["GRAVIDEZ"].notna()),
        "Mãe < 20 anos": b(idade < 20, idade.notna() & (idade < 35)),
        "Sexo masculino": b(df["SEXO"] == 1, df["SEXO"].notna()),
        "Mãe ≥ 35 anos": b(idade >= 35, idade.notna() & (idade >= 20)),
        "Parto cesáreo": b(df["PARTO"] == 2, df["PARTO"].notna()),
    }


def fatores_acionaveis(df: pd.DataFrame) -> dict[str, pd.Series]:
    """Fatores sobre os quais a gestão tem alavanca direta (rede e atenção básica)."""
    def b(cond, valido):
        return cond.where(valido)
    return {
        "Pré-natal com menos de 6 consultas": b(df["CONSPRENAT"] < 6, df["CONSPRENAT"].notna()),
        "Pré-natal iniciado após o 3º mês": b(df["MESPRENAT"] > 3, df["MESPRENAT"].notna()),
        "Mãe adolescente (< 20 anos)": b(df["IDADEMAE"] < 20, df["IDADEMAE"].notna()),
        "Nascimento fora do hospital": b(df["LOCNASC"] != 1, df["LOCNASC"].notna()),
    }


def fatores_clinicos(df: pd.DataFrame) -> dict[str, pd.Series]:
    """Perfil clínico do recém-nascido: marcadores de gravidade, não de gestão."""
    def b(cond, valido):
        return cond.where(valido)
    return {
        "Prematuro (< 37 sem.)": b(df["GESTACAO"] <= 4, df["GESTACAO"].notna()),
        "Peso < 2.500 g": b(df["PESO"] < 2500, df["PESO"].notna()),
        "Apgar no 5º min < 7": b(df["APGAR5"] < 7, df["APGAR5"].notna()),
        "Anomalia congênita": b(df["IDANOMAL"] == 1, df["IDANOMAL"].notna()),
    }


# ------------------------------------------------------------------ odds ratio
@dataclass
class OR:
    fator: str
    valor: float
    ic_inf: float
    ic_sup: float
    p_casos: float      # proporção de óbitos expostos
    p_controles: float  # proporção de sobreviventes expostos
    n: int


def odds_ratio(exposto: pd.Series, obito: pd.Series, nome: str = "") -> OR:
    m = exposto.notna()
    x = exposto[m].astype(bool).to_numpy()
    y = obito[m].to_numpy()
    a = np.sum(x & (y == 1)) + 0.5   # correção de Haldane: evita divisão por zero
    b = np.sum(x & (y == 0)) + 0.5
    c = np.sum(~x & (y == 1)) + 0.5
    d = np.sum(~x & (y == 0)) + 0.5
    orv = (a * d) / (b * c)
    se = np.sqrt(1 / a + 1 / b + 1 / c + 1 / d)
    return OR(nome, orv, orv * np.exp(-Z * se), orv * np.exp(Z * se),
              (a - .5) / (a + c - 1), (b - .5) / (b + d - 1), int(m.sum()))


def or_mantel_haenszel(exposto: pd.Series, obito: pd.Series, estrato: pd.Series) -> float:
    """OR combinada entre estratos (aqui, faixas de idade gestacional)."""
    m = exposto.notna() & estrato.notna()
    num = den = 0.0
    for _, idx in exposto[m].groupby(estrato[m]).groups.items():
        x = exposto[idx].astype(bool).to_numpy()
        y = obito[idx].to_numpy()
        n = len(idx)
        a = np.sum(x & (y == 1)); b = np.sum(x & (y == 0))
        c = np.sum(~x & (y == 1)); d = np.sum(~x & (y == 0))
        num += a * d / n
        den += b * c / n
    return num / den


def tabela_or(df: pd.DataFrame, fatores: dict) -> pd.DataFrame:
    linhas = [odds_ratio(v, df["obito"], k).__dict__ for k, v in fatores.items()]
    return pd.DataFrame(linhas).sort_values("valor", ascending=True).reset_index(drop=True)


# ------------------------------------------------------------------ taxas
def _fracao_amostral(df: pd.DataFrame) -> float:
    obitos = (df["obito"] == 1).sum()
    sobrev = (df["obito"] == 0).sum()
    return sobrev / (cfg.NV_BRASIL_2023 - obitos)


def classe_razao(r: float) -> str:
    for lim, nome in zip(cfg.LIMITES_RAZAO, cfg.CLASSES):
        if r < lim:
            return nome
    return cfg.CLASSES[-1]


def taxas_uf() -> pd.DataFrame:
    """TMN estimada (por mil nascidos vivos) e IC 95% para as 27 UFs."""
    df = base_territorio()
    f = _fracao_amostral(df)
    g = df.groupby("uf")["obito"].agg(obitos="sum", total="count")
    g["sobrev_amostra"] = g["total"] - g["obitos"]
    g["nv_estimados"] = g["obitos"] + g["sobrev_amostra"] / f
    # IC pela chance (odds) com escala log: var(log odds) ≈ 1/a + 1/b
    odds = g["obitos"] / (g["sobrev_amostra"] / f)
    se = np.sqrt(1 / g["obitos"] + 1 / g["sobrev_amostra"])
    for nome, o in [("tmn", odds), ("ic_inf", odds * np.exp(-Z * se)), ("ic_sup", odds * np.exp(Z * se))]:
        g[nome] = 1000 * o / (1 + o)
    br = brasil()
    g["razao"] = g["tmn"] / br["tmn"]
    g["classe"] = g["razao"].map(classe_razao)
    g["nome"] = [next(v[1] for v in cfg.UFS.values() if v[0] == uf) for uf in g.index]
    g["regiao"] = [next(v[2] for v in cfg.UFS.values() if v[0] == uf) for uf in g.index]
    g = g.sort_values("tmn", ascending=False)
    g["posicao"] = np.arange(1, len(g) + 1)
    return g.reset_index()


def brasil() -> dict:
    df = base_territorio()
    obitos = int((df["obito"] == 1).sum())
    tmn = 1000 * obitos / cfg.NV_BRASIL_2023
    return {
        "obitos": obitos,
        "tmn": tmn,
        "tmn_oficial": 1000 * cfg.OBITOS_NEO_OFICIAL_2023 / cfg.NV_BRASIL_2023,
    }


# ------------------------------------------------------------------ perfil e FAP
def perfil_obitos(df: pd.DataFrame, fatores: dict) -> pd.Series:
    """% dos óbitos que têm cada característica (ignorando os 'ignorados')."""
    obitos = df["obito"] == 1
    return pd.Series({k: 100 * v[obitos].dropna().astype(bool).mean() for k, v in fatores.items()})


def fracao_atribuivel(uf: str | None = None) -> pd.DataFrame:
    """FAP dos fatores acionáveis: OR nacional ajustada (estável) x p_c da UF."""
    df = base_territorio()
    or_br = pd.Series({k: or_mantel_haenszel(v, df["obito"], df["GESTACAO"])
                       for k, v in fatores_acionaveis(df).items()}, name="valor").to_frame()
    alvo = df if uf is None else df[df["uf"] == uf]
    p_c = perfil_obitos(alvo, fatores_acionaveis(alvo)) / 100
    n_obitos = int((alvo["obito"] == 1).sum())
    out = pd.DataFrame({"p_obitos": p_c, "or_brasil": or_br["valor"]})
    out["fap"] = out["p_obitos"] * (out["or_brasil"] - 1) / out["or_brasil"]
    out["fap"] = out["fap"].clip(lower=0)
    out["obitos_associados"] = out["fap"] * n_obitos
    return out


def resumo_uf(uf: str) -> dict:
    t = taxas_uf().set_index("uf")
    linha = t.loc[uf]
    df = base_territorio()
    sub = df[df["uf"] == uf]
    fap = fracao_atribuivel(uf)
    fap_br = fracao_atribuivel(None)
    clin_uf = perfil_obitos(sub, fatores_clinicos(sub))
    clin_br = perfil_obitos(df, fatores_clinicos(df))
    acao_uf = perfil_obitos(sub, fatores_acionaveis(sub))
    acao_br = perfil_obitos(df, fatores_acionaveis(df))
    return {
        "uf": uf, "nome": linha["nome"], "regiao": linha["regiao"],
        "tmn": linha["tmn"], "ic_inf": linha["ic_inf"], "ic_sup": linha["ic_sup"],
        "razao": linha["razao"], "classe": linha["classe"], "posicao": int(linha["posicao"]),
        "obitos": int(linha["obitos"]), "nv_estimados": linha["nv_estimados"],
        "fap": fap, "fap_br": fap_br,
        "clin_uf": clin_uf, "clin_br": clin_br, "acao_uf": acao_uf, "acao_br": acao_br,
        "tmn_brasil": brasil()["tmn"],
    }


def alertas(r: dict) -> list[str]:
    """Frases automáticas do laudo, geradas por regras simples e explícitas."""
    msgs = []
    pct = 100 * (r["razao"] - 1)
    if r["ic_inf"] > r["tmn_brasil"]:
        msgs.append(f"A taxa estimada está {pct:.0f}% acima da média nacional, e o intervalo de confiança inteiro fica acima dela.")
    elif r["ic_sup"] < r["tmn_brasil"]:
        msgs.append(f"A taxa estimada está {abs(pct):.0f}% abaixo da média nacional, e o intervalo de confiança inteiro fica abaixo dela.")
    else:
        msgs.append("O intervalo de confiança da taxa inclui a média nacional: a diferença para o Brasil pode ser só variação da amostra.")
    fap, fap_br = r["fap"], r["fap_br"]
    top = fap["fap"].idxmax()
    msgs.append(f"Entre os fatores acionáveis, o de maior peso é “{top.lower()}”: cerca de {100*fap.loc[top,'fap']:.0f}% dos óbitos (≈ {fap.loc[top,'obitos_associados']:.0f} em 2023).")
    for fator in r["acao_uf"].index:
        v_uf, v_br = r["acao_uf"][fator], r["acao_br"][fator]
        if v_uf - v_br >= 5:
            msgs.append(f"{fator}: {v_uf:.0f}% dos óbitos do estado, contra {v_br:.0f}% no Brasil "
                        f"({v_uf - v_br:.0f} pontos percentuais a mais).".replace(".", ",", 0))
    clin = (r["clin_uf"] - r["clin_br"]).idxmax()
    if r["clin_uf"][clin] - r["clin_br"][clin] >= 5:
        msgs.append(f"No perfil clínico, “{clin.lower()}” aparece em {r['clin_uf'][clin]:.0f}% dos óbitos do estado, "
                    f"contra {r['clin_br'][clin]:.0f}% no Brasil.")
    return msgs
