"""Formatação de números e contraste de texto, usados no laudo e na exportação."""
from . import config as cfg


def br(x: float, casas: int = 1) -> str:
    """Número no padrão brasileiro (vírgula decimal, ponto de milhar)."""
    s = f"{x:,.{casas}f}"
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


def _luminancia(hexa: str) -> float:
    rgb = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def cor_texto_sobre(fundo: str) -> str:
    """Texto escuro ou branco, o que tiver maior contraste WCAG com o fundo."""
    l_f = _luminancia(fundo)
    c_escuro = (l_f + 0.05) / (_luminancia(cfg.TEXTO) + 0.05)
    c_branco = 1.05 / (l_f + 0.05)
    return cfg.TEXTO if c_escuro >= c_branco else "#FFFFFF"
