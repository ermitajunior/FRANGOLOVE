"use strict";
// Painel do Caixa (Administrador → Caixa e Vendas → Painel do Caixa): quanto entrou, quanto saiu, quanto sobrou,
// onde mais gastou e a evolução no período — de forma resumida, com gráficos simples.

const PERIODOS_PAINEL = [
  ["mes", "Este mês"], ["mespassado", "Mês passado"], ["7dias", "Últimos 7 dias"], ["30dias", "Últimos 30 dias"],
  ["ano", "Este ano"], ["anopassado", "Ano passado"], ["datas", "Escolher datas…"],
];
const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Início e fim (ms) do período escolhido, mais o período anterior do mesmo tamanho (para comparar). */
function intervaloPainel() {
  const hoje = diaChave(agoraCerta()), a = Number(hoje.slice(0, 4)), m = Number(hoje.slice(5, 7));
  const dia = (y, mm, d) => y + "-" + dois(mm) + "-" + dois(d);
  const fimDia = k => inputParaData(k).getTime() + 86400000 - 1;
  const ultimo = (y, mm) => new Date(Date.UTC(y, mm, 0)).getUTCDate();
  let ini, fim, nome, agrupar = "dia", anterior;
  const tipo = $("pcPeriodo").value;
  if (tipo === "mes") {
    ini = dia(a, m, 1); fim = hoje; nome = MESES_CURTOS[m - 1] + "/" + a;
    const y = m === 1 ? a - 1 : a, mm = m === 1 ? 12 : m - 1, d = Math.min(Number(hoje.slice(8, 10)), ultimo(y, mm));
    anterior = [dia(y, mm, 1), dia(y, mm, d), "o mesmo período do mês passado (1 a " + d + "/" + dois(mm) + ")"];
  }
  else if (tipo === "mespassado") { const y = m === 1 ? a - 1 : a, mm = m === 1 ? 12 : m - 1; ini = dia(y, mm, 1); fim = dia(y, mm, ultimo(y, mm)); nome = MESES_CURTOS[mm - 1] + "/" + y; anterior = [dia(mm === 1 ? y - 1 : y, mm === 1 ? 12 : mm - 1, 1), null, "o mês anterior"]; }
  else if (tipo === "7dias" || tipo === "30dias") { const n = tipo === "7dias" ? 7 : 30; ini = diaChave(inputParaData(hoje).getTime() - (n - 1) * 86400000); fim = hoje; nome = "últimos " + n + " dias"; anterior = [diaChave(inputParaData(ini).getTime() - n * 86400000), null, "os " + n + " dias anteriores"]; }
  else if (tipo === "ano") { ini = dia(a, 1, 1); fim = hoje; nome = String(a); agrupar = "mes"; anterior = [dia(a - 1, 1, 1), dia(a - 1, m, Math.min(Number(hoje.slice(8, 10)), ultimo(a - 1, m))), "o mesmo período de " + (a - 1)]; }
  else if (tipo === "anopassado") { ini = dia(a - 1, 1, 1); fim = dia(a - 1, 12, 31); nome = String(a - 1); agrupar = "mes"; anterior = [dia(a - 2, 1, 1), null, String(a - 2)]; }
  else {
    ini = $("pcDe").value || dia(a, m, 1); fim = $("pcAte").value || hoje;
    if (fim < ini) { const t = ini; ini = fim; fim = t; }
    nome = diaExibir(ini) + " a " + diaExibir(fim);
    const dias = Math.round((inputParaData(fim) - inputParaData(ini)) / 86400000) + 1;
    agrupar = dias > 62 ? "mes" : "dia";
    anterior = [diaChave(inputParaData(ini).getTime() - dias * 86400000), null, "o período anterior"];
  }
  const iniMs = inputParaData(ini).getTime(), fimMs = fimDia(fim);
  const antIni = inputParaData(anterior[0]).getTime(), antFim = anterior[1] ? fimDia(anterior[1]) : iniMs - 1;
  return { ini: ini, fim: fim, iniMs: iniMs, fimMs: fimMs, antIni: antIni, antFim: antFim, nome: nome, nomeAnterior: anterior[2], agrupar: agrupar };
}

function somarCaixas(caixas) {
  const r = { vendas: 0, maquininha: 0, dinheiro: 0, gastos: 0, gastoDinheiro: 0, gastoCartao: 0, fechados: 0, abertos: 0, porCategoria: {}, dif: 0 };
  caixas.forEach(c => {
    if (c.status !== "Fechado") { r.abertos++; return; }
    r.fechados++;
    const maq = Number(c.vendasMaquininha) || 0, din = Number(c.vendasDinheiro) || 0;
    r.maquininha += maq; r.dinheiro += din; r.vendas += maq + din;
    (c.gastos || []).forEach(g => {
      if (!g.gasto || !(Number(g.valor) > 0)) return;
      const v = Number(g.valor), cat = g.categoria === "Outro" && g.descricao ? "Outro: " + g.descricao : g.categoria;
      r.gastos += v;
      if (g.forma === "Cartão") r.gastoCartao += v; else r.gastoDinheiro += v;
      const chave = cat.startsWith("Outro") ? "Outros gastos" : cat;
      r.porCategoria[chave] = (r.porCategoria[chave] || 0) + v;
    });
  });
  r.resultado = r.vendas - r.gastos;
  return r;
}
function variacao(atual, antes) {
  if (!antes) return atual ? '<span class="pc-var">novo</span>' : "";
  const p = Math.round((atual - antes) / antes * 100);
  if (!p) return '<span class="pc-var">= igual</span>';
  return '<span class="pc-var ' + (p > 0 ? "sobe" : "desce") + '">' + (p > 0 ? "▲ " : "▼ ") + Math.abs(p) + "%</span>";
}

let painelDados = null;
async function abrirPainelCaixa() {
  if (!$("pcPeriodo").options.length) {
    $("pcPeriodo").innerHTML = PERIODOS_PAINEL.map(p => '<option value="' + p[0] + '">' + p[1] + "</option>").join("");
  }
  carregarPainelCaixa();
}
async function carregarPainelCaixa() {
  $("pcDatas").classList.toggle("oculto", $("pcPeriodo").value !== "datas");
  const p = intervaloPainel();
  const corpo = $("pcCorpo"); corpo.innerHTML = '<p class="vazio">Calculando…</p>';
  try {
    const r = await api("caixaHistorico", { inicio: p.antIni, fim: p.fimMs });
    const atual = r.caixas.filter(c => c.aberturaMs >= p.iniMs && c.aberturaMs <= p.fimMs);
    const antes = r.caixas.filter(c => c.aberturaMs >= p.antIni && c.aberturaMs <= p.antFim);
    painelDados = { p: p, atual: atual, t: somarCaixas(atual), a: somarCaixas(antes), pdv: null };
    try { const v = await api("vendasPeriodo", { inicio: p.iniMs, fim: p.fimMs }); if (v.totais.qtd) painelDados.pdv = v; } catch (e) { /* sem PDV ainda */ }
  } catch (e) { corpo.innerHTML = '<p class="vazio">' + esc(e.message) + "</p>"; return; }
  desenharPainelCaixa();
}

function desenharPainelCaixa() {
  const { p, atual, t, a } = painelDados, corpo = $("pcCorpo");
  if (!t.fechados && !painelDados.pdv) {
    corpo.innerHTML = '<p class="vazio">Nenhum caixa fechado em ' + esc(p.nome) + "." + (t.abertos ? "<br>" + t.abertos + " caixa(s) ainda aberto(s)." : "") + "</p>";
    return;
  }
  if (!t.fechados) {   // ainda sem caixa fechado no período: mostra só as vendas do PDV
    const pdv0 = painelDados.pdv, top0 = pdv0.produtos.slice(0, 8), max0 = Math.max(1, ...top0.map(x => x.total));
    corpo.innerHTML = '<div class="pc-frase">Ainda não há caixa fechado em <strong>' + esc(p.nome) + "</strong>. Pelo PDV foram <strong>" + pdv0.totais.qtd + " pedido(s)</strong>, somando <strong>" + moeda(pdv0.totais.total) + "</strong>.</div>" +
      '<div class="painel pc-bloco"><h3>🍗 Mais vendidos (PDV)</h3>' + top0.map((x, i) => '<div class="pc-barra-h' + (i === 0 ? " topo" : "") + '"><div class="pc-rot"><span>' + esc(x.nome) + " <small>(" + x.qtd + ")</small></span><span><strong>" + moeda(x.total) + "</strong></span></div>" +
        '<div class="pc-trilho"><div style="width:' + Math.max(x.total / max0 * 100, 2).toFixed(1) + '%;background:#1565C0"></div></div></div>').join("") + "</div>";
    return;
  }
  const cats = Object.entries(t.porCategoria).sort((x, y) => y[1] - x[1]);
  const maior = cats[0];
  const sobrou = t.resultado >= 0;
  // frase-resumo
  let html = '<div class="pc-frase">Em <strong>' + esc(p.nome) + "</strong> entrou <strong>" + moeda(t.vendas) + "</strong>, saiu <strong>" + moeda(t.gastos) +
    "</strong> e " + (sobrou ? "sobrou" : "faltou") + ' <strong class="' + (sobrou ? "pc-pos" : "pc-neg") + '">' + moeda(Math.abs(t.resultado)) + "</strong>." +
    (maior ? " O maior gasto foi com <strong>" + esc(maior[0]) + "</strong> (" + Math.round(maior[1] / (t.gastos || 1) * 100) + "% dos gastos)." : "") + "</div>";
  // cartões
  html += '<div class="pc-cards">' +
    '<div class="pc-card entrou"><span>💰 Entrou (vendas)</span><strong>' + moeda(t.vendas) + "</strong>" + variacao(t.vendas, a.vendas) + "</div>" +
    '<div class="pc-card saiu"><span>💸 Saiu (gastos)</span><strong>' + moeda(t.gastos) + "</strong>" + variacao(t.gastos, a.gastos) + "</div>" +
    '<div class="pc-card ' + (sobrou ? "sobrou" : "faltou") + '"><span>' + (sobrou ? "📈 Sobrou" : "📉 Faltou") + "</span><strong>" + moeda(Math.abs(t.resultado)) + "</strong>" + variacao(t.resultado, a.resultado) + "<small>vendas − gastos do caixa</small></div>" +
    '<div class="pc-card"><span>🧾 Caixas fechados</span><strong>' + t.fechados + "</strong><small>média de " + moeda(t.vendas / t.fechados) + " por caixa</small></div>" +
    "</div>" +
    '<p class="dica pc-comp">▲▼ comparado com ' + esc(p.nomeAnterior) + (t.abertos ? " • " + t.abertos + " caixa(s) aberto(s) não entram na conta" : "") + "</p>";
  // onde mais gastou
  if (cats.length) {
    html += '<div class="painel pc-bloco"><h3>🔎 Onde mais gastou</h3>' + cats.map(([c, v], i) => {
      const pct = v / (t.gastos || 1) * 100;
      return '<div class="pc-barra-h' + (i === 0 ? " topo" : "") + '"><div class="pc-rot"><span>' + esc(c) + "</span><span><strong>" + moeda(v) + "</strong> <small>" + Math.round(pct) + "%</small></span></div>" +
        '<div class="pc-trilho"><div style="width:' + Math.max(pct, 2).toFixed(1) + '%"></div></div></div>';
    }).join("") +
      '<p class="dica" style="margin-bottom:0">Pagos em dinheiro: <strong>' + moeda(t.gastoDinheiro) + "</strong> • no cartão: <strong>" + moeda(t.gastoCartao) + "</strong></p></div>";
  }
  // como recebeu
  const pm = t.vendas ? t.maquininha / t.vendas * 100 : 0;
  html += '<div class="painel pc-bloco"><h3>💳 Como recebeu</h3>' +
    '<div class="pc-divisao"><div class="maq" style="width:' + pm.toFixed(1) + '%"></div><div class="din" style="width:' + (100 - pm).toFixed(1) + '%"></div></div>' +
    '<div class="pc-legenda"><span><i class="maq"></i> Maquininha <strong>' + moeda(t.maquininha) + "</strong> (" + Math.round(pm) + '%)</span><span><i class="din"></i> Dinheiro <strong>' + moeda(t.dinheiro) + "</strong> (" + Math.round(100 - pm) + "%)</span></div></div>";
  // evolução
  const grupos = {};
  atual.filter(c => c.status === "Fechado").forEach(c => {
    const k = p.agrupar === "mes" ? diaChave(c.aberturaMs).slice(0, 7) : diaChave(c.aberturaMs);
    const s = grupos[k] = grupos[k] || { v: 0, g: 0 };
    s.v += (Number(c.vendasMaquininha) || 0) + (Number(c.vendasDinheiro) || 0);
    s.g += (c.gastos || []).reduce((x, g) => x + (g.gasto ? Number(g.valor) || 0 : 0), 0);
  });
  const chaves = [];
  if (p.agrupar === "mes") { let k = p.ini.slice(0, 7); while (k <= p.fim.slice(0, 7)) { chaves.push(k); const y = Number(k.slice(0, 4)), mm = Number(k.slice(5, 7)); k = mm === 12 ? (y + 1) + "-01" : y + "-" + dois(mm + 1); } }
  else { let ms = inputParaData(p.ini).getTime(); const f = inputParaData(p.fim).getTime(); while (ms <= f) { chaves.push(diaChave(ms)); ms += 86400000; } }
  const max = Math.max(1, ...chaves.map(k => Math.max((grupos[k] || {}).v || 0, (grupos[k] || {}).g || 0)));
  const melhor = chaves.filter(k => grupos[k]).sort((x, y) => grupos[y].v - grupos[x].v)[0];
  html += '<div class="painel pc-bloco"><h3>📊 ' + (p.agrupar === "mes" ? "Mês a mês" : "Dia a dia") + "</h3>" +
    '<div class="pc-colunas" style="--n:' + chaves.length + '">' + chaves.map((k, i) => {
      const s = grupos[k] || { v: 0, g: 0 };
      const rot = p.agrupar === "mes" ? MESES_CURTOS[Number(k.slice(5, 7)) - 1] : k.slice(8, 10);
      return '<div class="pc-col" title="' + esc(p.agrupar === "mes" ? rot + "/" + k.slice(0, 4) : diaExibir(k)) + ": vendas " + moeda(s.v) + ", gastos " + moeda(s.g) + '">' +
        '<div class="pc-par"><div class="v" style="height:' + (s.v / max * 100).toFixed(1) + '%"></div><div class="g" style="height:' + (s.g / max * 100).toFixed(1) + '%"></div></div><small>' + (chaves.length <= 16 || i % 2 === 0 || i === chaves.length - 1 ? rot : "&nbsp;") + "</small></div>";
    }).join("") + "</div>" +
    '<div class="pc-legenda"><span><i class="v"></i> Vendas</span><span><i class="g"></i> Gastos</span>' +
    (melhor ? "<span>⭐ Melhor " + (p.agrupar === "mes" ? "mês" : "dia") + ": <strong>" + (p.agrupar === "mes" ? MESES_CURTOS[Number(melhor.slice(5, 7)) - 1] + "/" + melhor.slice(0, 4) : diaExibir(melhor)) + "</strong> (" + moeda(grupos[melhor].v) + ")</span>" : "") +
    "</div></div>";
  const pdv = painelDados.pdv;
  if (pdv) {
    const top = pdv.produtos.slice(0, 6), maxP = Math.max(1, ...top.map(x => x.total));
    html += '<div class="painel pc-bloco"><h3>🍗 Mais vendidos (PDV)</h3>' +
      '<p class="dica" style="margin-top:0">' + pdv.totais.qtd + " pedido(s) • ticket médio <strong>" + moeda(pdv.totais.total / pdv.totais.qtd) + "</strong>" + (pdv.totais.canceladas ? " • " + pdv.totais.canceladas + " cancelado(s)" : "") + "</p>" +
      top.map((x, i) => '<div class="pc-barra-h' + (i === 0 ? " topo" : "") + '"><div class="pc-rot"><span>' + esc(x.nome) + " <small>(" + x.qtd + ")</small></span><span><strong>" + moeda(x.total) + "</strong></span></div>" +
        '<div class="pc-trilho"><div style="width:' + Math.max(x.total / maxP * 100, 2).toFixed(1) + '%;background:#1565C0"></div></div></div>').join("") + "</div>";
  }
  html += '<button class="btn whats largo" id="pcWhats">📲 Enviar resumo no WhatsApp</button>';
  corpo.innerHTML = html;
  $("pcWhats").onclick = () => {
    const linhas = ["*📊 RESUMO DO CAIXA — " + p.nome.toUpperCase() + "*", $("nomeEmpresa").textContent, "",
      "💰 Entrou: *" + moeda(t.vendas) + "*", "   Maquininha: " + moeda(t.maquininha) + " • Dinheiro: " + moeda(t.dinheiro),
      "💸 Saiu: *" + moeda(t.gastos) + "*", (sobrou ? "📈 Sobrou: *" : "📉 Faltou: *") + moeda(Math.abs(t.resultado)) + "*",
      "🧾 Caixas fechados: " + t.fechados, ""];
    if (cats.length) { linhas.push("*Onde mais gastou:*"); cats.slice(0, 6).forEach(([c, v]) => linhas.push("• " + c + ": " + moeda(v) + " (" + Math.round(v / (t.gastos || 1) * 100) + "%)")); }
    enviarWhatsApp(linhas.join("\n"));
  };
}

(function () {
  ICONES.painel = "M5,9.2h3V19H5V9.2zM10.6,5h2.8v14h-2.8V5zM16.2,13H19v6h-2.8V13z";
  const item = { tela: "caixapainel", titulo: "Painel do Caixa", cor: "#1565C0", icone: "painel", admin: true, abrir: abrirPainelCaixa };
  TELAS.push(item); TELAS_ADMIN.push("caixapainel");
  document.querySelector("main").insertAdjacentHTML("beforeend", `
  <section id="tela-caixapainel" class="oculto">
    <div class="painel">
      <label for="pcPeriodo">Período</label>
      <select id="pcPeriodo"></select>
      <div id="pcDatas" class="linha oculto" style="margin-top:8px"><div><label>De</label><input type="date" id="pcDe"></div><div><label>Até</label><input type="date" id="pcAte"></div></div>
    </div>
    <div id="pcCorpo"></div>
  </section>`);
})();
document.addEventListener("change", e => {
  const id = e.target && e.target.id;
  if (id === "pcPeriodo" || id === "pcDe" || id === "pcAte") carregarPainelCaixa();
});
