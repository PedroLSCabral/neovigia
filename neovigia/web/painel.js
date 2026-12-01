/* NeoVigia · painel em tela única (D3 v7).
   Visões coordenadas: o mapa em mosaico é o seletor de todo o painel.
   Clicar num estado atualiza o ranking, a lente do estado e o laudo, com transições. */
(() => {
  "use strict";
  const D = window.NEOVIGIA, T = D.territorio, E = D.ecvd, C = D.cores;
  const UF = new Map(T.ufs.map(u => [u.sigla, u]));
  const IND = new Map(T.indicadores.map(i => [i.id, i]));
  const CLASSES = ["muito abaixo", "abaixo", "próximo", "acima", "muito acima"];
  const ROT_CLASSE = {
    "muito acima": "15% ou mais acima", "acima": "5% a 15% acima", "próximo": "até 5% de diferença",
    "abaixo": "5% a 15% abaixo", "muito abaixo": "15% ou mais abaixo",
  };
  // Quem pede "menos movimento" no sistema operacional recebe o painel sem animação.
  const MENOS_MOV = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DUR = MENOS_MOV ? 0 : 650;
  const est = { lente: "panorama", ind: "tmn", uf: "PB", semAnim: false };

  // ------------------------------------------------------------ utilidades
  const fmt = (x, c = 1) => x.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
  const fmtInt = x => Math.round(x).toLocaleString("pt-BR");
  const unid = id => (IND.get(id).unidade === "‰" ? " ‰" : "%");
  const casas = id => 1;
  const valor = (u, id) => u.valores[id].v;
  const razao = (u, id) => valor(u, id) / IND.get(id).brasil;
  function classe(r) {
    const lim = C.limites;
    for (let i = 0; i < lim.length; i++) if (r < lim[i]) return CLASSES[i];
    return CLASSES[CLASSES.length - 1];
  }
  const cor = (u, id) => C.divergente[classe(razao(u, id))];
  function lum(hex) {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  const corTexto = bg => ((lum(bg) + 0.05) / (lum("#1F1F1F") + 0.05) >= 1.05 / (lum(bg) + 0.05) ? "#1F1F1F" : "#FFFFFF");
  const ordenadas = id => [...T.ufs].sort((a, b) => valor(b, id) - valor(a, id));
  const dur = () => (est.semAnim ? 0 : DUR);
  // rótulos curtos para os gráficos do estado (o nome completo aparece no hover)
  const CURTO = {
    "Pré-natal com menos de 6 consultas": "Menos de 6 consultas", "Pré-natal iniciado após o 3º mês": "Pré-natal após o 3º mês",
    "Mãe adolescente (< 20 anos)": "Mãe adolescente", "Nascimento fora do hospital": "Nascido fora do hospital",
    "Apgar no 5º min < 7": "Apgar 5º min < 7",
  };
  const curto = f => CURTO[f] ?? f;
  const pct = (x, c) => `${fmt(x, c ?? (x < 10 ? 1 : 0))}%`;

  const medidor = d3.select("body").append("svg").attr("width", 0).attr("height", 0).style("position", "absolute")
    .append("text").style("font-size", "var(--t-rot)").style("font-family", "Inter, sans-serif");
  const larguraTexto = (txt, peso = 400) => { medidor.style("font-weight", peso).text(txt); return medidor.node().getComputedTextLength(); };

  // tamanho real do texto de rótulo (a escala tipográfica acompanha a altura da tela)
  const fs = () => parseFloat(getComputedStyle(document.getElementById("fonte")).fontSize) || 13;

  function tamanho(sel) {
    const r = sel.node().getBoundingClientRect();
    return { w: Math.max(10, r.width), h: Math.max(10, r.height) };
  }

  // contagem animada em elementos HTML
  function contar(sel, alvo, formatador) {
    sel.each(function () {
      const el = this, de = +(el.dataset.v ?? alvo);
      el.dataset.v = alvo;
      el.innerHTML = formatador(de); // conteúdo já no lugar: a altura da linha não muda durante a contagem
      d3.select(el).transition().duration(dur()).tween("t", () => {
        const i = d3.interpolateNumber(de, alvo);
        return t => { el.innerHTML = formatador(i(t)); };
      });
    });
  }

  const dica = d3.select("#dica");
  function mostrarDica(ev, html) {
    dica.html(html).style("opacity", 1);
    const { innerWidth: W, innerHeight: H } = window, b = dica.node().getBoundingClientRect();
    let x = ev.clientX + 16, y = ev.clientY + 16;
    if (x + b.width > W - 8) x = ev.clientX - b.width - 16;
    if (y + b.height > H - 8) y = ev.clientY - b.height - 16;
    dica.style("left", `${x}px`).style("top", `${y}px`);
  }
  const esconderDica = () => dica.style("opacity", 0);

  function dicaUF(u) {
    const id = est.ind, v = u.valores[id], i = IND.get(id);
    const pos = ordenadas(id).findIndex(x => x.sigla === u.sigla) + 1;
    const dif = 100 * (razao(u, id) - 1);
    return `<b>${u.nome}</b><br>${i.nome}: <b>${fmt(v.v)}${unid(id)}</b><br>IC 95%: ${fmt(v.inf)} a ${fmt(v.sup)}<br>` +
      `${dif >= 0 ? "+" : "−"}${fmt(Math.abs(dif), 0)}% em relação ao Brasil · ${pos}º de 27`;
  }

  // ------------------------------------------------------------ estado global
  function selecionar(sigla, { lente } = {}) {
    est.uf = sigla;
    if (lente) est.lente = lente;
    atualizar();
  }
  function trocarLente(l) { est.lente = l; atualizar(); }
  function trocarIndicador(id) { est.ind = id; atualizar(); }

  // ------------------------------------------------------------ chips e legenda
  function desenharChips() {
    d3.select("#chips").selectAll("button").data(T.indicadores, d => d.id).join("button")
      .attr("class", "chip").attr("role", "radio").text(d => d.nome)
      .attr("aria-checked", d => String(d.id === est.ind))
      .on("click", (_, d) => trocarIndicador(d.id));
  }
  function desenharLegenda() {
    const leg = d3.select("#legenda");
    const i = IND.get(est.ind);
    leg.html("");
    leg.append("div").attr("class", "rot").text(`Em relação ao Brasil (${fmt(i.brasil)}${unid(est.ind)})`);
    leg.append("div").attr("class", "faixa").selectAll("div").data(CLASSES).join("div").style("background", d => C.divergente[d]);
    leg.append("div").attr("class", "faixa-rot").selectAll("span").data(["15% ou mais abaixo", "5% a 15% abaixo", "até 5%", "5% a 15% acima", "15% ou mais acima"]).join("span").text(d => d);
  }
  function desenharCartao() {
    const u = UF.get(est.uf), id = est.ind;
    const pos = ordenadas(id).findIndex(x => x.sigla === u.sigla) + 1;
    const dif = 100 * (razao(u, id) - 1);
    const c = d3.select("#cartao-uf").html("");
    const t = c.append("div");
    t.append("div").attr("class", "q").text("Estado em foco");
    t.append("div").attr("class", "n").html(`${u.nome} · ${fmt(valor(u, id))}${unid(id)}`);
    t.append("div").attr("class", "q").text(`${pos}º de 27 · ${dif >= 0 ? "+" : "−"}${fmt(Math.abs(dif), 0)}% em relação ao Brasil`);
    c.append("button").text(est.lente === "estado" ? "Ver laudo →" : "Ver estado →")
      .on("click", () => trocarLente(est.lente === "estado" ? "laudo" : "estado"));
  }

  // ------------------------------------------------------------ mosaico
  let primeiraVez = true;
  function desenharMapa() {
    const svg = d3.select("#mapa");
    const { w, h } = tamanho(d3.select("#mapa-caixa"));
    const cols = 6, lins = 8;
    const s = Math.min(w / cols, h / lins);
    const ox = (w - s * cols) / 2, oy = (h - s * lins) / 2;
    const gap = Math.max(3, s * 0.05);
    const id = est.ind;
    const tamSigla = Math.max(13, Math.min(22, s * 0.24)), tamValor = Math.max(13, Math.min(17, s * 0.17));

    const g = svg.selectAll("g.ladrilho").data(T.ufs, d => d.sigla).join(ent => {
      const e = ent.append("g").attr("class", "ladrilho").attr("tabindex", 0)
        .attr("aria-label", d => d.nome);
      e.append("rect").attr("rx", Math.max(4, s * 0.06));
      e.append("text").attr("class", "sg").attr("text-anchor", "middle").style("font-weight", 700);
      e.append("text").attr("class", "vl").attr("text-anchor", "middle");
      return e;
    });

    g.classed("ativo", d => d.sigla === est.uf)
      .on("mouseenter", (ev, d) => { mostrarDica(ev, dicaUF(d)); realcar(d.sigla); })
      .on("mousemove", (ev, d) => mostrarDica(ev, dicaUF(d)))
      .on("mouseleave", () => { esconderDica(); realcar(null); })
      .on("click", (_, d) => selecionar(d.sigla))
      .on("dblclick", (_, d) => selecionar(d.sigla, { lente: "estado" }))
      .on("keydown", (ev, d) => { if (ev.key === "Enter") selecionar(d.sigla, { lente: "estado" }); });

    g.attr("transform", d => `translate(${ox + d.col * s + gap / 2},${oy + d.lin * s + gap / 2})`);
    g.select("rect").attr("width", Math.max(0, s - gap)).attr("height", Math.max(0, s - gap)).attr("rx", Math.max(4, s * 0.06))
      .attr("stroke", d => (d.sigla === est.uf ? "#1F1F1F" : "none"));
    g.select(".sg").attr("x", (s - gap) / 2).attr("y", (s - gap) * 0.47).style("font-size", `${tamSigla}px`).text(d => d.sigla);
    g.select(".vl").attr("x", (s - gap) / 2).attr("y", (s - gap) * 0.47 + tamValor * 1.25).style("font-size", `${tamValor}px`);

    // transição em onda, de noroeste para sudeste: a cor "escorre" pelo país
    const atraso = d => (est.semAnim || MENOS_MOV ? 0 : (d.col + d.lin) * 35);
    if (primeiraVez) {
      g.style("opacity", 0).select("rect").attr("fill", "#E4E2DE");
      g.transition().delay(d => 150 + (d.col + d.lin) * 55).duration(500).style("opacity", 1);
    }
    g.select("rect").transition().delay(d => atraso(d) + (primeiraVez ? 400 : 0)).duration(dur()).attr("fill", d => cor(d, id));
    g.selectAll("text").transition().delay(d => atraso(d) + (primeiraVez ? 400 : 0)).duration(dur()).attr("fill", d => corTexto(cor(d, id)));
    g.select(".vl").each(function (d) {
      const el = this, alvo = valor(d, id), de = +(el.dataset.v ?? alvo);
      el.dataset.v = alvo;
      d3.select(el).transition().delay(atraso(d)).duration(dur()).tween("t", () => {
        const i = d3.interpolateNumber(de, alvo);
        return t => { el.textContent = fmt(i(t)); };
      });
    });
    g.filter(d => d.sigla === est.uf).raise();
    primeiraVez = false;
  }

  function realcar(sigla) {
    d3.selectAll("#pan-ranking g.linha").classed("hover", d => d.sigla === sigla)
      .select("rect.fundo").attr("fill", d => (d.sigla === sigla ? "#F3F1EC" : d.sigla === est.uf ? "#F7F5F1" : "transparent"));
    d3.selectAll("#mapa g.ladrilho rect").attr("stroke", d => (d.sigla === est.uf || d.sigla === sigla ? "#1F1F1F" : "none"))
      .attr("stroke-width", d => (d.sigla === est.uf ? 4 : 2));
  }

  // ------------------------------------------------------------ lente 1: panorama
  function desenharPanorama() {
    const id = est.ind, i = IND.get(id), ord = ordenadas(id);
    const maior = ord[0], menor = ord[ord.length - 1];
    const titulo = id === "tmn"
      ? `O risco depende de onde se nasce: ${maior.nome} tem ${fmt(valor(maior, id) / valor(menor, id))}× a taxa de ${menor.nome}`
      : `${i.nome}: de ${pct(valor(menor, id))} dos óbitos (${menor.nome}) a ${pct(valor(maior, id))} (${maior.nome})`;
    d3.select("#pan-titulo").text(titulo);
    d3.select("#pan-leitura").text(`${i.descricao}. Cor: comparação com o Brasil. Linha: intervalo de confiança de 95%. Passe o mouse para ver os detalhes; clique para escolher o estado.`);

    const acima = T.ufs.filter(u => u.valores[id].inf > i.brasil).length;
    const abaixo = T.ufs.filter(u => u.valores[id].sup < i.brasil).length;
    const kp = [
      { r: id === "tmn" ? "Brasil · taxa estimada" : "Brasil", v: i.brasil, f: x => `${fmt(x)}<small>${unid(id).trim()}</small>`,
        d: id === "tmn" ? `oficial do Ministério da Saúde: ${fmt(T.brasil.tmn_oficial)} ‰` : "dos óbitos neonatais do país" },
      { r: "Maior", v: valor(maior, id), f: x => `${fmt(x)}<small>${unid(id).trim()} · ${maior.sigla}</small>`, d: maior.nome },
      { r: "Menor", v: valor(menor, id), f: x => `${fmt(x)}<small>${unid(id).trim()} · ${menor.sigla}</small>`, d: menor.nome },
      { r: "Diferença real", v: acima, f: x => `${fmtInt(x)}<small>acima · ${abaixo} abaixo</small>`, d: "IC inteiro de um lado do Brasil" },
    ];
    kpis("#pan-kpis", kp);
    desenharRanking();
  }

  function kpis(sel, itens) {
    const k = d3.select(sel).selectAll("div.kpi").data(itens).join(ent => {
      const e = ent.append("div").attr("class", "kpi");
      e.append("div").attr("class", "r"); e.append("div").attr("class", "v"); e.append("div").attr("class", "d");
      return e;
    });
    k.select(".r").text(d => d.r);
    k.select(".d").text(d => d.d);
    k.select(".v").each(function (d) { contar(d3.select(this), d.v, d.f); });
  }

  function desenharRanking() {
    const caixa = d3.select("#pan-ranking"), svg = caixa.select("svg");
    const { w, h } = tamanho(caixa);
    const id = est.ind, i = IND.get(id), ord = ordenadas(id);
    const rotW = d3.max(T.ufs, u => larguraTexto(u.nome, 700)) + 12;
    const m = { t: 22, r: 70, b: fs() * 3.1, l: rotW };
    const lo = d3.min(T.ufs, u => u.valores[id].inf), hi = d3.max(T.ufs, u => u.valores[id].sup);
    const x = d3.scaleLinear().domain([Math.max(0, lo - (hi - lo) * 0.05), hi + (hi - lo) * 0.03]).nice().range([m.l, w - m.r]);
    const y = d3.scaleBand().domain(ord.map(u => u.sigla)).range([m.t, h - m.b]).paddingInner(0.18);
    const r = Math.max(4.5, Math.min(8, y.bandwidth() * 0.36));

    svg.selectAll("g.eixo-x").data([0]).join("g").attr("class", "eixo eixo-x")
      .attr("transform", `translate(0,${h - m.b})`)
      .transition().duration(dur())
      .call(d3.axisBottom(x).ticks(Math.max(3, Math.floor((w - m.l - m.r) / 90))).tickSize(-(h - m.b - m.t)).tickFormat(v => fmt(v, 0)))
      .call(a => a.select(".domain").remove())
      .call(a => a.selectAll(".tick line").attr("stroke", "#EDEBE6"));
    svg.selectAll("text.titulo-x").data([0]).join("text").attr("class", "nota titulo-x")
      .attr("x", (m.l + w - m.r) / 2).attr("y", h - 4).attr("text-anchor", "middle")
      .text(`${i.descricao} · ponto = estimativa, linha = IC 95%`);

    const br = svg.selectAll("g.ref").data([0]).join(ent => {
      const e = ent.append("g").attr("class", "ref");
      e.append("line").attr("stroke", C.brasil).attr("stroke-width", 1.5);
      e.append("text").attr("class", "nota").attr("text-anchor", "middle");
      return e;
    });
    br.transition().duration(dur()).attr("transform", `translate(${x(i.brasil)},0)`);
    br.select("line").attr("y1", m.t - 4).attr("y2", h - m.b);
    br.select("text").attr("y", m.t - 9).text(`Brasil ${fmt(i.brasil)}${unid(id)}`);

    const g = svg.selectAll("g.linha").data(T.ufs, d => d.sigla).join(ent => {
      const e = ent.append("g").attr("class", "linha").style("cursor", "pointer")
        .attr("transform", d => `translate(0,${y(d.sigla)})`);
      e.append("rect").attr("class", "fundo").attr("rx", 6).attr("fill", "transparent");
      e.append("text").attr("class", "rot-uf").attr("text-anchor", "end").attr("dy", "0.35em");
      e.append("line").attr("class", "ic").attr("stroke-width", 2).attr("stroke-linecap", "round");
      e.append("circle").attr("class", "pt");
      e.append("text").attr("class", "valor").attr("dy", "0.35em");
      return e;
    });
    g.on("mouseenter", (ev, d) => { mostrarDica(ev, dicaUF(d)); realcar(d.sigla); })
      .on("mousemove", (ev, d) => mostrarDica(ev, dicaUF(d)))
      .on("mouseleave", () => { esconderDica(); realcar(null); })
      .on("click", (_, d) => selecionar(d.sigla))
      .on("dblclick", (_, d) => selecionar(d.sigla, { lente: "estado" }));

    const ativo = d => d.sigla === est.uf;
    g.transition().duration(dur()).delay((d, k) => (est.semAnim ? 0 : ord.indexOf(d) * 12))
      .attr("transform", d => `translate(0,${y(d.sigla)})`);
    const meio = y.bandwidth() / 2;
    g.select("rect.fundo").attr("x", 0).attr("y", -y.step() * 0.09).attr("width", w - 4).attr("height", y.step())
      .attr("fill", d => (ativo(d) ? "#F7F5F1" : "transparent"));
    g.select(".rot-uf").attr("x", m.l - 12).attr("y", meio).classed("ativo", ativo).text(d => d.nome);
    g.select("line.ic").attr("y1", meio).attr("y2", meio)
      .transition().duration(dur())
      .attr("x1", d => x(d.valores[id].inf)).attr("x2", d => x(d.valores[id].sup))
      .attr("stroke", d => (ativo(d) ? "#1F1F1F" : "#C9C6BF"));
    g.select("circle.pt").attr("cy", meio)
      .transition().duration(dur())
      .attr("cx", d => x(valor(d, id))).attr("r", d => (ativo(d) ? r * 1.35 : r))
      .attr("fill", d => cor(d, id))
      .attr("stroke", d => (ativo(d) ? "#1F1F1F" : classe(razao(d, id)) === "próximo" ? "#8C8C8C" : "white"))
      .attr("stroke-width", d => (ativo(d) ? 2.5 : 1.2));
    // rótulo de valor só no estado em foco e nos dois extremos (rotulagem seletiva)
    const mostra = d => ativo(d) || d === ord[0] || d === ord[ord.length - 1];
    g.select("text.valor").attr("y", meio).classed("valor-forte", ativo)
      .transition().duration(dur())
      .attr("x", d => x(d.valores[id].sup) + 8)
      .style("opacity", d => (mostra(d) ? 1 : 0))
      .text(d => `${fmt(valor(d, id))}${unid(id)}`);
  }

  // ------------------------------------------------------------ lente 2: estado
  function desenharEstado() {
    const u = UF.get(est.uf), id = "tmn";
    const cl = classe(u.razao), bg = C.divergente[cl];
    d3.select("#rotulo-estado").text(u.nome);
    d3.select("#est-regiao").text(`Região ${u.regiao} · ${u.posicao}º de 27 em mortalidade neonatal`);
    d3.select("#est-nome").text(u.nome);
    d3.select("#est-classe").style("background", bg).style("color", corTexto(bg))
      .text(`Taxa ${ROT_CLASSE[cl].replace("até 5% de diferença", "próxima do Brasil")}${cl === "próximo" ? "" : " do Brasil"}`);
    const v = u.valores.tmn, dif = 100 * (u.razao - 1);
    kpis("#est-kpis", [
      { r: "Taxa estimada", v: v.v, f: x => `${fmt(x)}<small>‰</small>`, d: `IC 95%: ${fmt(v.inf)} a ${fmt(v.sup)}` },
      { r: "Em relação ao Brasil", v: dif, f: x => `${x >= 0 ? "+" : "−"}${fmt(Math.abs(x), 0)}<small>%</small>`, d: `Brasil: ${fmt(T.brasil.tmn)} ‰` },
      { r: "Posição", v: u.posicao, f: x => `${fmtInt(x)}º<small>de 27</small>`, d: "1º = maior taxa" },
      { r: "Óbitos no linkage", v: u.obitos, f: x => fmtInt(x), d: `≈ ${fmtInt(u.nv)} nascidos vivos` },
    ]);
    const n = window.innerHeight >= 980 ? 3 : window.innerHeight >= 860 ? 2 : 1;
    d3.select("#est-alertas").selectAll("div.alerta").data(u.alertas.slice(0, n)).join("div").attr("class", "alerta").text(d => d);
    desenharRegua(u);
    desenharFap(u);
    desenharPerfil(u);
  }

  // régua: as 27 taxas numa linha; o estado em foco desliza até a sua posição
  function desenharRegua(u) {
    const caixa = d3.select("#est-regua"), svg = caixa.select("svg");
    const { w, h } = tamanho(caixa);
    const m = { l: 8, r: 8 };
    const x = d3.scaleLinear().domain([5, d3.max(T.ufs, d => d.valores.tmn.sup) + 0.3]).range([m.l, w - m.r - 30]);
    const cy = h * 0.5;
    svg.selectAll("line.base").data([0]).join("line").attr("class", "base").attr("x1", m.l).attr("x2", w - m.r)
      .attr("y1", cy).attr("y2", cy).attr("stroke", "#E2DFD8").attr("stroke-width", 2);
    const br = svg.selectAll("g.br").data([0]).join(ent => {
      const e = ent.append("g").attr("class", "br");
      e.append("line").attr("stroke", C.brasil).attr("stroke-width", 1.5);
      e.append("text").attr("class", "nota").attr("text-anchor", "middle");
      return e;
    });
    br.attr("transform", `translate(${x(T.brasil.tmn)},0)`);
    br.select("line").attr("y1", cy - 16).attr("y2", cy + 16);
    br.select("text").attr("y", cy - 22).text(`Brasil ${fmt(T.brasil.tmn)}`);
    svg.selectAll("circle.o").data(T.ufs, d => d.sigla).join("circle").attr("class", "o")
      .attr("cy", cy).attr("r", 6).attr("cx", d => x(d.valores.tmn.v))
      .attr("fill", d => cor(d, "tmn")).attr("stroke", d => (classe(d.razao) === "próximo" ? "#8C8C8C" : "white")).attr("stroke-width", 1)
      .style("opacity", d => (d.sigla === u.sigla ? 0 : 0.9))
      .on("mousemove", (ev, d) => mostrarDica(ev, `<b>${d.nome}</b><br>${fmt(d.valores.tmn.v)} ‰`))
      .on("mouseleave", esconderDica).on("click", (_, d) => selecionar(d.sigla)).style("cursor", "pointer");
    ["RR", "ES"].forEach(s0 => {
      const d = UF.get(s0);
      svg.selectAll(`text.ext-${s0}`).data([d]).join("text").attr("class", `nota ext-${s0}`).attr("text-anchor", "middle")
        .attr("x", x(d.valores.tmn.v)).attr("y", cy + 24).text(s0).style("opacity", s0 === u.sigla ? 0 : 1);
    });
    const v = u.valores.tmn;
    const foco = svg.selectAll("g.foco").data([0]).join(ent => {
      const e = ent.append("g").attr("class", "foco");
      e.append("line").attr("class", "ic").attr("stroke", "#1F1F1F").attr("stroke-width", 2.5).attr("stroke-linecap", "round");
      e.append("circle").attr("r", 11).attr("stroke", "#1F1F1F").attr("stroke-width", 2.5);
      e.append("text").attr("class", "valor-forte").attr("text-anchor", "middle");
      return e;
    });
    foco.select("line.ic").attr("y1", cy).attr("y2", cy).transition().duration(dur()).ease(d3.easeCubicInOut)
      .attr("x1", x(v.inf)).attr("x2", x(v.sup));
    foco.select("circle").attr("cy", cy).transition().duration(dur()).ease(d3.easeCubicInOut).attr("cx", x(v.v)).attr("fill", cor(u, "tmn"));
    foco.select("text").attr("y", cy + 30).transition().duration(dur()).ease(d3.easeCubicInOut).attr("x", x(v.v)).text(`${u.sigla} ${fmt(v.v)} ‰`);
  }

  function desenharFap(u) {
    const caixa = d3.select("#est-fap"), svg = caixa.select("svg");
    const { w, h } = tamanho(caixa);
    const ordem = [...UF.get("SP").fap].sort((a, b) => b.brasil - a.brasil).map(d => d.fator); // ordem fixa: a do Brasil
    const dados = ordem.map(f => u.fap.find(d => d.fator === f));
    const rotW = d3.max(ordem, f => larguraTexto(curto(f))) + 12;
    const m = { t: 26, r: 8, b: 26, l: Math.min(rotW, w * 0.48) };
    const lim = Math.max(30, d3.max(T.ufs, x => d3.max(x.fap, d => Math.max(d.fap, d.brasil))));
    const x = d3.scaleLinear().domain([0, lim]).range([m.l, w - m.r - 120]);
    const passo = Math.min((h - m.t - m.b) / ordem.length, Math.max(72, innerHeight * 0.08));
    const y = d3.scaleBand().domain(ordem).range([m.t, m.t + passo * ordem.length]).padding(0.38);

    const fimY = m.t + passo * ordem.length;
    svg.selectAll("g.eixo-x").data([0]).join("g").attr("class", "eixo eixo-x").attr("transform", `translate(0,${fimY})`)
      .call(d3.axisBottom(x).ticks(4).tickSize(-(fimY - m.t)).tickFormat(v => `${v}%`))
      .call(a => a.select(".domain").remove()).call(a => a.selectAll(".tick line").attr("stroke", "#EDEBE6"));
    const leg = svg.selectAll("g.leg").data([0]).join(ent => {
      const e = ent.append("g").attr("class", "leg");
      e.append("rect").attr("width", 12).attr("height", 12).attr("rx", 2).attr("fill", C.obito);
      e.append("text").attr("class", "nota t1").attr("x", 18).attr("y", 10);
      e.append("line").attr("y1", -1).attr("y2", 13).attr("stroke", "#1F1F1F").attr("stroke-width", 2.5);
      e.append("text").attr("class", "nota t2").attr("y", 10);
      return e;
    });
    leg.attr("transform", `translate(${m.l},2)`);
    leg.select(".t1").text(u.nome);
    const lx = 18 + larguraTexto(u.nome) + 18;
    leg.select("line").attr("x1", lx).attr("x2", lx);
    leg.select(".t2").attr("x", lx + 8).text("Brasil");

    const g = svg.selectAll("g.lin").data(dados, d => d.fator).join(ent => {
      const e = ent.append("g").attr("class", "lin");
      e.append("text").attr("class", "valor rot").attr("text-anchor", "end").attr("dy", "0.35em");
      e.append("rect").attr("class", "barra").attr("rx", 4).attr("fill", C.obito).attr("width", 0);
      e.append("line").attr("class", "tick").attr("stroke", "#1F1F1F").attr("stroke-width", 2.5);
      e.append("text").attr("class", "valor num").attr("dy", "0.35em");
      return e;
    });
    g.attr("transform", d => `translate(0,${y(d.fator)})`);
    const bw = y.bandwidth();
    g.select(".rot").attr("x", m.l - 10).attr("y", bw / 2).text(d => curto(d.fator));
    g.select(".barra").attr("x", x(0)).attr("y", 0).attr("height", bw).transition().duration(dur()).attr("width", d => x(d.fap) - x(0));
    g.select(".tick").attr("y1", -4).attr("y2", bw + 4).transition().duration(dur()).attr("x1", d => x(d.brasil)).attr("x2", d => x(d.brasil));
    g.select(".num").attr("y", bw / 2).each(function (d) {
      const el = this, de = +(el.dataset.v ?? d.fap), deO = +(el.dataset.o ?? d.obitos);
      el.dataset.v = d.fap; el.dataset.o = d.obitos;
      d3.select(el).transition().duration(dur())
        .attr("x", x(Math.max(d.fap, d.brasil)) + 10)
        .tween("t", () => {
          const i = d3.interpolateNumber(de, d.fap), j = d3.interpolateNumber(deO, d.obitos);
          return t => { el.innerHTML = `<tspan font-weight="700">${fmt(i(t), 0)}%</tspan> · ≈ ${fmtInt(j(t))} óbitos`; };
        });
    });
    g.on("mousemove", (ev, d) => mostrarDica(ev, `<b>${d.fator}</b><br>${u.nome}: ${fmt(d.fap)}% dos óbitos (≈ ${fmtInt(d.obitos)})<br>Brasil: ${fmt(d.brasil)}%`))
      .on("mouseleave", esconderDica);
  }

  function desenharPerfil(u) {
    const caixa = d3.select("#est-perfil"), svg = caixa.select("svg");
    const { w, h } = tamanho(caixa);
    const linhas = [];
    ["Gravidade", "Linha de cuidado"].forEach(gr => {
      linhas.push({ tipo: "grupo", chave: `g-${gr}`, nome: gr === "Gravidade" ? "GRAVIDADE DO CASO" : "LINHA DE CUIDADO" });
      u.perfil.filter(p => p.grupo === gr).forEach(p => linhas.push({ tipo: "item", chave: p.fator, ...p }));
    });
    const rotW = d3.max(linhas.filter(l => l.tipo === "item"), l => larguraTexto(curto(l.fator))) + 12;
    const m = { t: 26, r: 46, b: 26, l: Math.min(rotW, w * 0.5) };
    const x = d3.scaleLinear().domain([0, 100]).range([m.l, w - m.r]);
    const passo = Math.min((h - m.t - m.b) / linhas.length, Math.max(46, innerHeight * 0.045));
    const fimY = m.t + passo * linhas.length;
    const y = d3.scaleBand().domain(linhas.map(l => l.chave)).range([m.t, fimY]).padding(0.15);

    svg.selectAll("g.eixo-x").data([0]).join("g").attr("class", "eixo eixo-x").attr("transform", `translate(0,${fimY})`)
      .call(d3.axisBottom(x).ticks(5).tickSize(-(fimY - m.t)).tickFormat(v => `${v}%`))
      .call(a => a.select(".domain").remove()).call(a => a.selectAll(".tick line").attr("stroke", "#EDEBE6"));
    const leg = svg.selectAll("g.leg").data([0]).join(ent => {
      const e = ent.append("g").attr("class", "leg");
      e.append("circle").attr("r", 6).attr("cx", 6).attr("cy", 6).attr("fill", C.obito);
      e.append("text").attr("class", "nota t1").attr("x", 18).attr("y", 10);
      e.append("circle").attr("class", "c2").attr("r", 6).attr("cy", 6).attr("fill", C.brasil);
      e.append("text").attr("class", "nota t2").attr("y", 10);
      return e;
    });
    leg.attr("transform", `translate(${m.l},2)`);
    leg.select(".t1").text(u.nome);
    const lx = 18 + larguraTexto(u.nome) + 20;
    leg.select(".c2").attr("cx", lx + 6);
    leg.select(".t2").attr("x", lx + 18).text("Brasil");

    const g = svg.selectAll("g.lin").data(linhas, d => d.chave).join(ent => {
      const e = ent.append("g").attr("class", "lin");
      e.append("text").attr("class", "rot").attr("dy", "0.35em");
      e.append("line").attr("class", "haste").attr("stroke", "#D6D3CC").attr("stroke-width", 3).attr("stroke-linecap", "round");
      e.append("circle").attr("class", "br").attr("fill", C.brasil);
      e.append("circle").attr("class", "uf").attr("fill", C.obito).attr("stroke", "white").attr("stroke-width", 2);
      e.append("text").attr("class", "valor num").attr("dy", "0.35em");
      return e;
    });
    g.attr("transform", d => `translate(0,${y(d.chave)})`);
    const meio = y.bandwidth() / 2, r = Math.max(5, Math.min(8, y.bandwidth() * 0.3));
    g.select(".rot").attr("y", meio)
      .attr("x", d => (d.tipo === "grupo" ? 0 : m.l - 10)).attr("text-anchor", d => (d.tipo === "grupo" ? "start" : "end"))
      .attr("class", d => (d.tipo === "grupo" ? "rot nota" : "rot valor"))
      .style("font-weight", d => (d.tipo === "grupo" ? 600 : 400)).style("letter-spacing", d => (d.tipo === "grupo" ? ".08em" : null))
      .text(d => (d.tipo === "grupo" ? d.nome : curto(d.fator)));
    const it = g.filter(d => d.tipo === "item");
    g.filter(d => d.tipo === "grupo").selectAll("line,circle,.num").style("display", "none");
    it.select(".haste").attr("y1", meio).attr("y2", meio).transition().duration(dur())
      .attr("x1", d => x(Math.min(d.uf, d.brasil))).attr("x2", d => x(Math.max(d.uf, d.brasil)));
    it.select(".br").attr("cy", meio).attr("r", r * 0.85).attr("cx", d => x(d.brasil));
    it.select(".uf").attr("cy", meio).attr("r", r).transition().duration(dur()).attr("cx", d => x(d.uf));
    it.select(".num").attr("y", meio).each(function (d) {
      const el = this, de = +(el.dataset.v ?? d.uf);
      el.dataset.v = d.uf;
      const direita = d.uf >= d.brasil || x(d.uf) - m.l < 48;
      d3.select(el).attr("text-anchor", direita ? "start" : "end").transition().duration(dur())
        .attr("x", direita ? x(Math.max(d.uf, d.brasil)) + r + 6 : x(d.uf) - r - 6)
        .tween("t", () => { const i = d3.interpolateNumber(de, d.uf); return t => { el.textContent = `${fmt(i(t), 0)}%`; }; });
    });
    it.on("mousemove", (ev, d) => mostrarDica(ev, `<b>${d.fator}</b><br>${u.nome}: ${fmt(d.uf)}% dos óbitos<br>Brasil: ${fmt(d.brasil)}%`))
      .on("mouseleave", esconderDica);
  }

  // ------------------------------------------------------------ lente 3: fatores (base do ECVD)
  function desenharFatores() {
    forest(); peso(); gestacao(); calor(); prenatal();
  }

  function forest() {
    const caixa = d3.select("#fat-forest"), svg = caixa.select("svg");
    const { w, h } = tamanho(caixa);
    const dados = E.forest;
    const rotW = d3.max(dados, d => larguraTexto(d.fator)) + 12;
    const m = { t: 8, r: 48, b: fs() * 3.1, l: rotW };
    const x = d3.scaleLog().domain([0.5, 80]).range([m.l, w - m.r]);
    const y = d3.scaleBand().domain(dados.map(d => d.fator)).range([m.t, h - m.b]).padding(0.3);
    svg.selectAll("*").remove();
    svg.append("g").attr("class", "eixo").attr("transform", `translate(0,${h - m.b})`)
      .call(d3.axisBottom(x).tickValues([0.5, 1, 2, 5, 10, 20, 50]).tickSize(-(h - m.b - m.t)).tickFormat(v => fmt(v, v < 1 ? 1 : 0)))
      .call(a => a.select(".domain").remove()).call(a => a.selectAll(".tick line").attr("stroke", "#EDEBE6"));
    svg.append("text").attr("class", "nota").attr("x", (m.l + w - m.r) / 2).attr("y", h - 4).attr("text-anchor", "middle").text("odds ratio (escala logarítmica)");
    svg.append("line").attr("x1", x(1)).attr("x2", x(1)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", "#1F1F1F").attr("stroke-width", 1.5);
    const g = svg.selectAll("g.f").data(dados).join("g").attr("class", "f").attr("transform", d => `translate(0,${y(d.fator)})`);
    const meio = y.bandwidth() / 2;
    const corF = d => (d.or > 1 ? C.obito : C.sobrevivente);
    g.append("text").attr("class", "valor").attr("x", m.l - 10).attr("y", meio).attr("dy", "0.35em").attr("text-anchor", "end").text(d => d.fator);
    g.append("line").attr("y1", meio).attr("y2", meio).attr("x1", x(1)).attr("x2", x(1)).attr("stroke", corF).attr("stroke-width", 2.5)
      .transition().duration(dur() * 1.4).delay((d, k) => k * 50).attr("x1", d => x(d.inf)).attr("x2", d => x(d.sup));
    g.append("circle").attr("cy", meio).attr("r", Math.max(5, Math.min(8, y.bandwidth() * 0.32))).attr("fill", corF).attr("cx", x(1))
      .transition().duration(dur() * 1.4).delay((d, k) => k * 50).attr("cx", d => x(d.or));
    g.append("text").attr("class", "valor").attr("y", meio).attr("dy", "0.35em").attr("x", d => x(Math.max(d.sup, 1)) + 8).style("opacity", 0)
      .text(d => fmt(d.or, d.or < 1 ? 2 : 1)).transition().delay((d, k) => dur() * 1.2 + k * 50).duration(300).style("opacity", 1);
    g.on("mousemove", (ev, d) => mostrarDica(ev, `<b>${d.fator}</b><br>OR ${fmt(d.or, 2)} (IC ${fmt(d.inf, 2)}–${fmt(d.sup, 2)})<br>${fmt(d.p_obitos)}% dos óbitos · ${fmt(d.p_sobrev)}% dos sobreviventes`))
      .on("mouseleave", esconderDica);
  }

  function peso() {
    const caixa = d3.select("#fat-peso"), svg = caixa.select("svg");
    const { w, h } = tamanho(caixa);
    const P = E.peso, b = P.bordas;
    const m = { t: 8, r: 10, b: fs() * 2.9, l: 40 };
    const x = d3.scaleLinear().domain([0, 5250]).range([m.l, w - m.r]);
    const ymax = d3.max([...P.grupos.obito.pct, ...P.grupos.sobrevivente.pct]);
    const y = d3.scaleLinear().domain([0, ymax * 1.12]).range([h - m.b, m.t]);
    svg.selectAll("*").remove();
    svg.append("rect").attr("x", x(0)).attr("width", x(2500) - x(0)).attr("y", m.t).attr("height", h - m.b - m.t).attr("fill", "#F3F1EC");
    svg.append("text").attr("class", "nota").attr("x", x(1250)).attr("y", m.t + 15).attr("text-anchor", "middle").text("baixo peso (< 2.500 g)");
    svg.append("g").attr("class", "eixo").attr("transform", `translate(0,${h - m.b})`)
      .call(d3.axisBottom(x).tickValues([0, 1000, 2000, 3000, 4000, 5000]).tickFormat(v => fmtInt(v))).call(a => a.select(".domain").attr("stroke", "#D6D3CC"));
    svg.append("g").attr("class", "eixo").attr("transform", `translate(${m.l},0)`)
      .call(d3.axisLeft(y).ticks(4).tickSize(-(w - m.l - m.r)).tickFormat(v => `${v}%`))
      .call(a => a.select(".domain").remove()).call(a => a.selectAll(".tick line").attr("stroke", "#EDEBE6"));
    svg.append("text").attr("class", "nota").attr("x", (m.l + w - m.r) / 2).attr("y", h - 2).attr("text-anchor", "middle").text("peso ao nascer (g)");
    const pts = arr => arr.map((v, i) => [b[i], v]).concat([[b[b.length - 1], arr[arr.length - 1]]]);
    [["sobrevivente", C.sobrevivente], ["obito", C.obito]].forEach(([k, c]) => {
      const dados = pts(P.grupos[k].pct);
      const area = d3.area().curve(d3.curveStepAfter).x(d => x(d[0])).y0(y(0)).y1(d => y(d[1]));
      const linha = d3.line().curve(d3.curveStepAfter).x(d => x(d[0])).y(d => y(d[1]));
      svg.append("path").attr("d", area(dados)).attr("fill", c).attr("fill-opacity", 0.08);
      const p = svg.append("path").attr("d", linha(dados)).attr("fill", "none").attr("stroke", c).attr("stroke-width", 2.2);
      const L = p.node().getTotalLength();
      p.attr("stroke-dasharray", `${L} ${L}`).attr("stroke-dashoffset", est.semAnim ? 0 : L)
        .transition().duration(dur() * 1.6).ease(d3.easeCubicOut).attr("stroke-dashoffset", 0);
      const med = P.grupos[k].mediana;
      svg.append("line").attr("x1", x(med)).attr("x2", x(med)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", c).attr("stroke-width", 1.5);
      // óbito: rótulo à esquerda da própria mediana; sobrevivente: à direita do pico, em área vazia
      const esq = k === "obito", rx = esq ? x(med) - 6 : x(4000);
      const rot = svg.append("text").attr("class", "valor").attr("x", rx).attr("y", esq ? m.t + fs() * 3.2 : y(ymax * 0.62)).attr("text-anchor", esq ? "end" : "start")
        .html(`<tspan font-weight="700">${esq ? "Óbito" : "Sobrevivente"}</tspan><tspan x="${rx}" dy="1.25em">mediana ${fmtInt(med)} g</tspan>`);
      // em telas estreitas o rótulo do sobrevivente passaria da borda: encosta na direita e sobe para a área vazia
      if (!esq) {
        const larg = rot.node().getBBox().width, lim = w - 4;
        if (rx + larg > lim) {
          const nx = lim - larg;
          rot.attr("x", nx).attr("y", y(ymax * 0.86)).selectAll("tspan").filter((d, i) => i === 1).attr("x", nx);
        }
      }
    });
  }

  function gestacao() {
    const caixa = d3.select("#fat-gestacao"), svg = caixa.select("svg");
    const { w, h } = tamanho(caixa);
    const G = E.gestacao, cats = G.categorias;
    const m = { t: 26, r: 6, b: fs() * 2.9, l: 6 };
    const x0 = d3.scaleBand().domain(cats).range([m.l, w - m.r]).paddingInner(0.28).paddingOuter(0.05);
    const x1 = d3.scaleBand().domain(["sobrevivente", "obito"]).range([0, x0.bandwidth()]).padding(0.08);
    const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t + 14]);
    svg.selectAll("*").remove();
    legendaGrupos(svg, m.l, 4);
    svg.append("g").attr("class", "eixo").attr("transform", `translate(0,${h - m.b})`).call(d3.axisBottom(x0).tickSize(0).tickPadding(8))
      .call(a => a.select(".domain").attr("stroke", "#D6D3CC"));
    svg.append("text").attr("class", "nota").attr("x", (m.l + w - m.r) / 2).attr("y", h - 2).attr("text-anchor", "middle").text("semanas de gestação");
    const g = svg.selectAll("g.c").data(cats).join("g").attr("transform", d => `translate(${x0(d)},0)`);
    ["sobrevivente", "obito"].forEach(k => {
      const c = k === "obito" ? C.obito : C.sobrevivente;
      g.append("rect").attr("x", x1(k)).attr("width", x1.bandwidth()).attr("rx", 3).attr("fill", c).attr("y", y(0)).attr("height", 0)
        .transition().duration(dur()).delay((d, i) => i * 40).attr("y", (d, i) => y(G[k][i])).attr("height", (d, i) => y(0) - y(G[k][i]));
      g.append("text").attr("class", "valor").attr("text-anchor", "middle").attr("x", x1(k) + x1.bandwidth() / 2)
        .attr("y", (d, i) => y(G[k][i]) - 5).text((d, i) => (G[k][i] >= 0.5 ? `${fmt(G[k][i], 0)}%` : ""));
    });
  }

  function legendaGrupos(svg, x, y) {
    const l = svg.append("g").attr("transform", `translate(${x},${y})`);
    [["Sobrevivente", C.sobrevivente], ["Óbito neonatal", C.obito]].reduce((acc, [t, c]) => {
      l.append("rect").attr("x", acc).attr("width", 12).attr("height", 12).attr("rx", 2).attr("fill", c);
      l.append("text").attr("class", "nota").attr("x", acc + 17).attr("y", 10).text(t);
      return acc + 17 + larguraTexto(t) + 16;
    }, 0);
  }

  function calor() {
    const caixa = d3.select("#fat-calor"), svg = caixa.select("svg");
    const { w, h } = tamanho(caixa);
    const H = E.calor;
    const rotW = d3.max(H.linhas, t => larguraTexto(t)) + 10;
    const m = { t: 24, r: 4, b: 4, l: rotW };
    const x = d3.scaleBand().domain(H.colunas).range([m.l, w - m.r]).padding(0.06);
    const y = d3.scaleBand().domain(H.linhas).range([m.t, h - m.b]).padding(0.08);
    const esc = d3.scaleLinear().domain(d3.range(C.sequencial.length).map(i => (100 * i) / (C.sequencial.length - 1))).range(C.sequencial);
    svg.selectAll("*").remove();
    svg.append("g").selectAll("text").data(H.colunas).join("text").attr("class", "nota").attr("text-anchor", "middle")
      .attr("x", d => x(d) + x.bandwidth() / 2).attr("y", m.t - 8).text(d => d);
    svg.append("g").selectAll("text").data(H.linhas).join("text").attr("class", "nota").attr("text-anchor", "end").attr("dy", "0.35em")
      .attr("x", m.l - 8).attr("y", d => y(d) + y.bandwidth() / 2).text(d => d);
    const cel = [];
    H.linhas.forEach((l, i) => H.colunas.forEach((c, j) => cel.push({ l, c, v: H.valores[i][j], i, j })));
    const g = svg.selectAll("g.cel").data(cel).join("g").attr("transform", d => `translate(${x(d.c)},${y(d.l)})`);
    g.append("rect").attr("width", x.bandwidth()).attr("height", y.bandwidth()).attr("rx", 3)
      .attr("fill", d => (d.v == null ? "#F6F5F2" : C.sequencial[0]))
      .transition().duration(dur()).delay(d => (d.i + d.j) * 35).attr("fill", d => (d.v == null ? "#F6F5F2" : esc(d.v)));
    g.append("text").attr("x", x.bandwidth() / 2).attr("y", y.bandwidth() / 2).attr("dy", "0.35em").attr("text-anchor", "middle")
      .style("font-size", "var(--t-rot)").style("font-weight", d => (d.v == null ? 400 : 600))
      .attr("fill", d => (d.v == null ? "#9E9E9E" : corTexto(d3.color(esc(d.v)).formatHex()))).text(d => (d.v == null ? "n < 30" : `${fmt(d.v, 0)}%`));
  }

  function prenatal() {
    const caixa = d3.select("#fat-prenatal"), svg = caixa.select("svg");
    const { w, h } = tamanho(caixa);
    const P = E.prenatal;
    const m = { t: 10, r: 12, b: fs() * 2.9, l: 40 };
    const x = d3.scaleLinear().domain([0, 15]).range([m.l, w - m.r]);
    const y = d3.scaleLinear().domain([0, 100]).range([h - m.b, m.t]);
    svg.selectAll("*").remove();
    svg.append("g").attr("class", "eixo").attr("transform", `translate(${m.l},0)`)
      .call(d3.axisLeft(y).ticks(4).tickSize(-(w - m.l - m.r)).tickFormat(v => `${v}%`))
      .call(a => a.select(".domain").remove()).call(a => a.selectAll(".tick line").attr("stroke", "#EDEBE6"));
    svg.append("g").attr("class", "eixo").attr("transform", `translate(0,${h - m.b})`)
      .call(d3.axisBottom(x).tickValues([0, 3, 6, 9, 12, 15]).tickFormat(v => (v === 15 ? "15+" : v))).call(a => a.select(".domain").attr("stroke", "#D6D3CC"));
    svg.append("text").attr("class", "nota").attr("x", (m.l + w - m.r) / 2).attr("y", h - 2).attr("text-anchor", "middle").text("consultas de pré-natal");
    svg.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", y(50)).attr("y2", y(50)).attr("stroke", C.brasil).attr("stroke-width", 1.2);
    svg.append("text").attr("class", "nota").attr("x", m.l + 4).attr("y", y(50) + 15).text("média da amostra: 50%");
    svg.append("line").attr("x1", x(6)).attr("x2", x(6)).attr("y1", m.t).attr("y2", h - m.b).attr("stroke", C.sobrevivente).attr("stroke-width", 1.5);
    svg.append("text").attr("class", "nota").attr("x", x(6) + 6).attr("y", m.t + 12).attr("fill", C.sobrevivente).style("fill", C.sobrevivente).text("mínimo do Ministério: 6");
    const linha = d3.line().x(d => x(d.consultas)).y(d => y(d.pct));
    const p = svg.append("path").attr("d", linha(P)).attr("fill", "none").attr("stroke", C.obito).attr("stroke-width", 2.5);
    const L = p.node().getTotalLength();
    p.attr("stroke-dasharray", `${L} ${L}`).attr("stroke-dashoffset", est.semAnim ? 0 : L).transition().duration(dur() * 1.6).attr("stroke-dashoffset", 0);
    svg.selectAll("circle.p").data(P).join("circle").attr("class", "p").attr("cx", d => x(d.consultas)).attr("cy", d => y(d.pct))
      .attr("r", 4.5).attr("fill", C.obito).attr("stroke", "white").attr("stroke-width", 1.5)
      .on("mousemove", (ev, d) => mostrarDica(ev, `<b>${d.consultas}${d.consultas === 15 ? "+" : ""} consultas</b><br>${fmt(d.pct, 0)}% de óbitos na amostra<br>n = ${fmtInt(d.n)}`))
      .on("mouseleave", esconderDica);
    [P[0], P.find(d => d.consultas === 10)].forEach(d => {
      svg.append("text").attr("class", "valor-forte").attr("x", x(d.consultas)).attr("y", y(d.pct) - 12).attr("text-anchor", "middle").text(`${fmt(d.pct, 0)}%`);
    });
  }

  // ------------------------------------------------------------ lente 4: laudo
  function desenharLaudo() {
    const u = UF.get(est.uf);
    d3.select("#lau-titulo").text(`Laudo automatizado · ${u.nome}`);
    const pdf = `../saidas/laudos/laudo_neovigia_${u.sigla}.pdf`;
    d3.select("#lau-abrir").attr("href", pdf);
    d3.select("#lau-baixar").attr("href", pdf).attr("download", `laudo_neovigia_${u.sigla}.pdf`);
    [1, 2].forEach(p => {
      const img = d3.select(`#lau-p${p}`), alvo = `previas/${u.sigla}-${p}.webp`;
      if (img.attr("src") === alvo) return;
      img.style("opacity", 0.15);
      const pre = new Image();
      pre.onload = () => img.attr("src", alvo).style("opacity", 1);
      pre.src = alvo;
    });
  }

  // ------------------------------------------------------------ orquestração
  const FONTES = {
    panorama: `Fonte: SIM e SINASC 2023 (DATASUS), linkage com município de residência (${fmtInt(T.registros)} registros). Taxas estimadas a partir da amostra caso-controle; a nacional fica 7% acima da oficial.`,
    estado: "Fonte: SIM e SINASC 2023 (DATASUS). Parcela associada = fração atribuível de Miettinen com OR de Mantel-Haenszel ajustada pela idade gestacional; mede associação, não causa.",
    fatores: `Fonte: SIM e SINASC 2023 (DATASUS), base do Estudo de Caso (${fmtInt(E.registros)} registros: metade óbitos, metade sobreviventes sorteados).`,
    laudo: "Os 27 laudos ficam em neovigia/saidas/laudos e são gerados com: python gerar.py",
  };

  let lenteAnterior = null;
  function atualizar() {
    // entrar ou sair de "Por quê" anima a largura da coluna do mapa: redesenha quando a transição termina
    const mudouColuna = lenteAnterior !== null && (lenteAnterior === "fatores") !== (est.lente === "fatores");
    lenteAnterior = est.lente;
    if (mudouColuna) setTimeout(() => { est.semAnim = est.lente !== "fatores"; atualizar(); est.semAnim = false; }, DUR + 40);
    d3.select(".palco").attr("data-lente", est.lente);
    d3.selectAll(".lentes button").attr("aria-selected", function () { return String(this.dataset.lente === est.lente); });
    d3.select("#rotulo-estado").text(UF.get(est.uf).nome);
    d3.select("#fonte").text(FONTES[est.lente]);
    desenharChips(); desenharLegenda(); desenharCartao();
    if (est.lente !== "fatores") desenharMapa();
    if (est.lente === "panorama") desenharPanorama();
    if (est.lente === "estado") desenharEstado();
    if (est.lente === "fatores" && !mudouColuna) desenharFatores();
    if (est.lente === "laudo") desenharLaudo();
    realcar(null);
  }

  d3.selectAll(".lentes button").on("click", function () { trocarLente(this.dataset.lente); });
  window.addEventListener("keydown", ev => {
    if (["1", "2", "3", "4"].includes(ev.key)) trocarLente(["panorama", "estado", "fatores", "laudo"][+ev.key - 1]);
    if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
      const ord = ordenadas(est.ind).map(u => u.sigla), i = ord.indexOf(est.uf);
      selecionar(ord[(i + (ev.key === "ArrowRight" ? 1 : -1) + ord.length) % ord.length]);
      ev.preventDefault();
    }
  });

  // redesenho no redimensionamento, sem animação
  let espera;
  window.addEventListener("resize", () => {
    clearTimeout(espera);
    espera = setTimeout(() => { est.semAnim = true; atualizar(); est.semAnim = false; }, 120);
  });

  document.fonts.ready.then(atualizar);
})();
