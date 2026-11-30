"""Gera tudo o que o painel usa, a partir das duas bases.

    python gerar.py            # dados do painel + 27 laudos em PDF + prévias
    python gerar.py --rapido   # só os dados do painel (sem laudos)

Saídas:
- web/dados.js            os números do painel, num arquivo JavaScript
                          (abre direto do disco, sem servidor)
- saidas/laudos/*.pdf     um laudo por UF
- web/previas/*.png       miniaturas das duas páginas de cada laudo
"""
import json
import sys
from datetime import date

import numpy as np

from nucleo import config as cfg
from nucleo import dados, metricas as m

WEB = cfg.PASTA_APP / "web"
Z = 1.96


def wilson(k: int, n: int) -> tuple[float, float]:
    """IC 95% de Wilson para uma proporção (estável mesmo com n pequeno)."""
    if n == 0:
        return (0.0, 0.0)
    p = k / n
    den = 1 + Z**2 / n
    centro = (p + Z**2 / (2 * n)) / den
    meia = Z * np.sqrt(p * (1 - p) / n + Z**2 / (4 * n**2)) / den
    return (100 * (centro - meia), 100 * (centro + meia))


# Indicadores que o mosaico e o ranking podem mostrar. Todos comparados ao Brasil.
INDICADORES = [
    ("tmn", "Mortalidade neonatal", "Óbitos neonatais por mil nascidos vivos", "‰", None),
    ("pre6", "Menos de 6 consultas", "% dos óbitos com menos de 6 consultas de pré-natal", "%",
     lambda d: (d["CONSPRENAT"] < 6).where(d["CONSPRENAT"].notna())),
    ("tardio", "Pré-natal tardio", "% dos óbitos com pré-natal iniciado após o 3º mês", "%",
     lambda d: (d["MESPRENAT"] > 3).where(d["MESPRENAT"].notna())),
    ("adol", "Mãe adolescente", "% dos óbitos de filhos de mães com menos de 20 anos", "%",
     lambda d: (d["IDADEMAE"] < 20).where(d["IDADEMAE"].notna())),
    ("fora", "Fora do hospital", "% dos óbitos de bebês nascidos fora do hospital", "%",
     lambda d: (d["LOCNASC"] != 1).where(d["LOCNASC"].notna())),
    ("prem", "Prematuridade", "% dos óbitos de bebês prematuros (< 37 semanas)", "%",
     lambda d: (d["GESTACAO"] <= 4).where(d["GESTACAO"].notna())),
]


def _proporcao(serie):
    s = serie.dropna().astype(bool)
    return int(s.sum()), int(len(s))


def bloco_territorio() -> dict:
    df = dados.base_territorio()
    obitos = df[df["obito"] == 1]
    taxas = m.taxas_uf().set_index("uf")
    bra = m.brasil()

    indicadores = []
    for chave, nome, descr, unid, fn in INDICADORES:
        if chave == "tmn":
            br_val = bra["tmn"]
        else:
            k, n = _proporcao(fn(obitos))
            br_val = 100 * k / n
        indicadores.append({"id": chave, "nome": nome, "descricao": descr, "unidade": unid,
                            "brasil": round(br_val, 3)})

    fap_br = m.fracao_atribuivel(None)
    clin_br = m.perfil_obitos(df, m.fatores_clinicos(df))
    acao_br = m.perfil_obitos(df, m.fatores_acionaveis(df))

    ufs = []
    for cod, (sigla, nome, regiao) in cfg.UFS.items():
        t = taxas.loc[sigla]
        sub = df[df["uf"] == sigla]
        ob = sub[sub["obito"] == 1]
        valores = {"tmn": {"v": round(t["tmn"], 3), "inf": round(t["ic_inf"], 3), "sup": round(t["ic_sup"], 3)}}
        for chave, _, _, _, fn in INDICADORES[1:]:
            k, n = _proporcao(fn(ob))
            inf, sup = wilson(k, n)
            valores[chave] = {"v": round(100 * k / n, 3), "inf": round(inf, 3), "sup": round(sup, 3), "n": n}
        r = m.resumo_uf(sigla)
        fap = r["fap"]
        col, lin = cfg.MOSAICO[sigla]
        ufs.append({
            "sigla": sigla, "nome": nome, "regiao": regiao, "col": col, "lin": lin,
            "valores": valores,
            "posicao": int(t["posicao"]), "obitos": int(t["obitos"]),
            "nv": int(round(t["nv_estimados"], -2)), "razao": round(t["razao"], 4),
            "fap": [{"fator": f, "fap": round(100 * fap.loc[f, "fap"], 2),
                     "obitos": round(float(fap.loc[f, "obitos_associados"]), 1),
                     "brasil": round(100 * fap_br.loc[f, "fap"], 2)} for f in fap.sort_values("fap", ascending=False).index],
            "perfil": [{"grupo": "Gravidade", "fator": f, "uf": round(r["clin_uf"][f], 2), "brasil": round(clin_br[f], 2)} for f in clin_br.index]
                      + [{"grupo": "Linha de cuidado", "fator": f, "uf": round(r["acao_uf"][f], 2), "brasil": round(acao_br[f], 2)} for f in acao_br.index],
            "alertas": m.alertas(r),
        })
    return {
        "indicadores": indicadores, "ufs": ufs,
        "brasil": {"tmn": round(bra["tmn"], 3), "tmn_oficial": round(bra["tmn_oficial"], 3),
                   "obitos": bra["obitos"], "obitos_oficial": cfg.OBITOS_NEO_OFICIAL_2023,
                   "nv": cfg.NV_BRASIL_2023},
        "registros": int(len(df)),
    }


def bloco_ecvd() -> dict:
    de = dados.base_ecvd()
    tab = m.tabela_or(de, m.fatores_ecvd(de)).sort_values("valor", ascending=False)
    forest = [{"fator": r.fator, "or": round(r.valor, 3), "inf": round(r.ic_inf, 3), "sup": round(r.ic_sup, 3),
               "p_obitos": round(100 * r.p_casos, 2), "p_sobrev": round(100 * r.p_controles, 2)} for r in tab.itertuples()]

    bins = np.arange(0, 5251, 150)
    peso = {"bordas": bins.tolist(), "grupos": {}}
    for val, nome in [(0, "sobrevivente"), (1, "obito")]:
        x = de.loc[de["obito"] == val, "PESO"].dropna()
        h, _ = np.histogram(x.clip(upper=5249), bins=bins)
        peso["grupos"][nome] = {"pct": (100 * h / h.sum()).round(3).tolist(), "mediana": float(x.median())}

    def barras(col, ordem):
        out = {}
        for val, nome in [(0, "sobrevivente"), (1, "obito")]:
            s = de.loc[de["obito"] == val, col].dropna()
            out[nome] = (100 * s.value_counts(normalize=True).reindex(ordem).fillna(0)).round(2).tolist()
        return {"categorias": ordem, **out}

    gest = barras("faixa_gestacao", list(dados.ROTULOS_GESTACAO.values()))
    apgar = barras("faixa_apgar", dados.ROTULOS_APGAR)

    g = de.dropna(subset=["faixa_peso", "faixa_gestacao"]).groupby(["faixa_peso", "faixa_gestacao"], observed=True)["obito"]
    prop = g.mean().unstack().reindex(index=dados.ROTULOS_PESO, columns=list(dados.ROTULOS_GESTACAO.values()))
    n = g.size().unstack().reindex(index=dados.ROTULOS_PESO, columns=list(dados.ROTULOS_GESTACAO.values())).fillna(0)
    calor = {"linhas": dados.ROTULOS_PESO, "colunas": list(dados.ROTULOS_GESTACAO.values()),
             "valores": [[None if n.iloc[i, j] < 30 else round(100 * prop.iloc[i, j], 1) for j in range(prop.shape[1])]
                         for i in range(prop.shape[0])]}

    c = de["CONSPRENAT"].clip(upper=15)
    gp = de.assign(c=c).dropna(subset=["c"]).groupby("c")["obito"].agg(["mean", "size"])
    prenatal = [{"consultas": int(k), "pct": round(100 * v["mean"], 2), "n": int(v["size"])} for k, v in gp.iterrows()]

    return {"forest": forest, "peso": peso, "gestacao": gest, "apgar": apgar, "calor": calor,
            "prenatal": prenatal, "registros": int(len(de)),
            "obitos": int((de["obito"] == 1).sum())}


def main():
    rapido = "--rapido" in sys.argv
    pacote = {"gerado_em": date.today().isoformat(), "territorio": bloco_territorio(), "ecvd": bloco_ecvd(),
              "cores": {"obito": cfg.OBITO, "sobrevivente": cfg.SOBREVIVENTE, "brasil": cfg.BRASIL,
                        "divergente": cfg.DIVERGENTE, "limites": cfg.LIMITES_RAZAO,
                        "sequencial": cfg.SEQUENCIAL_LARANJA}}
    WEB.mkdir(exist_ok=True)
    conteudo = json.dumps(pacote, ensure_ascii=False, separators=(",", ":"))
    (WEB / "dados.js").write_text("// Gerado por gerar.py. Não edite à mão.\nwindow.NEOVIGIA = " + conteudo + ";\n",
                                  encoding="utf-8")
    print(f"✓ web/dados.js ({len(conteudo) / 1024:.0f} KB)")
    if rapido:
        return

    import io
    from PIL import Image
    from laudo import gerar_laudo
    cfg.SAIDA_LAUDOS.mkdir(parents=True, exist_ok=True)
    previas = WEB / "previas"
    previas.mkdir(exist_ok=True)
    for uf in sorted(u[0] for u in cfg.UFS.values()):
        pdf, pngs = gerar_laudo(uf, com_previa=True)
        (cfg.SAIDA_LAUDOS / f"laudo_neovigia_{uf}.pdf").write_bytes(pdf)
        for i, png in enumerate(pngs, start=1):  # WebP: ~10x menor que PNG, mesma nitidez na tela
            Image.open(io.BytesIO(png)).convert("RGB").save(previas / f"{uf}-{i}.webp", "WEBP", quality=82)
        print(f"✓ laudo e prévias de {uf}")


if __name__ == "__main__":
    main()
