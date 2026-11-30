"""Identidade visual e constantes do NeoVigia.

Toda decisão estética fica concentrada aqui, para que o painel (Plotly) e o
laudo (matplotlib) usem exatamente os mesmos valores. A justificativa de cada
escolha está em docs/decisoes_visuais.md.
"""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
DADOS = RAIZ / "dados"
BASE_ECVD = DADOS / "neonatal_df.csv"        # base do Estudo de Caso (fase 2)
BASE_TERRITORIO = DADOS / "neo_analise.csv"  # linkage v2, com município de residência
PASTA_APP = Path(__file__).resolve().parents[1]
FONTES = PASTA_APP / "static" / "fontes"
SAIDA_LAUDOS = PASTA_APP / "saidas" / "laudos"

# ---------------------------------------------------------------- dados externos
# Nascidos vivos no SINASC em 2023: pareamento IBGE x Ministério da Saúde
# (2.511.070 em ambas as bases + 26.491 só no Ministério da Saúde).
NV_BRASIL_2023 = 2_537_561
# Óbitos neonatais em 2023 segundo o Painel de Monitoramento da Mortalidade
# Infantil e Fetal (Ministério da Saúde). Usado só para validar a estimativa.
OBITOS_NEO_OFICIAL_2023 = 21_224

# ---------------------------------------------------------------- cores
# Mantidas do ECVD: um laranja para óbito e um azul para sobrevivente.
# Par validado para daltonismo (protan ΔE 24,7; normal ΔE 33,6; ambos > 3:1).
OBITO = "#EB6834"
SOBREVIVENTE = "#2A78D6"
BRASIL = "#8C8C8C"          # referência nacional: cinza = contexto, não foco
TEXTO = "#1F1F1F"
TEXTO_2 = "#5C5C5C"
GRADE = "#E8E8E8"
FUNDO = "#FFFFFF"
FUNDO_2 = "#F6F5F3"         # cartões e faixas: cinza quente, quase papel

# Escala divergente (taxa da UF ÷ taxa do Brasil). Duas cores opostas
# (frio = abaixo, quente = acima) e um cinza neutro no meio.
DIVERGENTE = {
    "muito abaixo": "#2A78D6",
    "abaixo": "#9DC3EE",
    "próximo": "#E4E2DE",
    "acima": "#F5B597",
    "muito acima": "#EB6834",
}
CLASSES = list(DIVERGENTE)
LIMITES_RAZAO = [0.85, 0.95, 1.05, 1.15]   # fronteiras entre as cinco classes

# Escala sequencial de um só matiz (laranja) para o mapa de calor peso x semanas.
SEQUENCIAL_LARANJA = ["#FDF1EB", "#F9D3C0", "#F4A884", "#EB6834", "#C24E1E", "#8A3412"]

# ---------------------------------------------------------------- tipografia
FONTE = "Inter"
FONTE_CSS = "Inter, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
TAM_CORPO = 15      # px, mínimo para texto corrido e eixos
TAM_ROTULO = 13     # px, rótulos secundários e notas
TAM_TITULO = 20

# ---------------------------------------------------------------- territórios
UFS = {
    "11": ("RO", "Rondônia", "Norte"), "12": ("AC", "Acre", "Norte"),
    "13": ("AM", "Amazonas", "Norte"), "14": ("RR", "Roraima", "Norte"),
    "15": ("PA", "Pará", "Norte"), "16": ("AP", "Amapá", "Norte"),
    "17": ("TO", "Tocantins", "Norte"), "21": ("MA", "Maranhão", "Nordeste"),
    "22": ("PI", "Piauí", "Nordeste"), "23": ("CE", "Ceará", "Nordeste"),
    "24": ("RN", "Rio Grande do Norte", "Nordeste"), "25": ("PB", "Paraíba", "Nordeste"),
    "26": ("PE", "Pernambuco", "Nordeste"), "27": ("AL", "Alagoas", "Nordeste"),
    "28": ("SE", "Sergipe", "Nordeste"), "29": ("BA", "Bahia", "Nordeste"),
    "31": ("MG", "Minas Gerais", "Sudeste"), "32": ("ES", "Espírito Santo", "Sudeste"),
    "33": ("RJ", "Rio de Janeiro", "Sudeste"), "35": ("SP", "São Paulo", "Sudeste"),
    "41": ("PR", "Paraná", "Sul"), "42": ("SC", "Santa Catarina", "Sul"),
    "43": ("RS", "Rio Grande do Sul", "Sul"), "50": ("MS", "Mato Grosso do Sul", "Centro-Oeste"),
    "51": ("MT", "Mato Grosso", "Centro-Oeste"), "52": ("GO", "Goiás", "Centro-Oeste"),
    "53": ("DF", "Distrito Federal", "Centro-Oeste"),
}

# Mapa em mosaico: cada UF ocupa um quadrado igual, na posição (coluna, linha)
# que preserva a vizinhança geográfica aproximada.
MOSAICO = {
    "RR": (1, 0), "AP": (3, 0),
    "AM": (1, 1), "PA": (2, 1), "MA": (3, 1), "CE": (4, 1), "RN": (5, 1),
    "AC": (0, 2), "RO": (1, 2), "TO": (2, 2), "PI": (3, 2), "PE": (4, 2), "PB": (5, 2),
    "MT": (1, 3), "GO": (2, 3), "BA": (3, 3), "SE": (4, 3), "AL": (5, 3),
    "MS": (1, 4), "DF": (2, 4), "MG": (3, 4), "ES": (4, 4),
    "PR": (2, 5), "SP": (3, 5), "RJ": (4, 5),
    "SC": (2, 6),
    "RS": (2, 7),
}
