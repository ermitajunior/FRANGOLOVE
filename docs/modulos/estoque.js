"use strict";
// Estoque: itens com política (máximo = verde, normal = branco, risco = vermelho forte) e Check List com envio pelo WhatsApp.

const SITUACOES = {
  "Máximo":         { classe: "sit-maximo", emoji: "🟢", rotulo: "Máximo" },
  "Normal":         { classe: "sit-normal", emoji: "⚪", rotulo: "Normal" },
  "Risco":          { classe: "sit-risco",  emoji: "🔴", rotulo: "Risco" },
  "Falta":          { classe: "sit-falta",  emoji: "⛔", rotulo: "Falta" },
  "Não verificado": { classe: "sit-nao",    emoji: "❓", rotulo: "Não verificado" },
};
const ORDEM_SIT = ["Falta", "Risco", "Normal", "Máximo", "Não verificado"];
const UNIDADES = ["un", "kg", "g", "L", "ml", "cx", "pct", "fardo", "dz", "saco", "lata", "galão", "bandeja"];

/** Mesma regra da planilha: >= máximo verde; <= risco vermelho; entre os dois branco. */
function situacaoItem(item, qtd, falta) {
  if (falta) return "Falta";
  if (qtd === null || qtd === undefined || isNaN(qtd)) return "Não verificado";
  if (item.maximo !== null && qtd >= item.maximo) return "Máximo";
  if (item.risco !== null && qtd <= item.risco) return "Risco";
  return "Normal";
}
const textoPolitica = i => "Máx " + numBR(i.maximo) + " • Normal " + numBR(i.normal) + " • Risco " + numBR(i.risco) + " " + i.unidade;
const LEGENDA_HTML = '<div class="legenda"><span class="sit-maximo">🟢 Máximo</span><span class="sit-normal">⚪ Normal</span><span class="sit-risco">🔴 Risco</span><span class="sit-falta">⛔ Falta</span><span class="sit-nao">❓ Não verificado</span></div>';

// ---------------------------------------------------------------- Check List
let ckItens = [], ckRespostas = {}, ckResultado = null;
const CHAVE_RASCUNHO = "ponto_checklist_rascunho";
function salvarRascunho() { try { localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(ckRespostas)); } catch (e) {} }
function lerRascunho() { try { return JSON.parse(localStorage.getItem(CHAVE_RASCUNHO) || "{}"); } catch (e) { return {}; } }

async function abrirChecklist() {
  ckResultado = null;
  $("ckFinal").classList.add("oculto"); $("ckForm").classList.remove("oculto");
  const caixa = $("ckLista"); caixa.innerHTML = '<p class="vazio">Carregando itens…</p>';
  try { ckItens = (await api("estoqueItens")).itens; } catch (e) { caixa.innerHTML = '<p class="vazio">' + esc(e.message) + "</p>"; return; }
  if (!ckItens.length) { caixa.innerHTML = '<p class="vazio">Nenhum item cadastrado. O administrador cadastra em Estoque → Itens do Estoque.</p>'; return; }
  ckRespostas = lerRascunho();
  caixa.innerHTML = "";
  let categoria = null;
  ckItens.forEach(item => {
    if (item.categoria !== categoria) {
      categoria = item.categoria;
      const h = document.createElement("h3"); h.className = "secao-titulo"; h.textContent = categoria || "Sem categoria"; caixa.appendChild(h);
    }
    const r = ckRespostas[item.id] || {};
    const div = document.createElement("div");
    div.className = "item-check"; div.dataset.id = item.id;
    div.innerHTML = '<div><div class="nome">' + esc(item.item) + '</div><div class="pol">' + esc(textoPolitica(item)) + "</div></div>" +
      '<input inputmode="decimal" placeholder="Qtd." value="' + esc(r.falta ? "" : (r.q || "")) + '"' + (r.falta ? " disabled" : "") + ">" +
      '<button class="btn-falta">' + (r.falta ? "Desfazer" : "Falta") + "</button>";
    const input = div.querySelector("input"), botao = div.querySelector("button");
    input.addEventListener("input", () => { ckRespostas[item.id] = { q: input.value.trim(), falta: false }; salvarRascunho(); pintarItem(div, item); });
    botao.addEventListener("click", () => {
      const ehFalta = !(ckRespostas[item.id] && ckRespostas[item.id].falta);
      ckRespostas[item.id] = { q: "", falta: ehFalta };
      input.value = ""; input.disabled = ehFalta; botao.textContent = ehFalta ? "Desfazer" : "Falta";
      salvarRascunho(); pintarItem(div, item);
    });
    caixa.appendChild(div);
    pintarItem(div, item);
  });
}
function pintarItem(div, item) {
  const r = ckRespostas[item.id] || {};
  const sit = situacaoItem(item, lerNumero(r.q), r.falta);
  div.className = "item-check " + SITUACOES[sit].classe;
  atualizarContagemCk();
}
function atualizarContagemCk() {
  const feitos = ckItens.filter(i => { const r = ckRespostas[i.id] || {}; return r.falta || (lerNumero(r.q) !== null && !isNaN(lerNumero(r.q))); }).length;
  $("ckContagem").textContent = feitos + " de " + ckItens.length + " item(ns) verificado(s)";
  $("ckBarra").style.width = ckItens.length ? Math.round(feitos / ckItens.length * 100) + "%" : "0";
}

async function finalizarChecklist() {
  const invalidos = ckItens.filter(i => { const r = ckRespostas[i.id] || {}; return !r.falta && r.q && isNaN(lerNumero(r.q)); });
  if (invalidos.length) { aviso("Quantidade inválida em: " + invalidos.map(i => i.item).join(", ")); return; }
  const faltando = ckItens.filter(i => { const r = ckRespostas[i.id] || {}; return !r.falta && lerNumero(r.q) === null; }).length;
  if (faltando && !(await confirmar("Finalizar check list?", faltando + " item(ns) sem quantidade ficarão como NÃO VERIFICADO.", "Finalizar"))) return;
  const quem = await identificarPorPin("Quem fez o check list?", "Digite o seu código de entrada para registrar o check list.");
  if (!quem) return;
  const botao = $("ckFinalizar"); botao.disabled = true; botao.textContent = "Salvando…";
  try {
    const itens = ckItens.map(i => { const r = ckRespostas[i.id] || {}; return { id: i.id, quantidade: r.falta ? null : lerNumero(r.q), falta: !!r.falta }; });
    ckResultado = await api("salvarChecklist", { pin: quem.pin, itens: itens });
    try { localStorage.removeItem(CHAVE_RASCUNHO); } catch (e) {}
    ckRespostas = {};
    mostrarResultadoChecklist(ckResultado);
  } catch (e) { aviso(e.message); } finally { botao.disabled = false; botao.textContent = "✔ Finalizar check list"; }
}

function contagemSituacoes(lista) {
  const c = {}; lista.forEach(x => { c[x.situacao] = (c[x.situacao] || 0) + 1; }); return c;
}
function mostrarResultadoChecklist(r) {
  $("ckForm").classList.add("oculto"); $("ckFinal").classList.remove("oculto");
  const c = contagemSituacoes(r.resultado);
  $("ckFinalInfo").textContent = "Check list nº " + r.checklistId + " • " + fmtData(r.momento) + " " + fmtHoraCurta(r.momento) + " • " + r.funcionario;
  $("ckFinalResumo").innerHTML = ORDEM_SIT.filter(s => c[s]).map(s => '<span class="' + SITUACOES[s].classe + '">' + SITUACOES[s].emoji + " " + c[s] + " " + SITUACOES[s].rotulo + "</span>").join("");
  const ul = $("ckFinalLista"); ul.innerHTML = "";
  r.resultado.slice().sort((a, b) => ORDEM_SIT.indexOf(a.situacao) - ORDEM_SIT.indexOf(b.situacao)).forEach(x => {
    const li = document.createElement("li"); li.className = SITUACOES[x.situacao].classe;
    li.innerHTML = '<div><div class="t1">' + SITUACOES[x.situacao].emoji + " " + esc(x.item) + '</div><div class="t2">' + esc(x.categoria || "") + "</div></div>" +
      '<div class="t1">' + (x.situacao === "Falta" ? "FALTA" : x.situacao === "Não verificado" ? "—" : numBR(x.quantidade) + " " + esc(x.unidade)) + "</div>";
    ul.appendChild(li);
  });
  const cp = r.compras || [];
  let caixa = $("ckFinalCompras");
  if (!caixa) { $("ckFinalLista").insertAdjacentHTML("beforebegin", '<div id="ckFinalCompras" class="alerta-caixa" style="background:#FFF3E0;border-color:#FB8C00;color:#5D4037;margin:10px 0"></div>'); caixa = $("ckFinalCompras"); }
  caixa.classList.toggle("oculto", !cp.length);
  caixa.innerHTML = cp.length ? "<strong>🛒 " + cp.length + " item(ns) enviado(s) para a Lista de Compras</strong> (quantidade para voltar ao estoque normal):<br>" +
    cp.map(x => (x.situacao === "Falta" ? "⛔ " : "🔴 ") + esc(x.item) + " — <strong>" + esc(x.quantidade) + "</strong>" + (x.atualizado ? " <small>(já estava na lista: quantidade atualizada)</small>" : "")).join("<br>") : "";
}

/** Texto do WhatsApp: o WhatsApp não aceita cores, então cada situação vai com o emoji correspondente. */
function textoChecklist(r, quem, quando) {
  const lista = r.resultado || r.itens;
  const valor = x => x.situacao === "Falta" ? "FALTA" : x.situacao === "Não verificado" ? "NÃO VERIFICADO" : numBR(x.quantidade) + (x.unidade ? " " + x.unidade : "");
  let t = "*📦 CHECK LIST DE ESTOQUE — " + $("nomeEmpresa").textContent + "*\n" + quando + " • Responsável: " + quem + "\n\n" +
    "Legenda: 🟢 Máximo | ⚪ Normal | 🔴 Risco | ⛔ Falta | ❓ Não verificado\n";
  const atencao = lista.filter(x => x.situacao === "Falta" || x.situacao === "Risco");
  if (atencao.length) {
    t += "\n*⚠ ATENÇÃO (" + atencao.length + ")*\n" + atencao.map(x => SITUACOES[x.situacao].emoji + " " + x.item + " — " + valor(x)).join("\n") + "\n";
  }
  let categoria = null;
  t += "\n*TODOS OS ITENS*";
  lista.forEach(x => {
    if ((x.categoria || "") !== categoria) { categoria = x.categoria || ""; t += "\n" + (categoria ? "_" + categoria + "_\n" : ""); }
    t += (SITUACOES[x.situacao] || SITUACOES["Não verificado"]).emoji + " " + x.item + " — " + valor(x) + "\n";
  });
  if (r.compras && r.compras.length) t += "\n*🛒 ENVIADO PARA A LISTA DE COMPRAS*\n" + r.compras.map(x => "• " + x.item + " — " + x.quantidade).join("\n") + "\n";
  const c = contagemSituacoes(lista);
  t += "\n*Resumo:* " + ORDEM_SIT.map(s => SITUACOES[s].emoji + " " + (c[s] || 0)).join(" | ");
  return t;
}

// ---------------------------------------------------------------- Itens do estoque (administrador)
let estItens = [];
async function abrirEstoqueItens() {
  const ul = $("estLista"); ul.innerHTML = '<li class="vazio">Carregando…</li>';
  try { estItens = (await api("estoqueItensTodos")).itens; } catch (e) { ul.innerHTML = '<li class="vazio">' + esc(e.message) + "</li>"; return; }
  if (!estItens.length) { ul.innerHTML = '<li class="vazio">Nenhum item cadastrado ainda.</li>'; return; }
  ul.innerHTML = "";
  estItens.forEach(i => {
    const li = document.createElement("li"); li.className = "clicavel" + (i.ativo ? "" : " inativo");
    li.innerHTML = '<div><div class="t1">' + esc(i.item) + '</div><div class="t2">' + esc([i.categoria, textoPolitica(i), i.ativo ? "" : "INATIVO"].filter(Boolean).join(" • ")) + "</div></div>";
    li.onclick = () => editarItemEstoque(i);
    ul.appendChild(li);
  });
}
function editarItemEstoque(i) {
  const v = i || { item: "", unidade: "un", categoria: "", maximo: "", normal: "", risco: "", ativo: true };
  const categorias = [...new Set(estItens.map(x => x.categoria).filter(Boolean))];
  modal(i ? "Editar item" : "Novo item do estoque",
    '<div class="campo"><label>Item</label><input id="mEstItem" maxlength="120" value="' + esc(v.item) + '" placeholder="Ex.: Óleo de soja"></div>' +
    '<div class="linha"><div><label>Unidade</label><select id="mEstUn">' + UNIDADES.map(u => "<option" + (u === v.unidade ? " selected" : "") + ">" + u + "</option>").join("") + "</select></div>" +
    '<div><label>Categoria (opcional)</label><input id="mEstCat" list="mEstCats" maxlength="60" value="' + esc(v.categoria) + '" placeholder="Ex.: Insumos"><datalist id="mEstCats">' +
      categorias.map(c => '<option value="' + esc(c) + '">').join("") + "</datalist></div></div>" +
    '<p class="dica" style="margin:12px 0 6px"><strong>Política</strong> (risco ≤ normal ≤ máximo)</p>' + LEGENDA_HTML.replace(/<span class="sit-falta">.*?<\/span><span class="sit-nao">.*?<\/span>/, "") +
    '<div class="linha"><div><label>🟢 Máximo</label><input id="mEstMax" inputmode="decimal" value="' + esc(numBR(v.maximo)) + '"></div>' +
    '<div><label>⚪ Normal</label><input id="mEstNor" inputmode="decimal" value="' + esc(numBR(v.normal)) + '"></div>' +
    '<div><label>🔴 Risco</label><input id="mEstRis" inputmode="decimal" value="' + esc(numBR(v.risco)) + '"></div></div>' +
    '<label class="check" style="margin-top:12px"><input type="checkbox" id="mEstAtivo"' + (v.ativo ? " checked" : "") + "> Ativo (aparece no check list)</label>",
    [{ texto: "Cancelar" },
     { texto: "Salvar", classe: "principal", acao: async () => {
        const maximo = lerNumero($("mEstMax").value), normal = lerNumero($("mEstNor").value), risco = lerNumero($("mEstRis").value);
        if ([maximo, normal, risco].some(n => n === null || isNaN(n))) throw new Error("Preencha máximo, normal e risco com números");
        if (!(risco <= normal && normal <= maximo)) throw new Error("A política deve seguir: risco ≤ normal ≤ máximo");
        await api("salvarEstoqueItem", { item: { id: i ? i.id : 0, item: $("mEstItem").value, unidade: $("mEstUn").value, categoria: $("mEstCat").value,
          maximo: maximo, normal: normal, risco: risco, ativo: $("mEstAtivo").checked } });
        aviso("Item salvo"); abrirEstoqueItens();
     } }]);
}

// ---------------------------------------------------------------- Histórico de check lists (administrador)
async function abrirChecklistHist() {
  iniciarPeriodoModulo("ckhDe", "ckhAte", 30);
  carregarChecklistHist();
}
async function carregarChecklistHist() {
  const ul = $("ckhLista"); ul.innerHTML = '<li class="vazio">Carregando…</li>';
  const a = inputParaData($("ckhDe").value), b = inputParaData($("ckhAte").value);
  let lista;
  try { lista = (await api("checklists", { inicio: a.getTime(), fim: new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1).getTime() - 1 })).checklists; }
  catch (e) { ul.innerHTML = '<li class="vazio">' + esc(e.message) + "</li>"; return; }
  if (!lista.length) { ul.innerHTML = '<li class="vazio">Nenhum check list no período.</li>'; return; }
  ul.innerHTML = "";
  lista.forEach(c => {
    const li = document.createElement("li"); li.className = "clicavel";
    li.innerHTML = '<div><div class="t1">Check list nº ' + c.id + " — " + esc(c.quando) + '</div><div class="t2">' + esc(c.funcionario) + " • " +
      ORDEM_SIT.filter(s => c.contagem[s]).map(s => SITUACOES[s].emoji + " " + c.contagem[s]).join("  ") + "</div></div>";
    li.onclick = () => detalheChecklist(c.id);
    ul.appendChild(li);
  });
}
async function detalheChecklist(id) {
  try {
    const c = (await api("checklistDetalhe", { id: id })).checklist;
    const itensEst = (await api("estoqueItensTodos")).itens;
    c.itens.forEach(x => { const e = itensEst.find(i => i.id === x.itemId); x.unidade = e ? e.unidade : ""; x.categoria = e ? e.categoria : ""; });
    const html = c.itens.slice().sort((a, b) => ORDEM_SIT.indexOf(a.situacao) - ORDEM_SIT.indexOf(b.situacao)).map(x =>
      '<li class="' + (SITUACOES[x.situacao] || SITUACOES["Não verificado"]).classe + '"><div class="t1">' + (SITUACOES[x.situacao] || {}).emoji + " " + esc(x.item) + "</div><div>" +
      (x.situacao === "Falta" ? "FALTA" : x.situacao === "Não verificado" ? "—" : numBR(x.quantidade) + " " + esc(x.unidade)) + "</div></li>").join("");
    modal("Check list nº " + c.id, '<p class="dica">' + esc(c.quando + " • " + c.funcionario) + '</p><ul class="lista">' + html + "</ul>",
      [{ texto: "Fechar" }, { texto: "Enviar no WhatsApp", classe: "principal whats", acao: () => { enviarWhatsApp(textoChecklist(c, c.funcionario, c.quando)); return false; } }]);
  } catch (e) { aviso(e.message); }
}

registrarModulo({
  icones: {
    estoque: "M20,2H4C3,2 2,2.9 2,4v3.01c0,0.72 0.43,1.34 1,1.69V20c0,1.1 1.1,2 2,2h14c0.9,0 2,-0.9 2,-2V8.7c0.57,-0.35 1,-0.97 1,-1.69V4C22,2.9 21,2 20,2zM19,20H5V9h14V20zM20,7H4V4h16V7zM9,12h6v2H9V12z",
    checklist: "M14,10H2v2h12V10zM14,6H2v2h12V6zM2,16h8v-2H2V16zM21.5,11.5L23,13l-6.99,7l-4.51,-4.5L13,14l3.01,3L21.5,11.5z",
    historico: "M13,3c-4.97,0 -9,4.03 -9,9H1l3.89,3.89 0.07,0.14L9,12H6c0,-3.87 3.13,-7 7,-7s7,3.13 7,7 -3.13,7 -7,7c-1.93,0 -3.68,-0.79 -4.94,-2.06l-1.42,1.42C8.27,19.99 10.51,21 13,21c4.97,0 9,-4.03 9,-9s-4.03,-9 -9,-9zM12,8v5l4.28,2.54 0.72,-1.21 -3.5,-2.08V8H12z",
  },
  inicio: { tela: "estoque", titulo: "Estoque", cor: "#5D4037", icone: "estoque", admin: false, abrir: () => {} },
  telas: [
    { tela: "checklist", titulo: "Check List", cor: "#2E7D32", icone: "checklist", admin: false, abrir: abrirChecklist, pai: "estoque" },
    { tela: "estoqueitens", titulo: "Itens do Estoque", cor: "#5D4037", icone: "estoque", admin: true, abrir: abrirEstoqueItens, pai: "estoque" },
    { tela: "checklisthist", titulo: "Histórico de Check Lists", cor: "#546E7A", icone: "historico", admin: true, abrir: abrirChecklistHist, pai: "estoque" },
  ],
  telasAdmin: ["estoqueitens", "checklisthist"],
  grades: [["gradeEstoque", null]],
  html: `
  <section id="tela-estoque" class="oculto">
    <div id="gradeEstoque" class="grade"></div>
    <p class="dica" style="margin-top:14px;text-align:center">Itens do Estoque e Histórico pedem a senha do administrador.</p>
    ${LEGENDA_HTML}
  </section>
  <section id="tela-checklist" class="oculto">
    <div id="ckForm">
      <p class="dica">Digite a quantidade de cada item ou toque em <strong>Falta</strong>. A cor muda conforme a política. O que ficar em branco será enviado como <strong>não verificado</strong>.</p>
      ${LEGENDA_HTML}
      <p class="dica" id="ckContagem" style="margin-bottom:0"></p>
      <div class="progresso"><div id="ckBarra" style="width:0"></div></div>
      <div id="ckLista"></div>
      <button class="btn principal largo" id="ckFinalizar" style="margin-top:10px">✔ Finalizar check list</button>
    </div>
    <div id="ckFinal" class="oculto">
      <div class="painel"><strong>Check list salvo!</strong><p class="dica" id="ckFinalInfo" style="margin:4px 0 10px"></p><div id="ckFinalResumo" class="resumo-sit"></div></div>
      <button class="btn whats largo" id="ckWhats" style="font-size:17px;padding:16px">📲 Enviar check list no WhatsApp</button>
      <ul id="ckFinalLista" class="lista" style="margin-top:12px"></ul>
      <button class="btn largo" id="ckNovo">Fazer novo check list</button>
    </div>
  </section>
  <section id="tela-estoqueitens" class="oculto">
    <button class="btn principal largo" id="estNovo">+ Novo item</button>
    <p class="dica">Toque num item para editar a política ou desativar.</p>
    <ul id="estLista" class="lista"></ul>
  </section>
  <section id="tela-checklisthist" class="oculto">
    <div class="painel"><div class="linha"><div><label>De</label><input type="date" id="ckhDe"></div><div><label>Até</label><input type="date" id="ckhAte"></div></div></div>
    <ul id="ckhLista" class="lista"></ul>
  </section>`,
});
// A grade do Estoque usa as telas registradas acima
GRADES_EXTRAS[GRADES_EXTRAS.length - 1][1] = TELAS.filter(t => t.pai === "estoque");

document.addEventListener("click", e => {
  const id = e.target && e.target.id;
  if (id === "ckFinalizar") finalizarChecklist();
  if (id === "ckWhats" && ckResultado) enviarWhatsApp(textoChecklist(ckResultado, ckResultado.funcionario, fmtData(ckResultado.momento) + " " + fmtHoraCurta(ckResultado.momento)));
  if (id === "ckNovo") abrirChecklist();
  if (id === "estNovo") editarItemEstoque(null);
});
document.addEventListener("change", e => { if (e.target && (e.target.id === "ckhDe" || e.target.id === "ckhAte")) carregarChecklistHist(); });
