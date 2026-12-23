"use strict";
// Histórico geral (Administrador → Geral → Histórico): tudo o que foi feito no app, por quem e quando.

let histDados = [];
async function abrirHistoricoGeral() {
  if (!$("hgDe").value) {
    const hoje = new Date();
    $("hgAte").value = diaChave(hoje.getTime());
    $("hgDe").value = diaChave(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 6).getTime());
  }
  carregarHistoricoGeral();
}
async function carregarHistoricoGeral() {
  const ul = $("hgLista"); ul.innerHTML = '<li class="vazio">Carregando…</li>';
  const ini = inputParaData($("hgDe").value).getTime(), fim = inputParaData($("hgAte").value).getTime() + 86400000 - 1;
  try {
    const r = await api("atividades", { inicio: ini, fim: fim });
    histDados = r.atividades;
  } catch (e) {
    ul.innerHTML = '<li class="vazio">' + esc(/desconhecida/i.test(e.message) ? "A planilha ainda está se atualizando. Tente de novo em alguns minutos." : e.message) + "</li>";
    return;
  }
  // filtros de pessoa e área com o que apareceu no período
  const preencher = (id, valores, rotulo) => {
    const sel = $(id), atual = sel.value;
    sel.innerHTML = '<option value="">' + rotulo + "</option>" + [...new Set(valores)].sort((a, b) => a.localeCompare(b, "pt-BR")).map(v => '<option value="' + esc(v) + '">' + esc(v) + "</option>").join("");
    if ([...sel.options].some(o => o.value === atual)) sel.value = atual;
  };
  preencher("hgQuem", histDados.map(a => a.quem), "Todas as pessoas");
  preencher("hgArea", histDados.map(a => a.area), "Todas as áreas");
  desenharHistoricoGeral();
}
const ICONE_AREA = { Ponto: "⏱️", Caixa: "💰", Estoque: "📦", "Lista de Compras": "🛒", Tarefas: "✅", Manutenção: "🔧", Escala: "📅", Funcionários: "👥", Configurações: "⚙️", Acesso: "🔑" };
function desenharHistoricoGeral() {
  const quem = $("hgQuem").value, area = $("hgArea").value, txt = $("hgBusca").value.trim().toLowerCase();
  const lista = histDados.filter(a => (!quem || a.quem === quem) && (!area || a.area === area) &&
    (!txt || (a.quem + " " + a.acao + " " + a.detalhes).toLowerCase().includes(txt)));
  $("hgTotal").textContent = lista.length + " atividade(s)";
  const ul = $("hgLista");
  if (!lista.length) { ul.innerHTML = '<li class="vazio">Nada encontrado neste período.</li>'; return; }
  ul.innerHTML = lista.map(a =>
    '<li class="hist-item"><div class="hist-area">' + (ICONE_AREA[a.area] || "•") + " " + esc(a.area) + "</div>" +
    "<div><strong>Quem:</strong> " + esc(a.quem) + "</div>" +
    "<div><strong>Ação:</strong> " + esc(a.acao) + "</div>" +
    "<div><strong>Data:</strong> " + esc(a.data.replace(" ", " - ")) + "</div>" +
    (a.detalhes ? '<div class="t2 hist-det">' + esc(a.detalhes) + "</div>" : "") + "</li>").join("");
}
function textoHistoricoWhats() {
  const quem = $("hgQuem").value, area = $("hgArea").value, txt = $("hgBusca").value.trim().toLowerCase();
  const lista = histDados.filter(a => (!quem || a.quem === quem) && (!area || a.area === area) &&
    (!txt || (a.quem + " " + a.acao + " " + a.detalhes).toLowerCase().includes(txt))).slice(0, 80);
  return "*📜 HISTÓRICO — " + $("nomeEmpresa").textContent + "*\n" + diaExibir($("hgDe").value) + " a " + diaExibir($("hgAte").value) + "\n\n" +
    lista.map(a => "*Quem:* " + a.quem + "\n*Ação:* " + a.acao + "\n*Data:* " + a.data.replace(" ", " - ") + (a.detalhes ? "\n_" + a.detalhes + "_" : "")).join("\n\n");
}

(function () {
  ICONES.historico = "M13,3a9,9 0 0,0 -9,9H1l3.89,3.89 0.07,0.14L9,12H6c0,-3.87 3.13,-7 7,-7s7,3.13 7,7 -3.13,7 -7,7c-1.93,0 -3.68,-0.79 -4.94,-2.06l-1.42,1.42C8.27,19.99 10.51,21 13,21a9,9 0 0,0 0,-18zM12,8v5l4.28,2.54 0.72,-1.21 -3.5,-2.08V8H12z";
  const item = { tela: "historicogeral", titulo: "Histórico", cor: "#5D4037", icone: "historico", admin: true, abrir: abrirHistoricoGeral };
  TELAS.push(item); TELAS_ADMIN.push("historicogeral");
  document.querySelector("main").insertAdjacentHTML("beforeend", `
  <section id="tela-historicogeral" class="oculto">
    <div class="painel">
      <p class="dica" style="margin-top:0">Tudo o que é feito no app fica registrado aqui: quem fez, o que fez e quando.</p>
      <div class="linha"><div><label>De</label><input type="date" id="hgDe"></div><div><label>Até</label><input type="date" id="hgAte"></div></div>
      <div class="linha" style="margin-top:6px"><div><select id="hgQuem"></select></div><div><select id="hgArea"></select></div></div>
      <input id="hgBusca" placeholder="Buscar (ex.: caixa, Geneci, compras)" style="margin-top:6px">
      <div class="barra-acoes" style="margin-bottom:0"><button class="btn whats" id="hgWhats">📲 Enviar no WhatsApp</button></div>
    </div>
    <p class="dica" id="hgTotal"></p>
    <ul id="hgLista" class="lista"></ul>
  </section>`);
})();
document.addEventListener("change", e => {
  const id = e.target && e.target.id;
  if (id === "hgDe" || id === "hgAte") carregarHistoricoGeral();
  if (id === "hgQuem" || id === "hgArea") desenharHistoricoGeral();
});
document.addEventListener("input", e => { if (e.target && e.target.id === "hgBusca") desenharHistoricoGeral(); });
document.addEventListener("click", e => { if (e.target && e.target.id === "hgWhats") enviarWhatsApp(textoHistoricoWhats()); });
