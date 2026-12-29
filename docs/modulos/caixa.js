"use strict";
// Caixa: abertura e fechamento por funcionário (funcionário + senha do Ponto) e administração com histórico.

// ---------------------------------------------------------------- Abertura
async function abrirCaixaAbertura() {
  $("cxaValor").value = ""; $("cxaObs").value = ""; $("cxaPin").value = "";
  try { await preencherSelectFuncionarios("cxaFunc"); } catch (e) { aviso(e.message); }
  preencherComLogin("cxaFunc", "cxaPin");
}
async function confirmarAbertura() {
  const fid = Number($("cxaFunc").value), pin = $("cxaPin").value.trim(), valor = lerMoeda($("cxaValor").value);
  if (!fid) { aviso("Escolha o funcionário"); return; }
  if (!pinValido(pin)) { aviso("Digite a senha (código de entrada do Ponto)"); return; }
  if (isNaN(valor) || valor < 0) { aviso("Digite o valor de abertura"); return; }
  const b = $("cxaConfirmar"); b.disabled = true;
  try {
    const r = await api("caixaAbrir", { funcionarioId: fid, pin: pin, valor: valor, obs: $("cxaObs").value.trim() });
    if (typeof caixaPdvMudou === "function") caixaPdvMudou();
    $("cxaPin").value = "";
    modal("Caixa aberto ✔", '<p class="valor-grande">' + moeda(r.valor) + "</p><p>" + esc(r.funcionario) + "<br>" + fmtData(r.momento) + " às " + fmtHoraCurta(r.momento) + "</p>",
      [{ texto: "OK", classe: "principal" }]);
    $("cxaValor").value = ""; $("cxaObs").value = ""; $("cxaFunc").value = "";
    preencherComLogin("cxaFunc", "cxaPin");
  } catch (e) { aviso(e.message); } finally { b.disabled = false; }
}

// ---------------------------------------------------------------- Lançar gasto (usado no PDV e no fechamento)
// Painel próprio (não é modal) para a câmera poder abrir por cima.
const MAX_FOTOS_GASTO = 5;
const CATEGORIAS_GASTO = ["Compras mercado", "Compras polpas", "Compras limpeza", "Compras descartáveis", "Compras refrigerantes", "Taxa de motoboy"];
const NOME_CAT_GASTO = { "Compras mercado": "Mercado", "Compras polpas": "Polpas", "Compras limpeza": "Limpeza", "Compras descartáveis": "Descartáveis",
  "Compras refrigerantes": "Refrigerantes", "Taxa de motoboy": "Motoboy", "Outro": "Outro" };
let lgEstado = null;
function abrirLancarGasto(opts) {
  lgEstado = { fid: opts.fid, pin: opts.pin, categoria: opts.categoria || "", forma: "", fotos: [], depois: opts.depois };
  let p = $("gastoPainel");
  if (!p) { p = document.createElement("div"); p.id = "gastoPainel"; p.className = "gasto-painel"; document.body.appendChild(p); }
  p.innerHTML = '<div class="gasto-folha"><div class="gasto-folha-topo"><strong>🧾 Lançar gasto</strong><button class="btn-x" id="lgFechar" aria-label="Fechar">✕</button></div>' +
    '<label>Categoria</label><div class="lg-cats" id="lgCats">' + CATEGORIAS_GASTO.concat(["Outro"]).map(c => '<button data-lg-cat="' + esc(c) + '">' + esc(NOME_CAT_GASTO[c]) + "</button>").join("") + "</div>" +
    '<div class="campo"><label id="lgDescRot">Descrição (opcional)</label><input id="lgDesc" maxlength="200" placeholder="Ex.: gelo, gás, conserto"></div>' +
    '<div class="campo"><label>Valor (R$)</label><input id="lgValor" inputmode="decimal" placeholder="0,00" style="font-size:22px;font-weight:700"></div>' +
    '<label>Pago com</label><div class="afz-botoes forma-pag" id="lgForma"><button class="forma-btn" data-forma="Dinheiro">💵 Dinheiro da gaveta</button><button class="forma-btn" data-forma="Cartão">💳 Cartão</button></div>' +
    '<label style="margin-top:10px;display:block">Comprovante (até ' + MAX_FOTOS_GASTO + ' fotos)</label>' +
    '<div class="botoes-foto"><button class="btn" id="lgFoto">📷 Tirar foto</button><button class="btn" id="lgAnexo">📎 Anexar</button><span class="t2" id="lgCont">0/' + MAX_FOTOS_GASTO + '</span></div>' +
    '<div class="fotos-gasto" id="lgFotos"></div>' +
    '<p class="erro" id="lgErro" style="color:var(--vermelho);min-height:1em"></p>' +
    '<button class="btn principal largo" id="lgSalvar">Salvar gasto</button>' +
    '<p class="dica" style="text-align:center">Já entra no fechamento do caixa' + (opts.categoria ? "" : " e, se for em dinheiro, desconta da gaveta") + ".</p></div>";
  p.classList.remove("oculto");
  lgMarcarCat(lgEstado.categoria);
  p.querySelectorAll("#lgForma .forma-btn").forEach(b => b.onclick = () => { lgEstado.forma = b.dataset.forma; marcarForma($("lgForma"), lgEstado.forma); });
  lgDesenharFotos();
}
function lgMarcarCat(cat) {
  lgEstado.categoria = cat;
  document.querySelectorAll("#lgCats button").forEach(b => b.classList.toggle("ativo", b.dataset.lgCat === cat));
  $("lgDescRot").textContent = cat === "Outro" ? "Descrição (obrigatória)" : "Descrição (opcional)";
}
function lgDesenharFotos() {
  $("lgFotos").innerHTML = lgEstado.fotos.map((f, i) => '<div class="foto-mini"><img src="' + f + '" alt=""><button class="btn-x" data-lg-rem="' + i + '" title="Remover">✕</button></div>').join("");
  $("lgCont").textContent = lgEstado.fotos.length + "/" + MAX_FOTOS_GASTO;
  $("lgFoto").disabled = $("lgAnexo").disabled = lgEstado.fotos.length >= MAX_FOTOS_GASTO;
}
function fecharLancarGasto() { const p = $("gastoPainel"); if (p) p.classList.add("oculto"); lgEstado = null; }
async function salvarLancarGasto() {
  const e = lgEstado; if (!e) return;
  const err = m => { $("lgErro").textContent = m; };
  const v = lerMoeda($("lgValor").value), desc = $("lgDesc").value.trim();
  if (!e.categoria) return err("Escolha a categoria");
  if (e.categoria === "Outro" && !desc) return err("Descreva o outro gasto");
  if (isNaN(v) || v <= 0) return err("Digite o valor do gasto");
  if (!e.forma) return err("Marque se foi pago em dinheiro ou cartão");
  if (!e.fotos.length && !(await confirmar("Salvar sem comprovante?", "Este gasto vai aparecer para o administrador como SEM COMPROVANTE.", "Salvar assim"))) return;
  const b = $("lgSalvar"); b.disabled = true; b.textContent = e.fotos.length ? "Enviando fotos…" : "Salvando…";
  try {
    const r = await api("caixaGastoLancar", { funcionarioId: e.fid, pin: e.pin, categoria: e.categoria, valor: v, forma: e.forma, descricao: desc, fotos: e.fotos });
    const depois = e.depois; fecharLancarGasto();
    aviso("Gasto lançado: " + NOME_CAT_GASTO[r.gasto.categoria] + " " + moeda(r.gasto.valor) + " ✔");
    if (depois) depois(r.gasto);
  } catch (x) { err(x.message); b.disabled = false; b.textContent = "Salvar gasto"; }
}
function comprimirImagem(arquivo) {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(arquivo), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error("Não consegui abrir a imagem " + arquivo.name)); };
    img.src = url;
  });
}
async function lgTirarFoto() {
  if (!lgEstado || lgEstado.fotos.length >= MAX_FOTOS_GASTO) return;
  const f = await tirarFotoTraseira();
  if (f && lgEstado) { lgEstado.fotos.push(f); lgDesenharFotos(); }
}
function lgAnexar() {
  if (!lgEstado) return;
  const cabem = MAX_FOTOS_GASTO - lgEstado.fotos.length; if (cabem <= 0) return;
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = "image/*"; inp.multiple = true; inp.style.display = "none";
  inp.onchange = async () => {
    const arquivos = [...(inp.files || [])].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name)); inp.remove();
    for (const a of arquivos.slice(0, cabem)) { try { if (lgEstado) lgEstado.fotos.push(await comprimirImagem(a)); } catch (x) { aviso(x.message); } }
    if (arquivos.length > cabem) aviso("Limite de " + MAX_FOTOS_GASTO + " fotos por gasto");
    if (lgEstado) lgDesenharFotos();
  };
  document.body.appendChild(inp); inp.click();
}
document.addEventListener("click", e => {
  const t = e.target; if (!t || !t.closest || !t.closest("#gastoPainel")) return;
  if (t.id === "lgFechar") fecharLancarGasto();
  else if (t.id === "lgSalvar") salvarLancarGasto();
  else if (t.id === "lgFoto") lgTirarFoto();
  else if (t.id === "lgAnexo") lgAnexar();
  else if (t.dataset.lgCat) lgMarcarCat(t.dataset.lgCat);
  else if (t.dataset.lgRem !== undefined) { lgEstado.fotos.splice(Number(t.dataset.lgRem), 1); lgDesenharFotos(); }
});
function marcarForma(bloco, forma) {
  bloco.querySelectorAll(".forma-btn").forEach(x => x.classList.toggle("ativo", !!forma && x.dataset.forma === forma));
}

// ---------------------------------------------------------------- Rascunho do fechamento
// Os gastos já ficam gravados na planilha ao serem lançados; aqui guardamos neste aparelho
// o resto (não gastei, valores, justificativas) até fechar o caixa ou tocar em "Limpar".
const RASCUNHO_DB = "frangolove_rascunhos", RASCUNHO_STORE = "caixa";
function cxBancoRascunho() {
  return new Promise((ok, falha) => {
    if (!window.indexedDB) { falha(new Error("sem indexedDB")); return; }
    const req = indexedDB.open(RASCUNHO_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(RASCUNHO_STORE);
    req.onsuccess = () => ok(req.result); req.onerror = () => falha(req.error);
  });
}
async function cxRascunhoOp(modo, fn) {
  try {
    const db = await cxBancoRascunho();
    return await new Promise((ok, falha) => {
      const tx = db.transaction(RASCUNHO_STORE, modo), st = tx.objectStore(RASCUNHO_STORE);
      const req = fn(st); let res;
      if (req) req.onsuccess = () => { res = req.result; };
      tx.oncomplete = () => { db.close(); ok(res); }; tx.onerror = () => { db.close(); falha(tx.error); };
    });
  } catch (e) {
    const k = "rascunho_caixa", todos = JSON.parse(localStorage.getItem(k) || "{}");
    const st = { get: id => ({ result: todos[id] }), put: (v, id) => { todos[id] = v; }, delete: id => { delete todos[id]; }, getAll: () => ({ result: Object.values(todos) }) };
    const r = fn(st); try { localStorage.setItem(k, JSON.stringify(todos)); } catch (x) { /* cheio */ }
    return r && r.result;
  }
}
const cxLerRascunho = id => cxRascunhoOp("readonly", st => st.get(String(id)));
const cxTodosRascunhos = () => cxRascunhoOp("readonly", st => st.getAll());
const cxApagarRascunho = id => cxRascunhoOp("readwrite", st => st.delete(String(id)));
let cxfRestaurando = false, cxfTimerRascunho = null, cxfRecuperado = false;
function cxDadosRascunho() {
  return {
    caixaId: cxfAberto.caixa.id, fid: cxfAberto.fid, funcionario: cxfAberto.funcionario, abertura: cxfAberto.caixa.abertura, salvoEm: Date.now(),
    naoGasto: Object.keys(cxfNao).filter(c => cxfNao[c]),
    pix: $("cxfPix").value, debito: $("cxfDebito").value, credito: $("cxfCredito").value, justRec: $("cxfJustRec").value, recEditado: cxfRecEditado, dinheiro: $("cxfDinheiro").value, valor: $("cxfValor").value, obs: $("cxfObs").value,
  };
}
function cxSalvarRascunhoJa() {
  clearTimeout(cxfTimerRascunho); cxfTimerRascunho = null;
  if (!cxfAberto || cxfRestaurando) return;
  const d = cxDadosRascunho();
  const vazio = !d.naoGasto.length && ![d.dinheiro, d.pix, d.debito, d.credito, d.valor, d.obs, d.justRec].some(x => String(x || "").trim());
  if (vazio) return cxApagarRascunho(d.caixaId).catch(() => {});
  return cxRascunhoOp("readwrite", st => st.put(d, String(d.caixaId))).then(() => {
    const el = $("cxfSalvo"); if (el) el.textContent = (cxfRecuperado ? "📝 Preenchimento recuperado • " : "") + "💾 Salvo neste aparelho às " + fmtHoraCurta(d.salvoEm);
  }).catch(() => {});
}
function cxSalvarRascunho() {
  if (!cxfAberto || cxfRestaurando) return;
  clearTimeout(cxfTimerRascunho); cxfTimerRascunho = setTimeout(cxSalvarRascunhoJa, 400);
}
function cxAplicarRascunho(r) {
  cxfRestaurando = true;
  try {
    cxfNao = {}; (r.naoGasto || []).forEach(c => { cxfNao[c] = true; });
    if (r.gastos) CATEGORIAS_GASTO.forEach(c => { if (r.gastos[c] && r.gastos[c].gasto === false) cxfNao[c] = true; });   // rascunho antigo
    $("cxfPix").value = r.pix || ""; $("cxfDebito").value = r.debito || ""; $("cxfCredito").value = r.credito || ""; $("cxfDinheiro").value = r.dinheiro || "";
    $("cxfJustRec").value = r.justRec || ""; cxfRecEditado = !!r.recEditado;
    $("cxfValor").value = r.valor || ""; $("cxfObs").value = r.obs || "";
  } finally { cxfRestaurando = false; }
  cxfRecuperado = true;
  $("cxfSalvo").textContent = "📝 Preenchimento recuperado (salvo às " + fmtHoraCurta(r.salvoEm) + " de " + fmtData(r.salvoEm) + ")";
}
async function limparFechamento() {
  if (!cxfAberto) return;
  if (!(await confirmar("Limpar o fechamento?", "Os valores e marcações preenchidos serão apagados deste aparelho. Os gastos já lançados continuam (para tirar um, use a lixeira ao lado dele).", "🧹 Limpar", true))) return;
  clearTimeout(cxfTimerRascunho); cxfTimerRascunho = null;
  cxfRestaurando = true;
  try {
    cxfNao = {}; cxfRecEditado = false;
    ["cxfPix", "cxfDebito", "cxfCredito", "cxfDinheiro", "cxfJustRec", "cxfValor", "cxfObs"].forEach(id => { $(id).value = ""; });
    desenharGastosFechamento(); mostrarPdvNoFechamento(); atualizarRecebimentos(); verificarDiferenca(); atualizarResumoCaixa();
  } finally { cxfRestaurando = false; }
  await cxApagarRascunho(cxfAberto.caixa.id).catch(() => {});
  cxfRecuperado = false; $("cxfSalvo").textContent = "Formulário limpo.";
  window.scrollTo({ top: 0, behavior: "smooth" });
}
async function avisoRascunhos() {
  const el = $("cxfPendente"); if (!el) return;
  let lista = [];
  try { lista = (await cxTodosRascunhos()) || []; } catch (e) { /* nada */ }
  el.classList.toggle("oculto", !lista.length);
  if (!lista.length) { el.innerHTML = ""; return; }
  el.innerHTML = "📝 <strong>Fechamento em andamento salvo neste aparelho:</strong><br>" +
    lista.map(r => esc(r.funcionario) + " — caixa aberto em " + esc(r.abertura || "") + " (salvo às " + fmtHoraCurta(r.salvoEm) + ")").join("<br>") +
    '<br><span class="t2">Escolha o funcionário e digite a senha para continuar de onde parou.</span>';
  if (lista.length === 1 && !$("cxfFunc").value) $("cxfFunc").value = String(lista[0].fid);
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && cxfTimerRascunho) cxSalvarRascunhoJa(); });
window.addEventListener("pagehide", () => { if (cxfTimerRascunho) cxSalvarRascunhoJa(); });

// ---------------------------------------------------------------- Fechamento (uma tela: gastos → recebimentos → gaveta)
let cxfAberto = null, cxfLancados = [], cxfNao = {};
const linksFotos = (txt, rot) => String(txt || "").split(/\s+/).filter(Boolean);
function desenharGastosFechamento() {
  const div = $("cxfGastos"); if (!div || !cxfAberto) return;
  const linhaLanc = g => '<div class="lanc-linha"><div class="lanc-info"><span><strong>' + moeda(g.valor) + "</strong> " +
      '<span class="chip-mini">' + (g.forma === "Cartão" ? "💳 Cartão" : "💵 Dinheiro") + "</span>" + (g.descricao ? " " + esc(g.descricao) : "") + "</span>" +
      '<span class="t2" style="font-size:12px">' + (linksFotos(g.comprovante).length ? linksFotos(g.comprovante).map((u, i) => '<a href="' + esc(u) + '" target="_blank" rel="noopener">📷 foto ' + (i + 1) + "</a>").join(" ")
        : /^Acerto /.test(g.descricao || "") ? '<span>🛵 acerto de entregas</span>' : '<span style="color:var(--vermelho)">sem comprovante</span>') + " • " + esc(String(g.data || "").slice(-5)) + "</span></div>" +
      '<button class="btn-x" data-lanc-excluir="' + g.id + '" title="Excluir este gasto" aria-label="Excluir gasto">🗑</button></div>';
  div.innerHTML = CATEGORIAS_GASTO.concat(["Outro"]).map(cat => {
    const lanc = cxfLancados.filter(g => g.categoria === cat), nao = !!cxfNao[cat], outro = cat === "Outro";
    const estado = lanc.length ? '<span class="ok-cat">✔ ' + moeda(lanc.reduce((s, g) => s + g.valor, 0)) + "</span>"
      : nao ? '<span class="t2">não gastei</span>' : outro ? '<span class="t2">opcional</span>' : '<span class="falta-cat">falta responder</span>';
    return '<div class="gasto-linha' + (!lanc.length && !nao && !outro ? " pendente" : "") + '" data-cat="' + esc(cat) + '">' +
      '<div class="gasto-topo"><strong>' + esc(outro ? "Outro gasto" : cat) + "</strong>" + estado + "</div>" +
      lanc.map(linhaLanc).join("") +
      '<div class="afz-botoes" style="margin-top:6px"><button class="btn" data-lanc-novo="' + esc(cat) + '">+ ' + (lanc.length ? "Outro em " + esc(NOME_CAT_GASTO[cat]) : "Lançar gasto") + "</button>" +
      (!lanc.length && !outro ? '<button class="afz-sim gasto-btn' + (nao ? " ativo" : "") + '" data-nao-gasto="' + esc(cat) + '">Não gastei</button>' : "") + "</div></div>";
  }).join("");
}
function totalLancados(forma) { return cxfLancados.filter(g => !forma || g.forma === forma).reduce((s, g) => s + g.valor, 0); }
function atualizarResumoCaixa() {
  if (!cxfAberto) return;
  const gastos = totalLancados(), gDin = totalLancados("Dinheiro"), gCar = totalLancados("Cartão");
  const maq = maquininhaDigitada(), din = lerMoeda($("cxfDinheiro").value);
  const vendas = (isNaN(maq) ? 0 : maq) + (isNaN(din) ? 0 : din);
  const dev = cxfAberto.devolucoes || 0;
  const esperado = cxfAberto.caixa.valorAbertura + (isNaN(din) ? 0 : din) - gDin - dev;
  cxfAberto.esperado = esperado;
  $("cxfResumo").innerHTML = '<div class="linha-cx"><span>Troco inicial</span><strong>' + moeda(cxfAberto.caixa.valorAbertura) + "</strong></div>" +
    '<div class="linha-cx"><span>+ Vendas em dinheiro</span><strong class="dif-pos">' + moeda(isNaN(din) ? 0 : din) + "</strong></div>" +
    '<div class="linha-cx"><span>− Gastos pagos em dinheiro</span><strong class="dif-neg">' + moeda(gDin) + "</strong></div>" +
    (dev ? '<div class="linha-cx"><span>− Devoluções em dinheiro (pedidos cancelados)</span><strong class="dif-neg">' + moeda(dev) + "</strong></div>" : "") +
    '<div class="linha-cx" style="border-top:1px dashed var(--borda);padding-top:4px"><span><strong>Dinheiro esperado na gaveta</strong></span><strong>' + moeda(esperado) + "</strong></div>" +
    '<div class="linha-cx t2" style="font-size:13px"><span>Total de vendas ' + moeda(vendas) + " • gastos " + moeda(gastos) + " (cartão " + moeda(gCar) + ")</span></div>";
  if ($("cxfRodapeValor")) $("cxfRodapeValor").textContent = moeda(esperado);
  verificarDiferenca();
  cxSalvarRascunho();
}
async function abrirCaixaFechamento() {
  $("cxfPasso2").classList.add("oculto"); $("cxfPasso1").classList.remove("oculto");
  if (cxfTimerRascunho) await cxSalvarRascunhoJa();
  cxfAberto = null;
  $("cxfPin").value = ""; $("cxfValor").value = ""; $("cxfObs").value = "";
  try { await preencherSelectFuncionarios("cxfFunc"); } catch (e) { aviso(e.message); }
  if (preencherComLogin("cxfFunc", "cxfPin")) { buscarCaixaAberto(true); return; }
  avisoRascunhos();
}
async function buscarCaixaAberto(automatico) {
  const fid = Number($("cxfFunc").value), pin = $("cxfPin").value.trim();
  if (!fid) { aviso("Escolha o funcionário"); return; }
  if (!pinValido(pin)) { aviso("Digite a senha (código de entrada do Ponto)"); return; }
  try {
    const r = await api("caixaAberto", { funcionarioId: fid, pin: pin });
    if (!r.caixa && automatico === true) {
      const el = $("cxfPendente"); el.classList.remove("oculto");
      el.innerHTML = "Você não tem caixa aberto agora. Para abrir, toque em <strong>Vender</strong> e depois em <strong>Abrir caixa</strong>.";
      return;
    }
    if (!r.caixa) { aviso("Não há caixa aberto para " + r.funcionario); return; }
    cxfAberto = { fid: fid, pin: pin, caixa: r.caixa, funcionario: r.funcionario, pdv: r.pdv || null, operacao: !!r.pdvOperacao };
    cxfLancados = r.gastosLancados || []; cxfNao = {}; cxfRecEditado = false; cxfAberto.entregas = r.entregas || null; cxfAberto.devolucoes = Number(r.devolucoesDinheiro) || 0;
    $("cxfInfo").innerHTML = "<strong>" + esc(r.funcionario) + "</strong> • aberto em " + esc(r.caixa.abertura) +
      '<br>Troco inicial: <strong>' + moeda(r.caixa.valorAbertura) + "</strong>" +
      (r.caixa.obsAbertura ? '<br><span class="t2">Obs.: ' + esc(r.caixa.obsAbertura) + "</span>" : "");
    $("cxfPasso1").classList.add("oculto"); $("cxfPasso2").classList.remove("oculto");
    ["cxfPix", "cxfDebito", "cxfCredito", "cxfDinheiro", "cxfJustRec", "cxfValor", "cxfObs"].forEach(id => { $(id).value = ""; });
    $("cxfSalvo").textContent = ""; cxfRecuperado = false;
    let rasc = null;
    try { rasc = await cxLerRascunho(r.caixa.id); } catch (e) { /* nada */ }
    if (rasc) cxAplicarRascunho(rasc);
    desenharGastosFechamento();
    desenharEntregasFechamento();
    mostrarPdvNoFechamento();
    atualizarRecebimentos();
    atualizarResumoCaixa();
  } catch (e) { aviso(e.message); }
}
/** Entregas do dia (acerto com motoboys) dentro do fechamento. */
function desenharEntregasFechamento() {
  const el = $("cxfEntregas"); if (!el) return;
  const r = cxfAberto && cxfAberto.entregas;
  if (!r || !r.qtd) { el.innerHTML = '<p class="dica" style="margin:0">Nenhuma entrega hoje.</p>'; return; }
  el.innerHTML = '<div class="linha-cx"><span>🛵 ' + r.qtd + " entrega(s)</span><strong>" + moeda(r.pago + r.pendente) + "</strong></div>" +
    '<div class="linha-cx t2" style="font-size:13px"><span>Pago</span><span>' + moeda(r.pago) + "</span></div>" +
    (r.pendente ? '<div class="linha-cx t2" style="font-size:13px"><span>A pagar</span><span class="falta-cat">' + moeda(r.pendente) + "</span></div>" : "") +
    (r.pendente ? '<div class="alerta-caixa" style="margin-top:6px">⚠ Faltam <strong>' + moeda(r.pendente) + '</strong> para acertar com os motoboys. <button class="btn" id="cxfIrAcerto" style="margin-top:6px">🛵 Ir para Solicitação motoboy</button></div>'
      : '<p class="ok-cat" style="font-size:13px;margin:4px 0 0">✔ Motoboys acertados — o pagamento já está nos gastos (Taxa de motoboy).</p>');
}
async function recarregarLancados() {
  if (!cxfAberto) return;
  try { const r = await api("caixaAberto", { funcionarioId: cxfAberto.fid, pin: cxfAberto.pin }); cxfLancados = r.gastosLancados || []; if (r.pdv) cxfAberto.pdv = r.pdv; }
  catch (e) { aviso(e.message); }
  desenharGastosFechamento(); mostrarPdvNoFechamento(); atualizarRecebimentos(); atualizarResumoCaixa();
}
async function excluirLancado(id) {
  const g = cxfLancados.find(x => x.id === id); if (!g) return;
  if (!(await confirmar("Excluir este gasto?", NOME_CAT_GASTO[g.categoria] + " — " + moeda(g.valor) + ". Fica registrado no Histórico.", "🗑 Excluir", true))) return;
  try { await api("caixaGastoExcluir", { funcionarioId: cxfAberto.fid, pin: cxfAberto.pin, id: id }); aviso("Gasto excluído"); }
  catch (e) { aviso(e.message); }
  recarregarLancados();
}
function verificarDiferenca() {
  if (!cxfAberto) return;
  const v = lerMoeda($("cxfValor").value), esp = cxfAberto.esperado;
  const menor = !isNaN(v) && esp !== undefined && v < esp - 0.004;
  const difEsp = !isNaN(v) && esp !== undefined ? v - esp : null;
  $("cxfConfere").innerHTML = difEsp === null ? "" : Math.abs(difEsp) < 0.005 ? '<span class="ok-cat">✔ Bateu com o esperado</span>'
    : '<span class="falta-cat">' + (difEsp > 0 ? "Sobrando " : "Faltando ") + moeda(Math.abs(difEsp)) + " em relação ao esperado</span>";
  $("cxfAlerta").classList.toggle("oculto", !menor);
  if (menor) $("cxfAlerta").textContent = "⚠ Faltando " + moeda(esp - v) + " na gaveta. A justificativa é obrigatória.";
  $("cxfObsRotulo").textContent = menor ? "Justificativa (obrigatória) — por que está faltando dinheiro?" : "Observação (opcional)";
  $("cxfObs").style.borderColor = menor ? "var(--vermelho)" : "";
}
/** Recebimentos: em operação vêm das vendas do PDV deste caixa (travados); alterar exige justificativa. */
let cxfRecEditado = false;
const CAMPOS_REC = [["cxfDinheiro", "dinheiro"], ["cxfPix", "pix"], ["cxfDebito", "debito"], ["cxfCredito", "credito"]];
const fmtCampo = v => (Math.round(v * 100) / 100).toFixed(2).replace(".", ",");
function pdvDoCaixa() { const t = cxfAberto && cxfAberto.pdv; return t || { qtd: 0, total: 0, dinheiro: 0, pix: 0, debito: 0, credito: 0 }; }
function maquininhaDigitada() { return ["cxfPix", "cxfDebito", "cxfCredito"].reduce((s, id) => { const v = lerMoeda($(id).value); return s + (isNaN(v) ? 0 : v); }, 0); }
function recebimentosAlterados() { return false; }   // o funcionário informa as vendas; só o administrador compara com o PDV
function mostrarPdvNoFechamento() {
  const el = $("cxfPdv");
  el.classList.remove("oculto");
  el.innerHTML = "Digite <strong>quanto foi vendido</strong> em cada forma de pagamento. Confira na maquininha (relatório do dia) e no dinheiro recebido." +
    (typeof pdvFila === "function" && pdvFila().length ? '<br><strong style="color:var(--vermelho)">⚠ Há ' + pdvFila().length + " venda(s) guardada(s) neste aparelho sem internet — conecte para enviar antes de fechar.</strong>" : "");
  CAMPOS_REC.forEach(([id]) => { $(id).readOnly = false; $(id + "Pdv").textContent = ""; });
  $("cxfEditarRec").classList.add("oculto"); $("cxfEditarVoltar").classList.add("oculto"); $("cxfJustRecBox").classList.add("oculto");
}
function atualizarRecebimentos() {
  if (!cxfAberto) return;
  $("cxfJustRecBox").classList.add("oculto");
  $("cxfMaqTotal").textContent = moeda(maquininhaDigitada());
}
function editarRecebimentos() {
  modal("Editar recebimentos?", "<p>Os valores vieram das vendas registradas no PDV. Se você alterar, será obrigatório escrever o <strong>motivo</strong>, e o administrador verá o valor do PDV e o valor alterado.</p>",
    [{ texto: "Cancelar" }, { texto: "✏️ Editar", classe: "principal", acao: () => {
      cxfRecEditado = true; CAMPOS_REC.forEach(([id]) => { $(id).readOnly = false; }); $("cxfEditarRec").classList.add("oculto");
      $("cxfEditarVoltar").classList.remove("oculto"); setTimeout(() => $("cxfDinheiro").focus(), 50); cxSalvarRascunho();
    } }]);
}
function voltarValoresPdv() {
  cxfRecEditado = false; $("cxfJustRec").value = ""; $("cxfEditarVoltar").classList.add("oculto");
  mostrarPdvNoFechamento(); atualizarRecebimentos(); atualizarResumoCaixa();
}
function irPara_(el, msg) { aviso(msg); if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "center" }), 50); return null; }
function gastosRespondidos() {
  for (const cat of CATEGORIAS_GASTO) {
    if (!cxfLancados.some(g => g.categoria === cat) && !cxfNao[cat]) return irPara_(document.querySelector('[data-cat="' + cat + '"]'), 'Lance o gasto ou marque "Não gastei" em: ' + cat);
  }
  return CATEGORIAS_GASTO.filter(c => cxfNao[c] && !cxfLancados.some(g => g.categoria === c));
}
function recebimentosOk() {
  const nomes = { cxfDinheiro: "dinheiro", cxfPix: "Pix", cxfDebito: "débito", cxfCredito: "crédito" }, val = {};
  for (const [id] of CAMPOS_REC) {
    const txt = $(id).value.trim(), v = txt === "" ? 0 : lerMoeda(txt);
    if (isNaN(v) || v < 0) return irPara_($(id), "Valor inválido em " + nomes[id]);
    val[id] = v;
  }
  const just = $("cxfJustRec").value.trim();
  if (recebimentosAlterados() && just.length < 5) return irPara_($("cxfJustRec"), "Você alterou os valores do PDV: escreva a justificativa");
  return { din: val.cxfDinheiro, pix: val.cxfPix, deb: val.cxfDebito, cred: val.cxfCredito, maq: Math.round((val.cxfPix + val.cxfDebito + val.cxfCredito) * 100) / 100, just: recebimentosAlterados() ? just : "" };
}
async function confirmarFechamento(comWhats) {
  if (!cxfAberto) return;
  const naoGasto = gastosRespondidos(); if (!naoGasto) return;
  const rec = recebimentosOk(); if (!rec) return;
  const v = lerMoeda($("cxfValor").value), obs = $("cxfObs").value.trim();
  if (isNaN(v) || v < 0) return irPara_($("cxfValor"), "Conte o dinheiro da gaveta e digite o valor");
  if (cxfAberto.esperado !== undefined && v < cxfAberto.esperado - 0.004 && obs.length < 5) return irPara_($("cxfObs"), "Está faltando dinheiro: escreva a justificativa (mínimo 5 letras)");
  const b = $(comWhats ? "cxfConfirmarWhats" : "cxfConfirmar"), txtB = b.textContent;
  $("cxfConfirmar").disabled = $("cxfConfirmarWhats").disabled = true;
  try {
    b.textContent = "Enviando…";
    const r = await api("caixaFechar", { funcionarioId: cxfAberto.fid, pin: cxfAberto.pin, valor: v, obs: obs, usarLancados: true, naoGasto: naoGasto,
      vendasMaquininha: rec.maq, vendasDinheiro: rec.din, recebidoPix: rec.pix, recebidoDebito: rec.deb, recebidoCredito: rec.cred, justificativaRecebimentos: rec.just });
    if (typeof caixaPdvMudou === "function") caixaPdvMudou();
    clearTimeout(cxfTimerRascunho); cxfTimerRascunho = null;
    await cxApagarRascunho(cxfAberto.caixa.id).catch(() => {});
    r.esperado = cxfAberto.esperado; r.obs = obs; r.qtdPdv = null;
    if (comWhats) enviarWhatsApp(textoResumoCaixa(r));
    abrirCaixaFechamento();
    mostrarCaixaFechado(r);
  } catch (e) { aviso(e.message); } finally { $("cxfConfirmar").disabled = $("cxfConfirmarWhats").disabled = false; b.textContent = txtB; }
}
/** Resumo do turno: tela, impressão na Epson (mesmo caminho do comprovante) e WhatsApp. */
function linhasResumoCaixa(r) {
  const L = [], esperado = r.esperado !== undefined ? r.esperado : r.valorAbertura + r.vendasDinheiro - (r.gastosDinheiro || 0) - (r.devolucoesDinheiro || 0);
  const dif = Math.round((r.valorFechamento - esperado) * 100) / 100;
  L.push(["Funcionário", r.funcionario], ["Abertura", r.abertura || ""], ["Fechamento", fmtData(r.momento) + " " + fmtHoraCurta(r.momento)], ["-"]);
  L.push(["VENDAS" + (r.qtdPdv !== null && r.qtdPdv !== undefined ? " (" + r.qtdPdv + " pedidos)" : ""), ""], ["Dinheiro", moeda(r.vendasDinheiro)], ["Pix", moeda(r.recebidoPix || 0)],
    ["Débito", moeda(r.recebidoDebito || 0)], ["Crédito", moeda(r.recebidoCredito || 0)], ["Total de vendas", moeda((r.vendasDinheiro || 0) + (r.vendasMaquininha || 0)), true], ["-"]);
  L.push(["GASTOS", ""]);
  (r.gastos || []).filter(g => g.gasto).forEach(g => L.push([NOME_CAT_GASTO[g.categoria] + (g.descricao ? " (" + g.descricao + ")" : "") + " · " + (g.forma === "Cartão" ? "cartão" : "dinheiro"), moeda(g.valor)]));
  if (!(r.gastos || []).some(g => g.gasto)) L.push(["Nenhum gasto", ""]);
  L.push(["Total de gastos", moeda(r.totalGastos || 0), true], ["-"]);
  if (r.entregas && r.entregas.qtd) {
    L.push(["Entregas (" + r.entregas.qtd + ")", moeda(r.entregas.pago + r.entregas.pendente), true]);
    if (r.entregas.pendente) L.push(["A pagar aos motoboys", moeda(r.entregas.pendente)]);
    L.push(["-"]);
  }
  L.push(["Troco inicial", moeda(r.valorAbertura)], ["+ Vendas em dinheiro", moeda(r.vendasDinheiro)], ["− Gastos em dinheiro", moeda(r.gastosDinheiro || 0)]);
  if (r.devolucoesDinheiro) L.push(["− Devoluções em dinheiro", moeda(r.devolucoesDinheiro)]);
  L.push(["Esperado na gaveta", moeda(esperado), true], ["Contado na gaveta", moeda(r.valorFechamento), true],
    [Math.abs(dif) < 0.005 ? "Diferença: bateu ✔" : (dif > 0 ? "Sobrou" : "Faltou"), Math.abs(dif) < 0.005 ? "" : moeda(Math.abs(dif)), true]);
  if (r.obs) L.push(["-"], ["Obs.: " + r.obs, ""]);
  return L;
}
function textoResumoCaixa(r) {
  return "*🍗 " + $("nomeEmpresa").textContent + " — Resumo do caixa*\n" +
    linhasResumoCaixa(r).map(([k, v, b]) => k === "-" ? "" : (b ? "*" : "") + k + (v ? ": " + v : "") + (b ? "*" : "")).join("\n").replace(/\n{3,}/g, "\n\n");
}
/** Depois de fechar: avisa se bateu ou se há divergência (sem valores do PDV) e lembra do ponto de saída. */
function mostrarCaixaFechado(r) {
  const div = r.divergencias || [], ok = !div.length;
  const linhaDiv = d => {
    const v = Number(d.valor) || 0, txt = Math.abs(v) < 0.005 ? "valores diferentes" : (v < 0 ? "faltou " : "passou ") + "<strong>" + moeda(Math.abs(v)) + "</strong>";
    return '<div class="linha-cx"><span>' + (d.tipo === "vendas" ? "💳 Vendas informadas" : "💵 Dinheiro da gaveta") + '</span><span class="' + (v < 0 ? "dif-neg" : "dif-pos") + '">' + txt + "</span></div>";
  };
  modal(ok ? "✅ Fechamento concluído" : "⚠ Divergência de valor",
    (ok ? '<div class="fech-status ok"><div class="fech-ico">✅</div><p><strong>Tudo certo!</strong><br>O seu fechamento bateu com as vendas.</p></div>'
        : '<div class="fech-status div"><div class="fech-ico">⚠️</div><p><strong>O fechamento tem diferença:</strong></p>' + div.map(linhaDiv).join("") + '<p class="t2">O caixa foi fechado e o administrador vai conferir. Se lembrar do motivo, avise o administrador.</p></div>') +
    '<p class="t2" style="text-align:center;font-size:13px">' + esc(r.funcionario) + " • " + fmtData(r.momento) + " " + fmtHoraCurta(r.momento) + "</p>",
    [{ texto: "OK", classe: "principal" }]);
  const pend = r.pendentesMotoboys;
  aoFecharModal = () => setTimeout(pend && pend.qtd ? () => avisoMotoboysPendentes(pend) : lembretePontoSaida, 150);
}
function textoPendentesMotoboys(p) {
  return "*🛵 " + $("nomeEmpresa").textContent + " — Motoboys a pagar*\n" + fmtData(agoraCerta()) + "\n\n" +
    p.porMotoboy.map(m => "*" + m.nome + "* — " + m.qtd + " entrega(s): *" + moeda(m.total) + "*\n" +
      m.entregas.map(e => "  " + e.data.slice(0, 5) + " " + e.hora + (e.pedido ? " • nº " + numPed(e.pedido) : "") + " • " + e.bairro + " — " + moeda(e.taxa)).join("\n")).join("\n\n") +
    "\n\n*Total pendente: " + moeda(p.total) + "*";
}
function avisoMotoboysPendentes(p) {
  modal("🛵 Motoboy sem pagamento",
    '<div class="fech-status div"><div class="fech-ico">🛵</div><p><strong>Há motoboy que ainda não foi pago.</strong></p>' +
    p.porMotoboy.map(m => '<div class="linha-cx"><span>' + esc(m.nome) + " — " + m.qtd + " entrega(s)</span><strong>" + moeda(m.total) + "</strong></div>").join("") +
    '<div class="linha-cx"><strong>Total pendente</strong><strong>' + moeda(p.total) + "</strong></div></div>",
    [{ texto: "OK" }, { texto: "📲 Enviar pendências no WhatsApp", classe: "principal", acao: () => { enviarWhatsApp(textoPendentesMotoboys(p)); } }]);
  aoFecharModal = () => setTimeout(lembretePontoSaida, 150);
}
function lembretePontoSaida() {
  modal("⏰ Lembrete", '<div class="fech-status lembrete"><div class="fech-ico">🕐</div><p><strong>Não esqueça de bater o ponto de saída</strong> no final do seu turno.</p></div>',
    [{ texto: "Depois" }, { texto: "🕐 Bater ponto agora", classe: "principal", acao: () => { location.hash = "ponto"; } }]);
}

// ---------------------------------------------------------------- Administração (histórico)
async function abrirCaixaAdmin() {
  iniciarPeriodoModulo("cxhDe", "cxhAte", "mes");
  try {
    const sel = $("cxhFunc"), atual = sel.value;
    const lista = (await api("funcionarios")).funcionarios;
    sel.innerHTML = '<option value="0">Todos os funcionários</option>' + lista.map(f => '<option value="' + f.id + '">' + esc(f.nome + (f.ativo ? "" : " (inativo)")) + "</option>").join("");
    if (atual) sel.value = atual;
  } catch (e) { aviso(e.message); return; }
  carregarCaixaAdmin();
}
let cxhCaixas = [];
async function carregarCaixaAdmin() {
  const div = $("cxhLista"); div.innerHTML = '<p class="vazio">Carregando…</p>';
  const a = inputParaData($("cxhDe").value), b = inputParaData($("cxhAte").value);
  try {
    cxhCaixas = (await api("caixaHistorico", { inicio: a.getTime(), fim: new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1).getTime() - 1,
      funcionarioId: Number($("cxhFunc").value) || 0 })).caixas;
  } catch (e) { div.innerHTML = '<p class="vazio">' + esc(e.message) + "</p>"; return; }
  const filtro = $("cxhStatus").value;
  const caixas = cxhCaixas.filter(c => !filtro ||
    (filtro === "aberto" && c.status === "Aberto") ||
    (filtro === "aguardando" && c.status === "Fechado" && !c.conferido) ||
    (filtro === "conferido" && c.conferido));
  const fechados = cxhCaixas.filter(c => c.status === "Fechado");
  const aguardando = fechados.filter(c => !c.conferido).length;
  const difTotal = fechados.reduce((s, c) => s + (c.valorFechamento - c.valorAbertura), 0);
  const negativos = fechados.filter(c => c.valorFechamento < c.valorAbertura).length;
  $("cxhResumo").innerHTML = cxhCaixas.length + " caixa(s) • " + (cxhCaixas.length - fechados.length) + " aberto(s) • " +
    (aguardando ? "<strong>" + aguardando + " aguardando conferência</strong> • " : "✔ todos conferidos • ") +
    'diferença total: <span class="' + (difTotal < 0 ? "dif-neg" : "dif-pos") + '">' + (difTotal >= 0 ? "+" : "") + moeda(difTotal) + "</span>" +
    (negativos ? " • ⚠ " + negativos + " com valor menor" : "");
  if (!caixas.length) { div.innerHTML = '<p class="vazio">Nenhum caixa ' + (filtro ? "nessa situação" : "no período") + ".</p>"; return; }
  div.innerHTML = "";
  caixas.forEach(c => {
    const d = document.createElement("div"); d.className = "cartao-caixa";
    const aberto = c.status === "Aberto", dif = aberto ? null : c.valorFechamento - c.valorAbertura;
    const selo = aberto ? '<span class="etiqueta entrada">ABERTO</span>'
      : c.conferido ? '<span class="etiqueta entrada">✔ CONFERIDO</span>' : '<span class="etiqueta" style="background:#FFF3E0;color:#E65100">AGUARDANDO CHECK</span>';
    d.innerHTML = '<div class="linha-cx" style="margin-top:0"><strong>' + esc(c.funcionario) + "</strong>" + selo + "</div>" +
      '<div class="linha-cx"><span>🔓 Abertura: ' + esc(c.abertura) + "</span><strong>" + moeda(c.valorAbertura) + "</strong></div>" +
      (c.obsAbertura ? '<div class="obs">Obs. abertura: ' + esc(c.obsAbertura) + "</div>" : "") +
      (aberto ? "" : '<div class="linha-cx"><span>🔒 Fechamento: ' + esc(c.fechamento) + "</span><strong>" + moeda(c.valorFechamento) + "</strong></div>" +
        '<div class="linha-cx t2" style="font-size:13px"><span>Fechamento − troco inicial</span><span>' + (dif >= 0 ? "+" : "") + moeda(dif) + "</span></div>") +
      (c.obsFechamento ? '<div class="obs">' + (dif !== null && dif < 0 ? "Justificativa: " : "Obs. fechamento: ") + esc(c.obsFechamento) + "</div>" : "") +
      htmlVendasGastos(c) +
      (c.conferido ? '<div class="linha-cx" style="color:var(--verde)"><span>✔ Conferido em ' + esc(c.conferidoEm) + "</span><strong>" + moeda(c.valorConferido) + "</strong></div>" +
        (c.valorConferido !== c.valorFechamento ? '<div class="obs" style="color:var(--vermelho)">Diferença na conferência: ' + moeda(c.valorConferido - c.valorFechamento) + "</div>" : "") +
        (c.obsConferencia ? '<div class="obs">Obs. conferência: ' + esc(c.obsConferencia) + "</div>" : "") : "") +
      (c.correcoes ? '<div class="obs" style="white-space:pre-line">✏ Correções:\n' + esc(c.correcoes) + "</div>" : "") +
      '<div class="barra-acoes" style="margin-bottom:0">' +
      (aberto ? '<button class="btn" data-acao="fechar" style="background:var(--vermelho);color:#fff">🔒 Fechar caixa</button>' : "") +
      '<button class="btn" data-acao="corrigir">✏ Corrigir valores</button>' +
      (aberto ? "" : '<button class="btn principal" data-acao="conferir">' + (c.conferido ? "✔ Conferir de novo" : "✔ Conferir (check)") + "</button>") +
      '<button class="btn perigo" data-acao="excluir">🗑 Excluir</button>' + "</div>";
    d.querySelector('[data-acao="corrigir"]').onclick = () => corrigirCaixa(c);
    const bc = d.querySelector('[data-acao="conferir"]'); if (bc) bc.onclick = () => conferirCaixa(c);
    const bf = d.querySelector('[data-acao="fechar"]'); if (bf) bf.onclick = () => fecharCaixaAdmin(c);
    d.querySelector('[data-acao="excluir"]').onclick = () => excluirCaixa(c);
    div.appendChild(d);
  });
}

/** Administrador: vendas informadas pelo funcionário x vendas registradas no PDV. */
function htmlComparaPdv(c) {
  if (c.vendasPdv === null || c.vendasPdv === undefined || c.vendasPdv === "") return "";
  const temSep = c.recebidoPix !== null && c.recebidoPix !== undefined && c.recebidoPix !== "";
  const linhas = [["💵 Dinheiro", c.vendasDinheiro, c.pdvDinheiro]].concat(temSep ? [["⚡ Pix", c.recebidoPix, c.pdvPix], ["💳 Débito", c.recebidoDebito, c.pdvDebito], ["💳 Crédito", c.recebidoCredito, c.pdvCredito]]
    : [["💳 Maquininha", c.vendasMaquininha, (Number(c.pdvPix) || 0) + (Number(c.pdvDebito) || 0) + (Number(c.pdvCredito) || 0)]]);
  const tInf = (Number(c.vendasDinheiro) || 0) + (Number(c.vendasMaquininha) || 0);
  linhas.push(["Total", tInf, c.vendasPdv]);
  const algum = linhas.some(l => Math.abs((Number(l[1]) || 0) - (Number(l[2]) || 0)) > 0.009);
  return '<table class="compara-pdv"><thead><tr><th>Vendas</th><th>Funcionário informou</th><th>PDV registrou</th><th>Diferença</th></tr></thead><tbody>' +
    linhas.map((l, i) => { const d = (Number(l[1]) || 0) - (Number(l[2]) || 0), ok = Math.abs(d) < 0.01;
      return "<tr" + (i === linhas.length - 1 ? ' class="tot"' : "") + "><td>" + l[0] + "</td><td>" + moeda(Number(l[1]) || 0) + "</td><td>" + moeda(Number(l[2]) || 0) + '</td><td class="' + (ok ? "dif-pos" : "dif-neg") + '">' + (ok ? "✔" : (d > 0 ? "+" : "−") + moeda(Math.abs(d))) + "</td></tr>"; }).join("") +
    "</tbody></table>" + (algum ? '<div class="alerta-caixa" style="margin:4px 0;font-size:13px">⚠ <strong>As vendas informadas não batem com o PDV.</strong></div>' : '<div class="ok-cat" style="font-size:13px">✔ Vendas informadas conferem com o PDV</div>');
}
function htmlVendasGastos(c) {
  if (c.vendasMaquininha === null && c.vendasDinheiro === null && !(c.gastos || []).length) return "";
  const gastos = (c.gastos || []).filter(g => g.gasto), nao = (c.gastos || []).filter(g => !g.gasto);
  return '<div class="bloco-vg">' +
    (c.vendasMaquininha !== null || c.vendasDinheiro !== null ? '<div class="linha-cx"><span>💳 Maquininha</span><strong>' + moeda(c.vendasMaquininha) + "</strong></div>" +
      (c.recebidoPix !== null && c.recebidoPix !== undefined ? '<div class="linha-cx t2" style="font-size:13px"><span>⚡ Pix ' + moeda(c.recebidoPix) + " • débito " + moeda(c.recebidoDebito) + " • crédito " + moeda(c.recebidoCredito) + "</span></div>" : "") +
      htmlComparaPdv(c) +
      (c.justificativaRecebimentos ? '<div class="obs">Justificativa (versão anterior): ' + esc(c.justificativaRecebimentos) + "</div>" : "") +
      '<div class="linha-cx"><span>💵 Vendas em dinheiro</span><strong>' + moeda(c.vendasDinheiro) + "</strong></div>" : "") +
    '<div class="linha-cx"><span>💸 Gastos</span><strong class="dif-neg">' + moeda(c.totalGastos || 0) + "</strong></div>" +
    (c.gastosDinheiro !== null && c.gastosDinheiro !== undefined ? '<div class="linha-cx t2" style="font-size:13px"><span>em dinheiro ' + moeda(c.gastosDinheiro) + " • no cartão " + moeda(c.gastosCartao) + "</span></div>" : "") +
    gastos.map(g => '<div class="linha-cx t2" style="font-size:13px"><span>• ' + esc(g.categoria + (g.descricao ? " — " + g.descricao : "")) +
      (g.forma ? ' <span class="chip-mini">' + (g.forma === "Cartão" ? "💳 Cartão" : "💵 Dinheiro") + "</span>" : "") + " " +
      (g.comprovante ? String(g.comprovante).split(/\s+/).filter(Boolean).map((u, i, a) => '<a href="' + esc(u) + '" target="_blank" rel="noopener" style="color:var(--azul)">📷 ' + (a.length > 1 ? "foto " + (i + 1) : "comprovante") + "</a>").join(" ") : /^Acerto /.test(g.descricao || "") ? "🛵 acerto de entregas" : '<span style="color:var(--vermelho)">(sem comprovante)</span>') +
      "</span><span>" + moeda(g.valor) + "</span></div>").join("") +
    (nao.length ? '<div class="t2" style="font-size:12px;margin-top:2px">Não gasto: ' + esc(nao.map(g => g.categoria).join(", ")) + "</div>" : "") +
    (c.status === "Fechado" && c.vendasDinheiro !== null ? (() => {
      const gDin = c.gastosDinheiro !== null && c.gastosDinheiro !== undefined ? c.gastosDinheiro : (c.totalGastos || 0); // antigos: tudo como dinheiro
      const esperado = c.valorAbertura + c.vendasDinheiro - gDin, dif = c.valorFechamento - esperado;
      return '<div class="linha-cx" style="border-top:1px dashed var(--borda);padding-top:4px"><span>Dinheiro esperado</span><strong>' + moeda(esperado) + "</strong></div>" +
        '<div class="linha-cx"><span>Fechamento − esperado</span><span class="' + (dif < -0.004 ? "dif-neg" : "dif-pos") + '">' + (dif >= 0 ? "+" : "") + moeda(dif) + "</span></div>";
    })() : "") +
    "</div>";
}

function corrigirCaixa(c) {
  const aberto = c.status === "Aberto";
  modal("Corrigir valores — " + c.funcionario,
    '<p class="dica">Caixa aberto em ' + esc(c.abertura) + (aberto ? " (ainda aberto: só a abertura pode ser corrigida)" : "") + "</p>" +
    '<div class="linha"><div><label>Valor de abertura (R$)</label><input id="mCxAb" inputmode="decimal" value="' + esc(numBR((c.valorAbertura || 0).toFixed(2))) + '"></div>' +
    (aberto ? "" : '<div><label>Valor de fechamento (R$)</label><input id="mCxFe" inputmode="decimal" value="' + esc(numBR((c.valorFechamento || 0).toFixed(2))) + '"></div>') + "</div>" +
    '<div class="campo" style="margin-top:12px"><label>Motivo da correção (obrigatório)</label><textarea id="mCxMotivo" rows="3" maxlength="500" placeholder="Ex.: valor digitado errado pelo funcionário; conferido na contagem"></textarea></div>',
    [{ texto: "Cancelar" },
     { texto: "Salvar correção", classe: "principal", acao: async () => {
        const ab = lerMoeda($("mCxAb").value), fe = aberto ? null : lerMoeda($("mCxFe").value);
        if (isNaN(ab) || (!aberto && isNaN(fe))) throw new Error("Digite valores válidos");
        if ($("mCxMotivo").value.trim().length < 5) throw new Error("Escreva o motivo da correção (mínimo 5 letras)");
        await api("caixaCorrigir", { id: c.id, valorAbertura: ab, valorFechamento: aberto ? null : fe, motivo: $("mCxMotivo").value.trim() });
        aviso("Correção salva"); carregarCaixaAdmin();
     } }]);
}

function fecharCaixaAdmin(c) {
  modal("Fechar caixa — " + c.funcionario,
    '<p class="dica">Aberto em ' + esc(c.abertura) + " com <strong>" + moeda(c.valorAbertura) + "</strong>. O caixa será fechado em nome do administrador.</p>" +
    '<div class="campo"><label>Valor de fechamento (R$)</label><input id="mCxFechar" inputmode="decimal" placeholder="Ex.: 980,50" style="font-size:22px;font-weight:700"></div>' +
    '<div id="mCxFecharDif" class="alerta-caixa oculto"></div>' +
    '<div class="campo"><label id="mCxFecharRot">Observação (opcional)</label><textarea id="mCxFecharObs" rows="3" maxlength="450" placeholder="Ex.: funcionário esqueceu de fechar o caixa"></textarea></div>',
    [{ texto: "Cancelar" },
     { texto: "🔒 Fechar caixa", classe: "perigo", acao: async () => {
        const v = lerMoeda($("mCxFechar").value), obs = $("mCxFecharObs").value.trim();
        if (isNaN(v) || v < 0) throw new Error("Digite o valor de fechamento");
        if (v < c.valorAbertura && obs.length < 5) throw new Error("O valor é menor que a abertura: escreva a justificativa");
        const r = await api("caixaFecharAdmin", { id: c.id, valor: v, obs: obs });
        aviso("Caixa fechado. Diferença: " + (r.diferenca >= 0 ? "+" : "") + moeda(r.diferenca)); carregarCaixaAdmin();
     } }]);
  $("mCxFechar").addEventListener("input", () => {
    const v = lerMoeda($("mCxFechar").value), menor = !isNaN(v) && v < c.valorAbertura;
    $("mCxFecharDif").classList.toggle("oculto", !menor);
    if (menor) $("mCxFecharDif").textContent = "⚠ Valor " + moeda(c.valorAbertura - v) + " menor que a abertura. A justificativa é obrigatória.";
    $("mCxFecharRot").textContent = menor ? "Justificativa (obrigatória)" : "Observação (opcional)";
  });
}

function excluirCaixa(c) {
  modal("Excluir caixa — " + c.funcionario,
    '<p>Caixa aberto em <strong>' + esc(c.abertura) + "</strong> (" + moeda(c.valorAbertura) + ")" +
    (c.status === "Fechado" ? ", fechado em <strong>" + esc(c.fechamento) + "</strong> (" + moeda(c.valorFechamento) + ")" : ", ainda aberto") + ".</p>" +
    '<div class="alerta-caixa">⚠ O caixa e os gastos dele saem do histórico. Uma cópia completa fica guardada na aba <strong>CaixaExcluidos</strong> da planilha e a exclusão é registrada no Histórico.</div>' +
    '<div class="campo"><label>Motivo da exclusão (obrigatório)</label><textarea id="mCxExcMotivo" rows="3" maxlength="500" placeholder="Ex.: caixa aberto por engano / lançamento duplicado"></textarea></div>',
    [{ texto: "Cancelar" },
     { texto: "🗑 Excluir caixa", classe: "perigo", acao: async () => {
        const motivo = $("mCxExcMotivo").value.trim();
        if (motivo.length < 5) throw new Error("Escreva o motivo da exclusão (mínimo 5 letras)");
        await api("caixaExcluir", { id: c.id, motivo: motivo });
        aviso("Caixa excluído"); carregarCaixaAdmin();
     } }]);
}

function conferirCaixa(c) {
  modal("Conferir caixa — " + c.funcionario,
    '<p class="dica">Fechado em ' + esc(c.fechamento) + " com <strong>" + moeda(c.valorFechamento) + "</strong>. Conte o dinheiro e informe o valor encontrado.</p>" +
    '<div class="campo"><label>Valor conferido (R$)</label><input id="mCxConf" inputmode="decimal" value="' + esc(numBR((c.valorFechamento || 0).toFixed(2))) + '" style="font-size:22px;font-weight:700"></div>' +
    '<div id="mCxConfDif" class="alerta-caixa oculto"></div>' +
    '<div class="campo"><label id="mCxConfRot">Observação (opcional)</label><textarea id="mCxConfObs" rows="2" maxlength="500"></textarea></div>',
    [{ texto: "Cancelar" },
     { texto: "✔ Confirmar conferência", classe: "principal", acao: async () => {
        const v = lerMoeda($("mCxConf").value), obs = $("mCxConfObs").value.trim();
        if (isNaN(v)) throw new Error("Digite o valor conferido");
        if (Math.abs(v - c.valorFechamento) > 0.001 && obs.length < 5) throw new Error("O valor é diferente do fechamento: escreva uma observação");
        await api("caixaConferir", { id: c.id, valorConferido: v, obs: obs });
        aviso("Caixa conferido ✔"); carregarCaixaAdmin();
     } }]);
  const atualizar = () => {
    const v = lerMoeda($("mCxConf").value), dif = isNaN(v) ? 0 : v - c.valorFechamento;
    const diferente = !isNaN(v) && Math.abs(dif) > 0.001;
    $("mCxConfDif").classList.toggle("oculto", !diferente);
    if (diferente) $("mCxConfDif").textContent = "Diferença de " + (dif > 0 ? "+" : "") + moeda(dif) + " em relação ao fechamento. Explique na observação.";
    $("mCxConfRot").textContent = diferente ? "Observação (obrigatória)" : "Observação (opcional)";
  };
  $("mCxConf").addEventListener("input", atualizar);
}

registrarModulo({
  icones: {
    caixa: "M19,14V6c0,-1.1 -0.9,-2 -2,-2H3c-1.1,0 -2,0.9 -2,2v8c0,1.1 0.9,2 2,2h14c1.1,0 2,-0.9 2,-2zM10,13c-1.66,0 -3,-1.34 -3,-3s1.34,-3 3,-3 3,1.34 3,3 -1.34,3 -3,3zM23,7v11c0,1.1 -0.9,2 -2,2H4v-2h17V7h2z",
    cadeadoAberto: "M12,17c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM18,8h-1V6c0,-2.76 -2.24,-5 -5,-5S7,3.24 7,6h1.9c0,-1.71 1.39,-3.1 3.1,-3.1 1.71,0 3.1,1.39 3.1,3.1v2H6c-1.1,0 -2,0.9 -2,2v10c0,1.1 0.9,2 2,2h12c1.1,0 2,-0.9 2,-2V10c0,-1.1 -0.9,-2 -2,-2zM18,20H6V10h12v10z",
    cadeado: "M18,8h-1V6c0,-2.76 -2.24,-5 -5,-5S7,3.24 7,6v2H6c-1.1,0 -2,0.9 -2,2v10c0,1.1 0.9,2 2,2h12c1.1,0 2,-0.9 2,-2V10c0,-1.1 -0.9,-2 -2,-2zM12,17c-1.1,0 -2,-0.9 -2,-2s0.9,-2 2,-2 2,0.9 2,2 -0.9,2 -2,2zM15.1,8H8.9V6c0,-1.71 1.39,-3.1 3.1,-3.1 1.71,0 3.1,1.39 3.1,3.1v2z",
  },
  telas: [
    { tela: "caixaabrir", titulo: "Abertura de Caixa", cor: "#2E7D32", icone: "cadeadoAberto", admin: false, abrir: abrirCaixaAbertura, pai: "pdv" },
    { tela: "caixafechar", titulo: "Fechamento de Caixa", cor: "#C62828", icone: "cadeado", admin: false, abrir: abrirCaixaFechamento, pai: "pdv" },
    { tela: "caixaadmin", titulo: "Administração", cor: "#37474F", icone: "admin", admin: true, abrir: abrirCaixaAdmin },
  ],
  telasAdmin: ["caixaadmin"],
  grades: [["gradeCaixa", null]],
  html: `
  <section id="tela-caixa" class="oculto">
    <div id="gradeCaixa" class="grade"></div>
    <p class="dica" style="margin-top:14px;text-align:center">Abertura e fechamento: escolha o funcionário e digite a senha (o código de entrada do Ponto). A Administração pede a senha do administrador.</p>
  </section>
  <section id="tela-caixaabrir" class="oculto">
    <div class="painel">
      <div class="campo"><label>Funcionário</label><select id="cxaFunc"></select></div>
      <div class="campo"><label>Senha (código de entrada do Ponto)</label><input id="cxaPin" type="password" inputmode="numeric" maxlength="11" autocomplete="off"></div>
      <div class="campo"><label>Valor de abertura (R$)</label><input id="cxaValor" inputmode="decimal" placeholder="Ex.: 150,00" style="font-size:22px;font-weight:700"></div>
      <div class="campo"><label>Observação (opcional)</label><textarea id="cxaObs" rows="2" maxlength="300"></textarea></div>
      <button class="btn principal largo" id="cxaConfirmar">🔓 Abrir caixa</button>
    </div>
  </section>
  <section id="tela-caixafechar" class="oculto">
    <div class="painel" id="cxfPasso1">
      <div class="campo"><label>Funcionário</label><select id="cxfFunc"></select></div>
      <div class="campo"><label>Senha (código de entrada do Ponto)</label><input id="cxfPin" type="password" inputmode="numeric" maxlength="11" autocomplete="off"></div>
      <div id="cxfPendente" class="alerta-caixa oculto" style="background:#FFF8E1;border-color:#FFB300;color:#5D4037"></div>
      <button class="btn principal largo" id="cxfBuscar">Continuar</button>
    </div>
    <div class="painel oculto" id="cxfPasso2">
      <p id="cxfInfo" style="margin-top:0;line-height:1.6"></p>
      <h3 class="secao-titulo" style="margin-top:6px">1. 💸 Gastos do dia</h3>
      <p class="dica" style="margin-top:-4px">Cada item precisa de um gasto lançado (com comprovante) ou <strong>Não gastei</strong>. Gastos lançados durante o dia já aparecem aqui.</p>
      <div id="cxfGastos"></div>
      <h3 class="secao-titulo" style="font-size:15px">🛵 Entregas do dia (motoboys)</h3>
      <div id="cxfEntregas" class="resumo-caixa"></div>
      <h3 class="secao-titulo">2. 💰 Recebimentos de vendas</h3>
      <div id="cxfPdv" class="alerta-caixa oculto" style="background:#E3F2FD;border-color:#64B5F6;color:#0D47A1"></div>
      <div class="rec-grade">
        <div><label>💵 Dinheiro</label><input id="cxfDinheiro" inputmode="decimal" placeholder="R$ 0,00" style="font-size:20px;font-weight:700"><div class="rec-pdv" id="cxfDinheiroPdv"></div></div>
        <div><label>⚡ Pix</label><input id="cxfPix" inputmode="decimal" placeholder="R$ 0,00" style="font-size:20px;font-weight:700"><div class="rec-pdv" id="cxfPixPdv"></div></div>
        <div><label>💳 Débito</label><input id="cxfDebito" inputmode="decimal" placeholder="R$ 0,00" style="font-size:20px;font-weight:700"><div class="rec-pdv" id="cxfDebitoPdv"></div></div>
        <div><label>💳 Crédito</label><input id="cxfCredito" inputmode="decimal" placeholder="R$ 0,00" style="font-size:20px;font-weight:700"><div class="rec-pdv" id="cxfCreditoPdv"></div></div>
      </div>
      <div class="linha-cx" style="margin-top:6px"><span>Total na maquininha (Pix + débito + crédito)</span><strong id="cxfMaqTotal">R$ 0,00</strong></div>
      <button class="btn largo oculto" id="cxfEditarRec" style="margin-top:8px">✏️ Editar valores</button>
      <button class="btn largo oculto" id="cxfEditarVoltar" style="margin-top:8px">↩ Voltar aos valores do PDV</button>
      <div class="campo oculto" id="cxfJustRecBox"><label for="cxfJustRec" style="color:var(--vermelho)">Justificativa da alteração (obrigatória) — por que os valores estão diferentes do PDV?</label>
        <textarea id="cxfJustRec" rows="3" maxlength="500" placeholder="Ex.: cliente pagou no Pix mas foi lançado como débito" style="border-color:var(--vermelho)"></textarea></div>
      <h3 class="secao-titulo">3. 🔒 Dinheiro da gaveta</h3>
      <div id="cxfResumo" class="resumo-caixa"></div>
      <div class="campo"><label for="cxfValor">Conte o dinheiro da gaveta (R$)</label><input id="cxfValor" inputmode="decimal" placeholder="Ex.: 980,50" style="font-size:22px;font-weight:700"><div id="cxfConfere" style="margin-top:4px"></div></div>
      <div id="cxfAlerta" class="alerta-caixa oculto"></div>
      <div class="campo"><label id="cxfObsRotulo">Observação (opcional)</label><textarea id="cxfObs" rows="3" maxlength="500"></textarea></div>
      <button class="btn largo" id="cxfConfirmar" style="background:var(--vermelho);color:#fff">🔒 Fechar caixa</button>
      <button class="btn largo" id="cxfConfirmarWhats" style="margin-top:8px;background:#1B8F4B;color:#fff">🔒 Fechar caixa e enviar no WhatsApp</button>
      <div class="rodape-caixa" id="cxfRodape"><span>Dinheiro esperado na gaveta</span><strong id="cxfRodapeValor">R$ 0,00</strong></div>
      <p class="dica" id="cxfSalvo" style="text-align:center"></p>
      <button class="btn largo" id="cxfLimpar" style="margin-top:4px">🧹 Limpar tudo</button>
    </div>
  </section>
  <section id="tela-caixaadmin" class="oculto">
    <div class="painel"><div class="linha">
      <div><label>De</label><input type="date" id="cxhDe"></div><div><label>Até</label><input type="date" id="cxhAte"></div>
      <div><label>Funcionário</label><select id="cxhFunc"></select></div>
      <div><label>Situação</label><select id="cxhStatus">
        <option value="">Todos</option><option value="aguardando">Aguardando conferência</option>
        <option value="conferido">Conferidos</option><option value="aberto">Abertos</option></select></div>
    </div></div>
    <p class="dica" id="cxhResumo"></p>
    <div id="cxhLista"></div>
  </section>`,
});
GRADES_EXTRAS[GRADES_EXTRAS.length - 1][1] = TELAS.filter(t => t.pai === "caixa");

document.addEventListener("click", e => {
  const id = e.target && e.target.id;
  if (id === "cxaConfirmar") confirmarAbertura();
  if (id === "cxfBuscar") buscarCaixaAberto();
  if (id === "cxfConfirmar") confirmarFechamento(false);
  if (id === "cxfConfirmarWhats") confirmarFechamento(true);
  if (id === "cxfLimpar") limparFechamento();
  if (id === "cxfIrAcerto") location.hash = "acerto";
  if (id === "cxfEditarRec") editarRecebimentos();
  if (id === "cxfEditarVoltar") voltarValoresPdv();
  const t = e.target && e.target.closest ? e.target.closest("[data-lanc-novo],[data-lanc-excluir],[data-nao-gasto]") : null;
  if (!t || !cxfAberto) return;
  if (t.dataset.lancNovo) abrirLancarGasto({ fid: cxfAberto.fid, pin: cxfAberto.pin, categoria: t.dataset.lancNovo, depois: () => { delete cxfNao[t.dataset.lancNovo]; recarregarLancados(); } });
  if (t.dataset.lancExcluir) excluirLancado(Number(t.dataset.lancExcluir));
  if (t.dataset.naoGasto) { const c = t.dataset.naoGasto; cxfNao[c] = !cxfNao[c]; desenharGastosFechamento(); cxSalvarRascunho(); }
});
document.addEventListener("input", e => {
  if (!e.target) return;
  if (e.target.id === "cxfValor") verificarDiferenca();
  if (["cxfValor", "cxfObs", "cxfJustRec"].includes(e.target.id)) cxSalvarRascunho();
  if (["cxfPix", "cxfDebito", "cxfCredito", "cxfDinheiro"].includes(e.target.id)) { atualizarRecebimentos(); atualizarResumoCaixa(); }
});
document.addEventListener("change", e => { if (e.target && ["cxhDe", "cxhAte", "cxhFunc", "cxhStatus"].includes(e.target.id)) carregarCaixaAdmin(); });
