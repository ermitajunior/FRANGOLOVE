"use strict";
// Lista de compras compartilhada (fica na planilha, aba Compras)

let comprasItens = [];

async function abrirCompras() { await carregarCompras(); }

async function carregarCompras() {
  const ul = $("cmpLista"), ulOk = $("cmpComprados");
  ul.innerHTML = '<li class="vazio">Carregando…</li>'; ulOk.innerHTML = "";
  try { comprasItens = (await api("compras")).itens; } catch (e) { ul.innerHTML = '<li class="vazio">' + esc(e.message) + "</li>"; return; }
  const pend = comprasItens.filter(i => !i.comprado), ok = comprasItens.filter(i => i.comprado);
  $("cmpTotal").textContent = pend.length + " item(ns) para comprar";
  ul.innerHTML = pend.length ? "" : '<li class="vazio">Nada para comprar. 🎉</li>';
  pend.forEach(i => ul.appendChild(linhaCompra(i)));
  $("cmpTituloOk").classList.toggle("oculto", !ok.length);
  ok.forEach(i => ulOk.appendChild(linhaCompra(i)));
}

function linhaCompra(i) {
  const li = document.createElement("li");
  li.className = "compra clicavel" + (i.comprado ? " comprado" : "");
  li.innerHTML = '<div class="esq" style="display:flex;gap:12px;align-items:center"><div class="marca" style="width:28px;height:28px;border-radius:8px;border:2px solid ' +
    (i.comprado ? "var(--verde);background:var(--verde);color:#fff" : "#B0B7B2") + ';display:grid;place-items:center">' + (i.comprado ? "✓" : "") + "</div>" +
    '<div><div class="t1">' + esc(i.item) + (i.quantidade ? " — " + esc(i.quantidade) : "") + '</div><div class="t2">' +
    esc([i.observacao, i.comprado ? "comprado " + i.compradoEm : (i.quem ? "por " + i.quem : "")].filter(Boolean).join(" • ")) + "</div></div></div>" +
    '<button class="btn-x" title="Excluir">✕</button>';
  li.onclick = async e => {
    if (e.target.closest(".btn-x")) {
      if (!(await confirmar("Excluir item?", '"' + i.item + '" será removido da lista.', "Excluir", true))) return;
      try { await api("excluirCompra", { id: i.id }); carregarCompras(); } catch (er) { aviso(er.message); }
      return;
    }
    try { await api("marcarCompra", { id: i.id, comprado: !i.comprado }); carregarCompras(); } catch (er) { aviso(er.message); }
  };
  return li;
}

async function adicionarCompra() {
  const item = $("cmpItem").value.trim();
  if (!item) { aviso("Digite o item"); $("cmpItem").focus(); return; }
  try {
    await api("salvarCompras", { itens: [{ item: item, quantidade: $("cmpQtd").value.trim(), observacao: $("cmpObs").value.trim() }] });
    $("cmpItem").value = ""; $("cmpQtd").value = ""; $("cmpObs").value = "";
    $("cmpItem").focus();
    carregarCompras();
  } catch (e) { aviso(e.message); }
}

/** Traz para a lista os itens que estavam em RISCO ou FALTA no último check list do estoque. */
async function comprasDoEstoque() {
  try {
    const r = await api("ultimoChecklist");
    if (!r.checklist) { aviso("Nenhum check list de estoque feito ainda"); return; }
    const itensEstoque = (await api("estoqueItens")).itens;
    const pendentes = new Set(comprasItens.filter(i => !i.comprado).map(i => semAcentoC(i.item)));
    const novos = r.checklist.itens.filter(x => (x.situacao === "Risco" || x.situacao === "Falta") && !pendentes.has(semAcentoC(x.item))).map(x => {
      const est = itensEstoque.find(e => e.id === x.itemId) || {};
      const atual = x.situacao === "Falta" ? 0 : (x.quantidade || 0);
      const falta = est.normal != null ? Math.max(0, est.normal - atual) : "";
      return { item: x.item, quantidade: falta !== "" ? numBR(falta) + " " + (est.unidade || "") : "", observacao: (x.situacao === "Falta" ? "FALTA" : "Risco") + " no check list de " + r.checklist.quando };
    });
    if (!novos.length) { aviso("Nenhum item novo em risco/falta (ou já estão na lista)"); return; }
    await api("salvarCompras", { itens: novos, quem: "Check list" });
    aviso(novos.length + " item(ns) adicionados do estoque");
    carregarCompras();
  } catch (e) { aviso(e.message); }
}
const semAcentoC = t => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function textoCompras() {
  const pend = comprasItens.filter(i => !i.comprado);
  return "*🛒 LISTA DE COMPRAS — " + $("nomeEmpresa").textContent + "*\n" + fmtData(Date.now()) + "\n\n" +
    pend.map(i => "☐ " + i.item + (i.quantidade ? " — " + i.quantidade : "") + (i.observacao ? " (" + i.observacao + ")" : "")).join("\n") +
    "\n\nTotal: " + pend.length + " item(ns)";
}

registrarModulo({
  icones: {
    compras: "M7,18c-1.1,0 -1.99,0.9 -1.99,2S5.9,22 7,22s2,-0.9 2,-2 -0.9,-2 -2,-2zM1,2v2h2l3.6,7.59 -1.35,2.45c-0.16,0.28 -0.25,0.61 -0.25,0.96 0,1.1 0.9,2 2,2h12v-2H7.42c-0.14,0 -0.25,-0.11 -0.25,-0.25l0.03,-0.12 0.9,-1.63h7.45c0.75,0 1.41,-0.41 1.75,-1.03l3.58,-6.49C21.25,4.78 20.96,4 20.25,4H5.21l-0.94,-2H1zM17,18c-1.1,0 -1.99,0.9 -1.99,2s0.89,2 1.99,2 2,-0.9 2,-2 -0.9,-2 -2,-2z",
  },
  inicio: { tela: "compras", titulo: "Lista de Compras", curto: "Compras", cor: "#00897B", icone: "compras", admin: false, abrir: abrirCompras },
  html: `
  <section id="tela-compras" class="oculto">
    <div class="painel">
      <div class="linha">
        <div style="flex:2 1 200px"><label>Item</label><input id="cmpItem" maxlength="120" placeholder="Ex.: Óleo de soja"></div>
        <div><label>Quantidade</label><input id="cmpQtd" maxlength="40" placeholder="Ex.: 2 caixas"></div>
      </div>
      <div class="campo" style="margin-top:8px"><label>Observação (opcional)</label><input id="cmpObs" maxlength="200" placeholder="Ex.: marca Soya"></div>
      <button class="btn principal largo" id="cmpAdd" style="margin-top:10px">+ Adicionar à lista</button>
    </div>
    <p class="dica" id="cmpTotal"></p>
    <ul id="cmpLista" class="lista"></ul>
    <h3 class="secao-titulo oculto" id="cmpTituloOk">Comprados (últimos 7 dias)</h3>
    <ul id="cmpComprados" class="lista"></ul>
    <div class="barra-acoes">
      <button class="btn whats" id="cmpWhats">Enviar lista no WhatsApp</button>
      <button class="btn" id="cmpEstoque">⬇ Trazer itens em risco/falta do estoque</button>
      <button class="btn perigo" id="cmpLimpar">Limpar comprados</button>
    </div>
  </section>`,
});
document.addEventListener("click", async e => {
  const id = e.target && e.target.id;
  if (id === "cmpAdd") adicionarCompra();
  if (id === "cmpWhats") { if (comprasItens.some(i => !i.comprado)) enviarWhatsApp(textoCompras()); else aviso("A lista está vazia"); }
  if (id === "cmpEstoque") comprasDoEstoque();
  if (id === "cmpLimpar") {
    if (!(await confirmar("Limpar comprados?", "Os itens marcados como comprados serão removidos da lista.", "Limpar", true))) return;
    try { const r = await api("limparComprados"); aviso(r.removidos + " item(ns) removido(s)"); carregarCompras(); } catch (er) { aviso(er.message); }
  }
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target && ["cmpItem", "cmpQtd", "cmpObs"].includes(e.target.id)) adicionarCompra(); });
