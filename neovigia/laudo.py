"""Laudo automatizado por UF (PDF, 2 páginas A4), em matplotlib.

Usa as mesmas métricas (nucleo.metricas) e a mesma identidade visual
(nucleo.config) do painel, para que laudo e painel digam a mesma coisa do
mesmo jeito. Uso:

    python laudo.py PB            # gera saidas/laudos/laudo_neovigia_PB.pdf
    python laudo.py --todos       # gera os 27 laudos
"""
import io
import sys
from datetime import date

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.backends.backend_pdf import PdfPages
from matplotlib.patches import FancyBboxPatch, Rectangle

from nucleo import config as cfg
from nucleo import metricas as m
from nucleo.formato import br, cor_texto_sobre

# Usa sempre a Inter que acompanha o projeto (TTF), mesmo que haja outra instalada.
font_manager.fontManager.ttflist = [f for f in font_manager.fontManager.ttflist if f.name != cfg.FONTE]
for arq in cfg.FONTES.glob("*.ttf"):
    font_manager.fontManager.addfont(str(arq))
plt.rcParams.update({
    "font.family": cfg.FONTE, "font.size": 10, "text.color": cfg.TEXTO,
    "axes.edgecolor": cfg.GRADE, "axes.labelcolor": cfg.TEXTO_2, "xtick.color": cfg.TEXTO_2,
    "ytick.color": cfg.TEXTO, "pdf.fonttype": 42,
})

A4 = (8.27, 11.69)
MARGEM = 0.07


def _texto(fig, x, y, s, **kw):
    fig.text(x, y, s, transform=fig.transFigure, **kw)


def _cabecalho(fig, r, pagina):
    fig.patches.append(Rectangle((0, 0.955), 1, 0.045, transform=fig.transFigure, color=cfg.FUNDO_2, zorder=0))
    _texto(fig, MARGEM, 0.972, "NEOVIGIA  ·  LAUDO DE VIGILÂNCIA NEONATAL", fontsize=8.5, weight="semibold", color=cfg.OBITO)
    _texto(fig, 1 - MARGEM, 0.972, f"{r['nome']} · página {pagina} de 2", fontsize=8.5, color=cfg.TEXTO_2, ha="right")


def _rodape(fig):
    _texto(fig, MARGEM, 0.025,
           "Fonte: SIM e SINASC 2023 (DATASUS), linkage probabilístico com amostra caso-controle. Taxas estimadas; ver método na página 2.\n"
           f"Gerado automaticamente pelo NeoVigia em {date.today():%d/%m/%Y}. Projeto Final de Visualização de Dados · UFPB.",
           fontsize=7.5, color=cfg.TEXTO_2, linespacing=1.5)


def _kpi(fig, x, y, w, h, rotulo, valor, detalhe):
    fig.patches.append(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=0.012",
                                      transform=fig.transFigure, color=cfg.FUNDO_2, zorder=0))
    _texto(fig, x + 0.015, y + h - 0.022, rotulo.upper(), fontsize=7.5, weight="medium", color=cfg.TEXTO_2)
    _texto(fig, x + 0.015, y + h * 0.36, valor, fontsize=20, weight="bold")
    _texto(fig, x + 0.015, y + 0.012, detalhe, fontsize=7.8, color=cfg.TEXTO_2)


def _mosaico(ax, taxas, uf):
    t = taxas.set_index("uf")
    for sig, (col, lin) in cfg.MOSAICO.items():
        cor = cfg.DIVERGENTE[t.loc[sig, "classe"]]
        foco = sig == uf
        ax.add_patch(Rectangle((col + .04, -lin + .04), .92, .92, facecolor=cor,
                               edgecolor=cfg.TEXTO if foco else "none", linewidth=2.2 if foco else 0))
        tc = cor_texto_sobre(cor)
        ax.text(col + .5, -lin + .6, sig, ha="center", va="center", fontsize=8.5, weight="bold", color=tc)
        ax.text(col + .5, -lin + .3, br(t.loc[sig, "tmn"]), ha="center", va="center", fontsize=6.8, color=tc)
    ax.set_xlim(-0.1, 6.1); ax.set_ylim(-7.6, 1.05); ax.set_aspect("equal"); ax.axis("off")
    rot = {"muito acima": "15% ou mais acima", "acima": "5% a 15% acima", "próximo": "até 5% de diferença",
           "abaixo": "5% a 15% abaixo", "muito abaixo": "15% ou mais abaixo"}
    x0 = 3.25
    ax.text(x0, -5.15, "Taxa em relação ao Brasil", fontsize=7.5, weight="semibold", va="top")
    for i, c in enumerate(cfg.CLASSES[::-1]):
        y = -5.7 - i * 0.4
        ax.add_patch(Rectangle((x0, y - .13), .26, .26, color=cfg.DIVERGENTE[c], lw=0))
        ax.text(x0 + .36, y, rot[c], fontsize=6.8, va="center", color=cfg.TEXTO_2)


def _faixa(ax, taxas, uf, tmn_br):
    """Strip plot: as 27 UFs numa régua, o estado em destaque, o Brasil como referência."""
    ax.axvline(tmn_br, color=cfg.BRASIL, lw=1.2, zorder=1)
    ax.text(tmn_br, 1.02, f"Brasil {br(tmn_br)}", transform=ax.get_xaxis_transform(), ha="center", va="bottom",
            fontsize=7.5, color=cfg.TEXTO_2)
    outros = taxas[taxas["uf"] != uf]
    ax.scatter(outros["tmn"], [0] * len(outros), s=46, color=[cfg.DIVERGENTE[c] for c in outros["classe"]],
               edgecolor="white", linewidth=0.8, zorder=2)
    alvo = taxas[taxas["uf"] == uf].iloc[0]
    ax.plot([alvo["ic_inf"], alvo["ic_sup"]], [0, 0], color=cfg.TEXTO, lw=1.6, zorder=3)
    ax.scatter([alvo["tmn"]], [0], s=120, color=cfg.DIVERGENTE[alvo["classe"]], edgecolor=cfg.TEXTO, linewidth=1.6, zorder=4)
    ax.annotate(f"{uf} {br(alvo['tmn'])}", (alvo["tmn"], 0), xytext=(0, -20), textcoords="offset points",
                ha="center", va="top", fontsize=8.5, weight="bold")
    for _, row in taxas.iloc[[0, -1]].iterrows():
        if row["uf"] != uf:
            ax.annotate(row["uf"], (row["tmn"], 0), xytext=(0, 9), textcoords="offset points", ha="center",
                        fontsize=7, color=cfg.TEXTO_2)
    ax.set_xlim(5, 18); ax.set_ylim(-1, 1); ax.set_yticks([])
    ax.set_xticks(range(6, 19, 2)); ax.set_xticklabels([str(v) for v in range(6, 19, 2)], fontsize=7.5)
    ax.set_xlabel("óbitos por mil nascidos vivos · traço preto = IC 95%", fontsize=7.5)
    for s in ("top", "right", "left"):
        ax.spines[s].set_visible(False)
    ax.tick_params(length=0)


def _barras_fap(ax, r):
    fap, fap_br = r["fap"].sort_values("fap"), r["fap_br"]
    y = range(len(fap))
    ax.barh(y, 100 * fap["fap"], height=0.55, color=cfg.OBITO)
    vb = 100 * fap_br.loc[fap.index, "fap"]
    ax.scatter(vb, y, marker="|", s=420, color=cfg.TEXTO, linewidth=2.2, zorder=3)
    lim = max(100 * fap["fap"].max(), vb.max())
    for i, f in enumerate(fap.index):
        x = max(100 * fap.loc[f, "fap"], vb[f])
        ax.text(x + lim * 0.03, i, f"{br(100*fap.loc[f,'fap'],0)}%  ·  ≈ {br(fap.loc[f,'obitos_associados'],0)} óbitos",
                va="center", fontsize=8.5)
    ax.set_yticks(list(y)); ax.set_yticklabels(fap.index, fontsize=8.5)
    ax.set_xlim(0, lim * 1.7)
    ax.xaxis.set_major_formatter(lambda v, _: f"{v:.0f}%")
    _limpar(ax)
    ax.set_xlabel("parcela dos óbitos associada ao fator · barra = estado, traço = Brasil", fontsize=7.5)


def _halteres(ax, uf_vals, br_vals, sigla):
    ordem = uf_vals.sort_values().index
    for i, f in enumerate(ordem):
        ax.plot([br_vals[f], uf_vals[f]], [i, i], color="#CFCFCF", lw=3, zorder=1, solid_capstyle="round")
        ax.scatter(br_vals[f], i, s=70, color=cfg.BRASIL, zorder=2)
        ax.scatter(uf_vals[f], i, s=90, color=cfg.OBITO, edgecolor="white", linewidth=1.2, zorder=3)
        lim = max(uf_vals.max(), br_vals.max())
        direita = uf_vals[f] >= br_vals[f] or uf_vals[f] < 0.12 * lim
        x = (max(uf_vals[f], br_vals[f]) + 1.8) if direita else uf_vals[f] - 1.8
        ax.text(x, i, f"{br(uf_vals[f],0)}%", va="center", ha="left" if direita else "right", fontsize=8.5)
    ax.set_yticks(range(len(ordem))); ax.set_yticklabels(ordem, fontsize=8.5)
    lim = max(uf_vals.max(), br_vals.max())
    ax.set_xlim(0, lim * 1.2 + 3)
    ax.xaxis.set_major_formatter(lambda v, _: f"{v:.0f}%")
    _limpar(ax)
    ax.scatter([], [], s=90, color=cfg.OBITO, label=sigla)
    ax.scatter([], [], s=70, color=cfg.BRASIL, label="Brasil")
    ax.legend(loc="lower right", frameon=False, fontsize=8, handletextpad=0.2, ncol=2, bbox_to_anchor=(1, 1.0))
    ax.set_xlabel("% dos óbitos neonatais com a característica", fontsize=7.5)


def _limpar(ax):
    for s in ("top", "right", "left"):
        ax.spines[s].set_visible(False)
    ax.spines["bottom"].set_color(cfg.GRADE)
    ax.grid(axis="x", color=cfg.GRADE, lw=0.8); ax.set_axisbelow(True)
    ax.tick_params(length=0, labelsize=7.5)
    for lab in ax.get_yticklabels():
        lab.set_fontsize(8.5); lab.set_color(cfg.TEXTO)


def _titulo_secao(fig, y, titulo, leitura):
    _texto(fig, MARGEM, y, titulo, fontsize=12.5, weight="semibold")
    _texto(fig, MARGEM, y - 0.02, leitura, fontsize=8.5, color=cfg.TEXTO_2)


def _pagina1(r, taxas):
    fig = plt.figure(figsize=A4)
    _cabecalho(fig, r, 1)
    _texto(fig, MARGEM, 0.905, r["nome"], fontsize=28, weight="bold")
    _texto(fig, MARGEM, 0.878, f"Mortalidade neonatal (0 a 27 dias) estimada para 2023 · Região {r['regiao']}",
           fontsize=10.5, color=cfg.TEXTO_2)
    w, gap, y0, h = (1 - 2 * MARGEM - 3 * 0.015) / 4, 0.015, 0.765, 0.085
    sinal = "+" if r["razao"] >= 1 else "−"
    itens = [
        ("Taxa estimada", f"{br(r['tmn'])} ‰", f"IC 95%: {br(r['ic_inf'])} a {br(r['ic_sup'])}"),
        ("Em relação ao Brasil", f"{sinal}{br(abs(100*(r['razao']-1)),0)}%", f"Brasil: {br(r['tmn_brasil'])} ‰"),
        ("Posição", f"{r['posicao']}º de 27", "1º = maior taxa"),
        ("Óbitos no linkage", br(r["obitos"], 0), f"≈ {br(r['nv_estimados'],0)} nascidos vivos"),
    ]
    for i, it in enumerate(itens):
        _kpi(fig, MARGEM + i * (w + gap), y0, w, h, *it)

    _titulo_secao(fig, 0.725, "Onde o estado está no mapa do país",
                  "Cada quadrado é um estado, todos do mesmo tamanho; a cor compara a taxa com a média nacional.")
    ax_m = fig.add_axes([MARGEM - 0.01, 0.335, 0.47, 0.36])
    _mosaico(ax_m, taxas, r["uf"])
    ax_f = fig.add_axes([0.56, 0.52, 1 - MARGEM - 0.56, 0.1])
    _texto(fig, 0.56, 0.665, "As 27 taxas numa régua", fontsize=10, weight="semibold")
    _texto(fig, 0.56, 0.648, "Cada ponto é uma UF; o contorno preto é o estado.", fontsize=8, color=cfg.TEXTO_2)
    _faixa(ax_f, taxas, r["uf"], r["tmn_brasil"])
    _texto(fig, 0.56, 0.445, "Leitura", fontsize=10, weight="semibold")
    _texto(fig, 0.56, 0.425, _quebrar(_leitura_posicao(r), 46), fontsize=8.8, va="top", linespacing=1.45)

    _titulo_secao(fig, 0.305, "Alertas automáticos", "Frases geradas por regras fixas a partir dos números acima.")
    y = 0.262
    for msg in m.alertas(r)[:4]:  # cabem 4 alertas na página; o painel mostra todos
        linhas = _quebrar(msg, 108)
        n = linhas.count("\n") + 1
        alt = 0.018 + 0.014 * n
        fig.patches.append(Rectangle((MARGEM, y - alt + 0.012), 0.004, alt, transform=fig.transFigure, color=cfg.OBITO))
        fig.patches.append(Rectangle((MARGEM + 0.004, y - alt + 0.012), 1 - 2 * MARGEM - 0.004, alt,
                                     transform=fig.transFigure, color="#FDF4EF", zorder=0))
        _texto(fig, MARGEM + 0.018, y, linhas, fontsize=9, va="top", linespacing=1.45)
        y -= alt + 0.01
    _rodape(fig)
    return fig


def _pagina2(r):
    fig = plt.figure(figsize=A4)
    _cabecalho(fig, r, 2)
    _titulo_secao(fig, 0.915, "Onde a gestão pode agir",
                  "Parcela dos óbitos associada a fatores que a rede de atenção consegue alcançar (estimativa conservadora).")
    ax1 = fig.add_axes([0.36, 0.735, 1 - MARGEM - 0.36, 0.14])
    _barras_fap(ax1, r)
    _texto(fig, MARGEM, 0.69, _quebrar("Os fatores se sobrepõem (uma mãe adolescente pode também ter feito poucas consultas), "
                                        "por isso as parcelas não se somam. A estimativa usa a OR nacional ajustada pela idade gestacional.", 120),
           fontsize=8, color=cfg.TEXTO_2, va="top", linespacing=1.45)

    _titulo_secao(fig, 0.625, "Perfil clínico dos óbitos",
                  "Percentual dos óbitos do estado com cada marcador de gravidade, comparado ao Brasil.")
    ax2 = fig.add_axes([0.36, 0.455, 1 - MARGEM - 0.36, 0.13])
    _halteres(ax2, r["clin_uf"], r["clin_br"], r["uf"])

    _titulo_secao(fig, 0.39, "Exposição dos óbitos aos fatores acionáveis",
                  "Percentual dos óbitos do estado expostos a cada fator, comparado ao Brasil.")
    ax3 = fig.add_axes([0.36, 0.22, 1 - MARGEM - 0.36, 0.13])
    _halteres(ax3, r["acao_uf"], r["acao_br"], r["uf"])

    _texto(fig, MARGEM, 0.165, "Método em uma frase por número", fontsize=10, weight="semibold")
    metodo = [
        "Taxa: óbitos do estado ÷ (óbitos + sobreviventes da amostra × 110), já que cada sobrevivente sorteado representa ~110 nascidos vivos.",
        "Intervalo de 95%: pela variância do logaritmo da chance (1/óbitos + 1/sobreviventes da amostra).",
        "Parcela associada: fração atribuível de Miettinen, % de óbitos expostos × (OR − 1) / OR, com OR de Mantel-Haenszel.",
        "Limite: o nível nacional do linkage fica ~7% acima do oficial; compare estados, não leia a taxa como exata.",
    ]
    _texto(fig, MARGEM, 0.145, "\n".join("•  " + t for t in metodo), fontsize=7.8, color=cfg.TEXTO_2, va="top", linespacing=1.7)
    _rodape(fig)
    return fig


def _leitura_posicao(r):
    pct = abs(100 * (r["razao"] - 1))
    if r["classe"] == "próximo":
        base = f"{r['nome']} está perto da média nacional (diferença de {br(pct,0)}%)"
    else:
        base = f"{r['nome']} está {br(pct,0)}% {'acima' if r['razao']>1 else 'abaixo'} da média nacional"
    return (f"{base} e ocupa a {r['posicao']}ª posição entre as 27 UFs, ordenadas da maior para a menor taxa. "
            f"Em 2023, o linkage identificou {br(r['obitos'],0)} óbitos neonatais de bebês de mães residentes no estado.")


def _quebrar(txt, largura):
    palavras, linhas, atual = txt.split(), [], ""
    for p in palavras:
        if len(atual) + len(p) + 1 > largura:
            linhas.append(atual); atual = p
        else:
            atual = f"{atual} {p}".strip()
    linhas.append(atual)
    return "\n".join(linhas)


def gerar_laudo(uf: str, com_previa: bool = False):
    taxas = m.taxas_uf()
    r = m.resumo_uf(uf)
    figs = [_pagina1(r, taxas), _pagina2(r)]
    buf = io.BytesIO()
    with PdfPages(buf) as pdf:
        for f in figs:
            pdf.savefig(f)
    previas = []
    if com_previa:
        for f in figs:
            b = io.BytesIO(); f.savefig(b, format="png", dpi=100); previas.append(b.getvalue())
    for f in figs:
        plt.close(f)
    return (buf.getvalue(), previas) if com_previa else buf.getvalue()


if __name__ == "__main__":
    cfg.SAIDA_LAUDOS.mkdir(parents=True, exist_ok=True)
    alvos = list(m.taxas_uf()["uf"]) if "--todos" in sys.argv else [a.upper() for a in sys.argv[1:]] or ["PB"]
    for uf in alvos:
        destino = cfg.SAIDA_LAUDOS / f"laudo_neovigia_{uf}.pdf"
        destino.write_bytes(gerar_laudo(uf))
        print("✓", destino)
