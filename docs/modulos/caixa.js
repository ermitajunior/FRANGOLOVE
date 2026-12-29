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

// ---------------------------------------------------------------- Rascunho do fechamento
// Tudo que o funcionário preenche (textos, valores, botões e fotos) fica salvo neste aparelho,
// separado por caixa aberto. Só é apagado pelo botão "Limpar" ou quando o caixa é fechado.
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
    // sem IndexedDB: guarda no localStorage (fotos podem não caber)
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
    gastos: JSON.parse(JSON.stringify(cxfGastos)), fotos: Object.assign({}, cxfFotos),
    outroDesc: $("cxfOutroDesc").value, outroValor: $("cxfOutroValor").value, outroForma: cxfOutroForma,
    pix: $("cxfPix").value, debito: $("cxfDebito").value, credito: $("cxfCredito").value, justRec: $("cxfJustRec").value, recEditado: cxfRecEditado, dinheiro: $("cxfDinheiro").value, valor: $("cxfValor").value, obs: $("cxfObs").value,
    etapa: cxfEtapa,
  };
}
function cxSalvarRascunhoJa() {
  clearTimeout(cxfTimerRascunho); cxfTimerRascunho = null;
  if (!cxfAberto || cxfRestaurando) return;
  const d = cxDadosRascunho();
  const vazio = !Object.keys(d.fotos).some(c => (d.fotos[c] || []).length) && CATEGORIAS_GASTO.every(c => !d.gastos[c] || d.gastos[c].gasto === null) &&
    ![d.outroDesc, d.outroValor, d.outroForma, d.maquininha, d.dinheiro, d.valor, d.obs].some(x => String(x || "").trim());
  if (vazio) return cxApagarRascunho(d.caixaId).catch(() => {});   // nada preenchido: não guarda
  return cxRascunhoOp("readwrite", st => st.put(d, String(d.caixaId))).then(() => {
    const el = $("cxfSalvo"); if (el) el.textContent = (cxfRecuperado ? "📝 Preenchimento recuperado • " : "") + "💾 Salvo neste aparelho às " + fmtHoraCurta(d.salvoEm);
  }).catch(() => {});
}
function cxSalvarRascunho() {
  if (!cxfAberto || cxfRestaurando) return;
  clearTimeout(cxfTimerRascunho); cxfTimerRascunho = setTimeout(cxSalvarRascunhoJa, 400);
}
function marcarForma(bloco, forma) {
  bloco.querySelectorAll(".forma-btn").forEach(x => x.classList.toggle("ativo", !!forma && x.dataset.forma === forma));
}
const MAX_FOTOS_GASTO = 5;
const fotosDe = cat => { const f = cxfFotos[cat]; return Array.isArray(f) ? f : (f ? [f] : []); };
function mostrarFotoGasto(cat) {
  const lista = fotosDe(cat);
  const prev = document.querySelector('[data-previa="' + cat + '"]');
  if (prev) prev.innerHTML = lista.length ? '<div class="fotos-gasto">' + lista.map((f, i) =>
    '<div class="foto-mini"><img src="' + f + '" alt=""><button class="btn-x" data-remover-foto="' + esc(cat) + '" data-idx="' + i + '" title="Remover">✕</button></div>').join("") + "</div>" : "";
  const cont = document.querySelector('[data-contador="' + cat + '"]');
  if (cont) cont.textContent = lista.length + "/" + MAX_FOTOS_GASTO + " foto(s)";
  document.querySelectorAll('[data-foto="' + cat + '"],[data-anexo="' + cat + '"]').forEach(b => { b.disabled = lista.length >= MAX_FOTOS_GASTO; });
}
function cxAplicarRascunho(r) {
  cxfRestaurando = true;
  try {
    CATEGORIAS_GASTO.forEach(cat => {
      const g = r.gastos && r.gastos[cat]; if (!g) return;
      cxfGastos[cat] = { gasto: g.gasto, valor: g.valor || "", forma: g.forma || "" };
      const d = document.querySelector('[data-cat="' + cat + '"]');
      d.querySelector('[data-g="1"]').classList.toggle("ativo", g.gasto === true);
      d.querySelector('[data-g="0"]').classList.toggle("ativo", g.gasto === false);
      d.querySelector(".gasto-detalhe").classList.toggle("oculto", g.gasto !== true);
      d.querySelector(".gasto-valor").value = g.valor || "";
      marcarForma(d, g.forma);
    });
    cxfFotos = {};
    Object.keys(r.fotos || {}).forEach(cat => { const f = r.fotos[cat]; cxfFotos[cat] = Array.isArray(f) ? f : (f ? [f] : []); });
    Object.keys(cxfFotos).forEach(cat => mostrarFotoGasto(cat));
    $("cxfOutroDesc").value = r.outroDesc || ""; $("cxfOutroValor").value = r.outroValor || "";
    cxfOutroForma = r.outroForma || ""; marcarForma($("cxfOutroForma"), cxfOutroForma);
    $("cxfPix").value = r.pix || ""; $("cxfDebito").value = r.debito || ""; $("cxfCredito").value = r.credito || ""; $("cxfDinheiro").value = r.dinheiro || "";
    $("cxfJustRec").value = r.justRec || ""; cxfRecEditado = !!r.recEditado;
    $("cxfValor").value = r.valor || ""; $("cxfObs").value = r.obs || "";
  } finally { cxfRestaurando = false; }
  cxfRecuperado = true;
  irEtapa(Number(r.etapa) || 1, false);
  $("cxfSalvo").textContent = "📝 Preenchimento recuperado (salvo às " + fmtHoraCurta(r.salvoEm) + " de " + fmtData(r.salvoEm) + ")";
}
async function limparFechamento() {
  if (!cxfAberto) return;
  if (!(await confirmar("Limpar o fechamento?", "Todos os valores, textos e fotos preenchidos serão apagados deste aparelho.", "🧹 Limpar", true))) return;
  clearTimeout(cxfTimerRascunho); cxfTimerRascunho = null;
  cxfRestaurando = true;
  try { montarGastos(); mostrarPdvNoFechamento(); atualizarRecebimentos(); $("cxfValor").value = ""; $("cxfObs").value = ""; verificarDiferenca(); atualizarResumoCaixa(); irEtapa(1, false); }
  finally { cxfRestaurando = false; }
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

// ---------------------------------------------------------------- Fechamento
const CATEGORIAS_GASTO = ["Compras mercado", "Compras polpas", "Compras limpeza", "Compras descartáveis", "Compras refrigerantes", "Taxa de motoboy"];
let cxfAberto = null, cxfGastos = {}, cxfFotos = {}, cxfOutroForma = "";

/** Liga os botões Dinheiro / Cartão de um bloco. */
function ligarFormaPagamento(bloco, aoEscolher) {
  bloco.querySelectorAll(".forma-btn").forEach(b => b.onclick = () => {
    bloco.querySelectorAll(".forma-btn").forEach(x => x.classList.toggle("ativo", x === b));
    aoEscolher(b.dataset.forma);
    atualizarResumoCaixa();
  });
}

function montarGastos() {
  cxfGastos = {}; cxfFotos = {};
  const div = $("cxfGastos"); div.innerHTML = "";
  CATEGORIAS_GASTO.forEach(cat => {
    cxfGastos[cat] = { gasto: null, valor: "", forma: "" };
    const d = document.createElement("div"); d.className = "gasto-linha"; d.dataset.cat = cat;
    d.innerHTML = '<div class="gasto-topo"><strong>' + esc(cat) + '</strong><div class="afz-botoes"><button class="afz-nao gasto-btn" data-g="1">💸 Gasto</button>' +
      '<button class="afz-sim gasto-btn" data-g="0">Não gasto</button></div></div>' +
      '<div class="gasto-detalhe oculto">' + '<div class="afz-botoes forma-pag" style="margin:8px 0 0"><span class="t2" style="align-self:center;font-size:13px">Pago em:</span><button class="forma-btn" data-forma="Dinheiro">💵 Dinheiro</button><button class="forma-btn" data-forma="Cartão">💳 Cartão</button></div>' +
      '<div class="linha" style="margin-top:8px"><div><input class="gasto-valor" inputmode="decimal" placeholder="Valor gasto R$"></div>' +
      "</div>" + botoesFotos(cat) + '<div class="gasto-foto" data-previa="' + esc(cat) + '"></div></div>';
    d.querySelectorAll(".gasto-btn").forEach(b => b.onclick = () => {
      const gasto = b.dataset.g === "1";
      cxfGastos[cat].gasto = gasto;
      d.querySelector('[data-g="1"]').classList.toggle("ativo", gasto);
      d.querySelector('[data-g="0"]').classList.toggle("ativo", !gasto);
      d.querySelector(".gasto-detalhe").classList.toggle("oculto", !gasto);
      if (gasto) d.querySelector(".gasto-valor").focus();
      atualizarResumoCaixa();
    });
    d.querySelector(".gasto-valor").addEventListener("input", e => { cxfGastos[cat].valor = e.target.value; atualizarResumoCaixa(); });
    ligarFormaPagamento(d, f => { cxfGastos[cat].forma = f; });
    div.appendChild(d);
  });
  ["cxfOutroDesc", "cxfOutroValor", "cxfPix", "cxfDebito", "cxfCredito", "cxfDinheiro", "cxfJustRec"].forEach(id => { $(id).value = ""; });
  cxfRecEditado = false;
  cxfOutroForma = "";
  $("cxfOutroForma").querySelectorAll(".forma-btn").forEach(b => b.classList.remove("ativo"));
  ligarFormaPagamento($("cxfOutroForma"), f => { cxfOutroForma = f; });
  document.querySelectorAll('[data-previa]').forEach(p => { p.innerHTML = ""; });
  $("cxfOutroFotos").innerHTML = botoesFotos("Outro");
  CATEGORIAS_GASTO.concat(["Outro"]).forEach(cat => mostrarFotoGasto(cat));
}
function botoesFotos(cat) {
  return '<div class="botoes-foto"><button class="btn" data-foto="' + esc(cat) + '">📷 Tirar foto</button>' +
    '<button class="btn" data-anexo="' + esc(cat) + '">📎 Anexar</button><span class="t2" data-contador="' + esc(cat) + '">0/' + MAX_FOTOS_GASTO + " foto(s)</span></div>";
}
function adicionarFotos(cat, novas) {
  const lista = fotosDe(cat).slice();
  const cabem = MAX_FOTOS_GASTO - lista.length;
  if (novas.length > cabem) aviso("Limite de " + MAX_FOTOS_GASTO + " fotos por gasto: " + (cabem > 0 ? "só " + cabem + " foram adicionadas" : "nenhuma foi adicionada"));
  cxfFotos[cat] = lista.concat(novas.slice(0, Math.max(cabem, 0)));
  mostrarFotoGasto(cat);
  cxSalvarRascunhoJa();
}
async function fotoComprovante(cat) {
  if (fotosDe(cat).length >= MAX_FOTOS_GASTO) { aviso("Limite de " + MAX_FOTOS_GASTO + " fotos por gasto"); return; }
  const f = await tirarFotoTraseira();
  if (f) adicionarFotos(cat, [f]);
}
/** Reduz a foto escolhida na galeria (até 1280 px, JPEG) para não pesar no envio. */
function comprimirImagem(arquivo) {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(arquivo), img = new Image();
    img.onload = () => {
      const esc = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * esc); c.height = Math.round(img.naturalHeight * esc);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error("Não consegui abrir a imagem " + arquivo.name)); };
    img.src = url;
  });
}
function anexarComprovante(cat) {
  const cabem = MAX_FOTOS_GASTO - fotosDe(cat).length;
  if (cabem <= 0) { aviso("Limite de " + MAX_FOTOS_GASTO + " fotos por gasto"); return; }
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = "image/*"; inp.multiple = true; inp.style.display = "none";
  inp.onchange = async () => {
    const arquivos = [...(inp.files || [])].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
    inp.remove();
    if (!arquivos.length) return;
    aviso("Preparando " + Math.min(arquivos.length, cabem) + " foto(s)…");
    const novas = [];
    for (const a of arquivos.slice(0, cabem)) { try { novas.push(await comprimirImagem(a)); } catch (e) { aviso(e.message); } }
    if (arquivos.length > cabem) aviso("Limite de " + MAX_FOTOS_GASTO + " fotos por gasto: só " + cabem + " foram adicionadas");
    if (novas.length) { cxfFotos[cat] = fotosDe(cat).concat(novas); mostrarFotoGasto(cat); cxSalvarRascunhoJa(); }
  };
  document.body.appendChild(inp); inp.click();
}
function totalGastosDigitados(forma) {
  let t = 0;
  CATEGORIAS_GASTO.forEach(cat => { const g = cxfGastos[cat]; if (g && g.gasto && (!forma || g.forma === forma)) { const v = lerMoeda(g.valor); if (!isNaN(v)) t += v; } });
  const vo = lerMoeda($("cxfOutroValor").value); if (!isNaN(vo) && (!forma || cxfOutroForma === forma)) t += vo;
  return t;
}
function atualizarResumoCaixa() {
  if (!cxfAberto) return;
  const gastos = totalGastosDigitados();
  const maq = maquininhaDigitada(), din = lerMoeda($("cxfDinheiro").value);
  const vendas = (isNaN(maq) ? 0 : maq) + (isNaN(din) ? 0 : din);
  const gDin = totalGastosDigitados("Dinheiro"), gCar = totalGastosDigitados("Cartão");
  const esperado = cxfAberto.caixa.valorAbertura + (isNaN(din) ? 0 : din) - gDin;
  $("cxfResumo").innerHTML = '<div class="linha-cx"><span>Total de gastos</span><strong class="dif-neg">' + moeda(gastos) + "</strong></div>" +
    '<div class="linha-cx t2" style="font-size:13px"><span>• pagos em dinheiro</span><span>' + moeda(gDin) + "</span></div>" +
    '<div class="linha-cx t2" style="font-size:13px"><span>• pagos no cartão</span><span>' + moeda(gCar) + "</span></div>" +
    '<div class="linha-cx"><span>Total de vendas</span><strong class="dif-pos">' + moeda(vendas) + "</strong></div>" +
    '<div class="linha-cx"><span>Dinheiro esperado no caixa<br><small class="t2">abertura + vendas em dinheiro − gastos em dinheiro</small></span><strong>' + moeda(esperado) + "</strong></div>";
  if ($("cxfRodapeValor")) $("cxfRodapeValor").textContent = moeda(esperado);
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
      el.innerHTML = "Você não tem caixa aberto agora. Para abrir, vá em <strong>Caixa → Abertura de Caixa</strong>.";
      return;
    }
    if (!r.caixa) { aviso("Não há caixa aberto para " + r.funcionario); return; }
    cxfAberto = { fid: fid, pin: pin, caixa: r.caixa, funcionario: r.funcionario, pdv: r.pdv || null, operacao: !!r.pdvOperacao };
    $("cxfInfo").innerHTML = "<strong>" + esc(r.funcionario) + "</strong><br>Aberto em " + esc(r.caixa.abertura) +
      '<br>Valor de abertura: <span class="valor-grande" style="font-size:22px">' + moeda(r.caixa.valorAbertura) + "</span>" +
      (r.caixa.obsAbertura ? '<br><span class="t2">Obs.: ' + esc(r.caixa.obsAbertura) + "</span>" : "");
    $("cxfPasso1").classList.add("oculto"); $("cxfPasso2").classList.remove("oculto");
    $("cxfValor").value = ""; $("cxfObs").value = ""; $("cxfSalvo").textContent = ""; cxfRecuperado = false;
    montarGastos();
    cxfRestaurando = true; try { irEtapa(1, false); } finally { cxfRestaurando = false; }
    let rasc = null;
    try { rasc = await cxLerRascunho(r.caixa.id); } catch (e) { /* nada */ }
    if (rasc) cxAplicarRascunho(rasc);
    mostrarPdvNoFechamento();
    atualizarRecebimentos();
    verificarDiferenca();
    atualizarResumoCaixa();
  } catch (e) { aviso(e.message); }
}
function verificarDiferenca() {
  if (!cxfAberto) return;
  const v = lerMoeda($("cxfValor").value);
  const menor = !isNaN(v) && v < cxfAberto.caixa.valorAbertura;
  $("cxfAlerta").classList.toggle("oculto", !menor);
  if (menor) $("cxfAlerta").textContent = "⚠ Valor " + moeda(cxfAberto.caixa.valorAbertura - v) + " menor que a abertura. A justificativa é obrigatória.";
  $("cxfObsRotulo").textContent = menor ? "Justificativa (obrigatória) — por que o valor é menor que a abertura?" : "Observação (opcional)";
  $("cxfObs").style.borderColor = menor ? "var(--vermelho)" : "";
}
/** Recebimentos: em operação vêm das vendas do PDV deste caixa (travados); alterar exige justificativa. */
let cxfRecEditado = false;
const CAMPOS_REC = [["cxfDinheiro", "dinheiro"], ["cxfPix", "pix"], ["cxfDebito", "debito"], ["cxfCredito", "credito"]];
const fmtCampo = v => (Math.round(v * 100) / 100).toFixed(2).replace(".", ",");
function pdvDoCaixa() { const t = cxfAberto && cxfAberto.pdv; return t || { qtd: 0, total: 0, dinheiro: 0, pix: 0, debito: 0, credito: 0 }; }
function maquininhaDigitada() { return ["cxfPix", "cxfDebito", "cxfCredito"].reduce((s, id) => { const v = lerMoeda($(id).value); return s + (isNaN(v) ? 0 : v); }, 0); }
function recebimentosAlterados() {
  if (!cxfAberto || !cxfAberto.operacao) return false;
  const t = pdvDoCaixa();
  return CAMPOS_REC.some(([id, k]) => { const v = lerMoeda($(id).value); return Math.abs((isNaN(v) ? 0 : v) - t[k]) > 0.009; });
}
function mostrarPdvNoFechamento() {
  const el = $("cxfPdv"), op = cxfAberto && cxfAberto.operacao, t = pdvDoCaixa();
  el.classList.remove("oculto");
  if (!op) {
    el.innerHTML = "🧪 A Nova venda está em <strong>modo teste</strong>: digite os valores conferidos na maquininha e no dinheiro.";
    CAMPOS_REC.forEach(([id]) => { $(id).readOnly = false; $(id + "Pdv").textContent = ""; });
    $("cxfEditarRec").classList.add("oculto"); $("cxfEditarVoltar").classList.add("oculto"); $("cxfJustRecBox").classList.add("oculto");
    return;
  }
  el.innerHTML = "🧾 <strong>Vendas do PDV neste caixa:</strong> " + t.qtd + " pedido(s) — " + moeda(t.total) +
    '<br><small>Os valores abaixo vieram das vendas. Confira com a maquininha e a gaveta.</small>' +
    (typeof pdvFila === "function" && pdvFila().length ? '<br><strong style="color:var(--vermelho)">⚠ Há ' + pdvFila().length + " venda(s) guardada(s) neste aparelho sem internet — conecte para enviar antes de fechar.</strong>" : "");
  if (!cxfRecEditado) CAMPOS_REC.forEach(([id, k]) => { $(id).value = fmtCampo(t[k]); });
  CAMPOS_REC.forEach(([id, k]) => { $(id).readOnly = !cxfRecEditado; $(id + "Pdv").textContent = "PDV: " + moeda(t[k]); });
  $("cxfEditarRec").classList.toggle("oculto", cxfRecEditado);
  $("cxfEditarVoltar").classList.toggle("oculto", !cxfRecEditado);
}
function atualizarRecebimentos() {
  if (!cxfAberto) return;
  const op = cxfAberto.operacao, t = pdvDoCaixa(), alt = recebimentosAlterados();
  CAMPOS_REC.forEach(([id, k]) => {
    const v = lerMoeda($(id).value), mudou = op && Math.abs((isNaN(v) ? 0 : v) - t[k]) > 0.009;
    $(id + "Pdv").classList.toggle("mudou", mudou);
    if (op) $(id + "Pdv").textContent = "PDV: " + moeda(t[k]) + (mudou ? " • alterado" : "");
  });
  $("cxfJustRecBox").classList.toggle("oculto", !alt);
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

// ---------------------------------------------------------------- Etapas do fechamento
let cxfEtapa = 1;
function irEtapa(n, rolar) {
  cxfEtapa = n;
  document.querySelectorAll("#cxfPasso2 [data-etapa]").forEach(d => d.classList.toggle("oculto", Number(d.dataset.etapa) !== n));
  document.querySelectorAll("#cxfEtapas button").forEach(b => {
    const k = Number(b.dataset.etapaIr);
    b.classList.toggle("ativa", k === n); b.classList.toggle("feita", k < n);
  });
  if (rolar !== false) $("cxfEtapas").scrollIntoView({ behavior: "smooth", block: "start" });
  cxSalvarRascunho();
}
/** Confere os gastos; se faltar algo, volta para a etapa 1 e mostra onde. */
function coletarGastosTela() {
  const falha = (msg, el) => { irEtapa(1, false); aviso(msg); if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "center" }), 50); return null; };
  const gastos = [];
  for (const cat of CATEGORIAS_GASTO) {
    const g = cxfGastos[cat], linha = document.querySelector('[data-cat="' + cat + '"]');
    if (g.gasto === null) return falha('Marque "Gasto" ou "Não gasto" em: ' + cat, linha);
    if (g.gasto) {
      const v = lerMoeda(g.valor);
      if (!g.forma) return falha("Marque se foi pago em DINHEIRO ou CARTÃO em: " + cat, linha);
      if (isNaN(v) || v <= 0) return falha("Digite o valor gasto em: " + cat, linha);
      gastos.push({ categoria: cat, gasto: true, valor: v, forma: g.forma, fotos: fotosDe(cat) });
    } else gastos.push({ categoria: cat, gasto: false });
  }
  const od = $("cxfOutroDesc").value.trim(), ov = lerMoeda($("cxfOutroValor").value);
  if (od || $("cxfOutroValor").value.trim() || fotosDe("Outro").length) {
    if (!od) return falha("Descreva o outro gasto", $("cxfOutroDesc"));
    if (isNaN(ov) || ov <= 0) return falha("Digite o valor do outro gasto", $("cxfOutroValor"));
    if (!cxfOutroForma) return falha("Marque se o outro gasto foi pago em DINHEIRO ou CARTÃO", $("cxfOutroForma"));
    gastos.push({ categoria: "Outro", gasto: true, valor: ov, descricao: od, forma: cxfOutroForma, fotos: fotosDe("Outro") });
  }
  return gastos;
}
function recebimentosOk() {
  const nomes = { cxfDinheiro: "dinheiro", cxfPix: "Pix", cxfDebito: "débito", cxfCredito: "crédito" }, val = {};
  for (const [id] of CAMPOS_REC) {
    const txt = $(id).value.trim(), v = txt === "" ? 0 : lerMoeda(txt);
    if (isNaN(v) || v < 0) { irEtapa(2, false); aviso("Valor inválido em " + nomes[id]); $(id).focus(); return null; }
    val[id] = v;
  }
  const just = $("cxfJustRec").value.trim();
  if (recebimentosAlterados() && just.length < 5) { irEtapa(2, false); aviso("Você alterou os valores do PDV: escreva a justificativa"); $("cxfJustRec").focus(); return null; }
  return { din: val.cxfDinheiro, pix: val.cxfPix, deb: val.cxfDebito, cred: val.cxfCredito, maq: Math.round((val.cxfPix + val.cxfDebito + val.cxfCredito) * 100) / 100, just: recebimentosAlterados() ? just : "" };
}
function proximaEtapa(n) {
  if (n >= 2 && !coletarGastosTela()) return;
  if (n >= 3 && !recebimentosOk()) return;
  irEtapa(n);
}

async function confirmarFechamento() {
  if (!cxfAberto) return;
  const gastos = coletarGastosTela();
  if (!gastos) return;
  const rec = recebimentosOk();
  if (!rec) return;
  const maq = rec.maq, din = rec.din;
  const v = lerMoeda($("cxfValor").value), obs = $("cxfObs").value.trim();
  if (isNaN(v) || v < 0) { aviso("Digite o valor de fechamento"); return; }
  if (v < cxfAberto.caixa.valorAbertura && obs.length < 5) { aviso("Escreva a justificativa (mínimo 5 letras)"); $("cxfObs").focus(); return; }
  const b = $("cxfConfirmar"); b.disabled = true;
  try {
    b.textContent = "Enviando…";
    const r = await api("caixaFechar", { funcionarioId: cxfAberto.fid, pin: cxfAberto.pin, valor: v, obs: obs,
      gastos: gastos, vendasMaquininha: maq, vendasDinheiro: din, recebidoPix: rec.pix, recebidoDebito: rec.deb, recebidoCredito: rec.cred, justificativaRecebimentos: rec.just });
    if (typeof caixaPdvMudou === "function") caixaPdvMudou();
    clearTimeout(cxfTimerRascunho); cxfTimerRascunho = null;
    await cxApagarRascunho(cxfAberto.caixa.id).catch(() => {});
    const cls = r.diferenca < 0 ? "dif-neg" : "dif-pos";
    modal("Caixa fechado ✔", "<p>" + esc(r.funcionario) + " • " + fmtData(r.momento) + " " + fmtHoraCurta(r.momento) + "</p>" +
      "<p>Abertura: <strong>" + moeda(r.valorAbertura) + "</strong><br>Fechamento: <strong>" + moeda(r.valorFechamento) + "</strong><br>" +
      'Diferença: <span class="' + cls + '">' + (r.diferenca >= 0 ? "+" : "") + moeda(r.diferenca) + "</span></p>" +
      (r.totalGastos !== undefined ? "<p>Gastos: <strong>" + moeda(r.totalGastos) + "</strong>" +
        (r.gastosDinheiro !== undefined ? " (dinheiro " + moeda(r.gastosDinheiro) + " • cartão " + moeda(r.gastosCartao) + ")" : "") +
        "<br>Vendas em dinheiro: <strong>" + moeda(r.vendasDinheiro) + "</strong><br>Pix: <strong>" + moeda(r.recebidoPix || 0) + "</strong> • Débito: <strong>" + moeda(r.recebidoDebito || 0) +
        "</strong> • Crédito: <strong>" + moeda(r.recebidoCredito || 0) + "</strong></p>" +
        (r.ajustado ? '<p class="dif-neg">⚠ Recebimentos alterados em relação ao PDV (' + moeda(r.vendasPdv) + ").<br>Motivo: " + esc(r.justificativaRecebimentos) + "</p>" : "") : ""),
      [{ texto: "OK", classe: "principal" }]);
    abrirCaixaFechamento();
  } catch (e) { aviso(e.message); } finally { b.disabled = false; b.textContent = "🔒 Fechar caixa"; }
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
        '<div class="linha-cx"><span>Diferença</span><span class="' + (dif < 0 ? "dif-neg" : "dif-pos") + '">' + (dif >= 0 ? "+" : "") + moeda(dif) + "</span></div>") +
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

function htmlVendasGastos(c) {
  if (c.vendasMaquininha === null && c.vendasDinheiro === null && !(c.gastos || []).length) return "";
  const gastos = (c.gastos || []).filter(g => g.gasto), nao = (c.gastos || []).filter(g => !g.gasto);
  return '<div class="bloco-vg">' +
    (c.vendasMaquininha !== null || c.vendasDinheiro !== null ? '<div class="linha-cx"><span>💳 Maquininha</span><strong>' + moeda(c.vendasMaquininha) + "</strong></div>" +
      (c.recebidoPix !== null && c.recebidoPix !== undefined ? '<div class="linha-cx t2" style="font-size:13px"><span>⚡ Pix ' + moeda(c.recebidoPix) + " • débito " + moeda(c.recebidoDebito) + " • crédito " + moeda(c.recebidoCredito) + "</span></div>" : "") +
      (c.vendasPdv !== null && c.vendasPdv !== undefined ? '<div class="linha-cx t2" style="font-size:13px"><span>🧾 Vendas no PDV: ' + moeda(c.vendasPdv) + " (dinheiro " + moeda(c.pdvDinheiro) + " • Pix " + moeda(c.pdvPix) +
        " • débito " + moeda(c.pdvDebito) + " • crédito " + moeda(c.pdvCredito) + ")</span></div>" : "") +
      (c.justificativaRecebimentos ? '<div class="alerta-caixa" style="margin:4px 0;font-size:13px">⚠ <strong>Recebimentos alterados em relação ao PDV.</strong><br>Motivo: ' + esc(c.justificativaRecebimentos) + "</div>" : "") +
      '<div class="linha-cx"><span>💵 Vendas em dinheiro</span><strong>' + moeda(c.vendasDinheiro) + "</strong></div>" : "") +
    '<div class="linha-cx"><span>💸 Gastos</span><strong class="dif-neg">' + moeda(c.totalGastos || 0) + "</strong></div>" +
    (c.gastosDinheiro !== null && c.gastosDinheiro !== undefined ? '<div class="linha-cx t2" style="font-size:13px"><span>em dinheiro ' + moeda(c.gastosDinheiro) + " • no cartão " + moeda(c.gastosCartao) + "</span></div>" : "") +
    gastos.map(g => '<div class="linha-cx t2" style="font-size:13px"><span>• ' + esc(g.categoria + (g.descricao ? " — " + g.descricao : "")) +
      (g.forma ? ' <span class="chip-mini">' + (g.forma === "Cartão" ? "💳 Cartão" : "💵 Dinheiro") + "</span>" : "") + " " +
      (g.comprovante ? String(g.comprovante).split(/\s+/).filter(Boolean).map((u, i, a) => '<a href="' + esc(u) + '" target="_blank" rel="noopener" style="color:var(--azul)">📷 ' + (a.length > 1 ? "foto " + (i + 1) : "comprovante") + "</a>").join(" ") : '<span style="color:var(--vermelho)">(sem comprovante)</span>') +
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
  inicio: { tela: "caixa", titulo: "Caixa", cor: "#1565C0", icone: "caixa", admin: false, abrir: () => {} },
  telas: [
    { tela: "caixaabrir", titulo: "Abertura de Caixa", cor: "#2E7D32", icone: "cadeadoAberto", admin: false, abrir: abrirCaixaAbertura, pai: "caixa" },
    { tela: "caixafechar", titulo: "Fechamento de Caixa", cor: "#C62828", icone: "cadeado", admin: false, abrir: abrirCaixaFechamento, pai: "caixa" },
    { tela: "caixaadmin", titulo: "Administração", cor: "#37474F", icone: "admin", admin: true, abrir: abrirCaixaAdmin, pai: "caixa" },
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
      <div class="etapas-caixa" id="cxfEtapas">
        <button data-etapa-ir="1" class="ativa"><b>1</b><span>Gastos</span></button>
        <button data-etapa-ir="2"><b>2</b><span>Recebimentos</span></button>
        <button data-etapa-ir="3"><b>3</b><span>Conferir e fechar</span></button>
      </div>
      <div data-etapa="1">
      <h3 class="secao-titulo" style="margin-top:6px">💸 Gastos do dia</h3>
      <p class="dica" style="margin-top:-4px">Marque <strong>Gasto</strong> ou <strong>Não gasto</strong> em cada item (obrigatório).</p>
      <div id="cxfGastos"></div>
      <div class="gasto-linha">
        <div class="gasto-topo"><strong>Outro gasto (opcional)</strong></div>
        <div class="campo"><input id="cxfOutroDesc" maxlength="200" placeholder="Descrição (ex.: gás, conserto)"></div>
        <div id="cxfOutroForma"><div class="afz-botoes forma-pag" style="margin:8px 0 0"><span class="t2" style="align-self:center;font-size:13px">Pago em:</span><button class="forma-btn" data-forma="Dinheiro">💵 Dinheiro</button><button class="forma-btn" data-forma="Cartão">💳 Cartão</button></div></div>
        <div class="linha"><div><input id="cxfOutroValor" inputmode="decimal" placeholder="Valor R$"></div></div>
        <div id="cxfOutroFotos"></div>
        <div class="gasto-foto" data-previa="Outro"></div>
      </div>
      <button class="btn principal largo" data-etapa-proxima="2">Próximo: Recebimentos →</button>
      </div>
      <div data-etapa="2" class="oculto">
      <h3 class="secao-titulo">💰 Recebimentos de vendas</h3>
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
      <div class="botoes-etapa"><button class="btn" data-etapa-ir="1">← Voltar</button><button class="btn principal" data-etapa-proxima="3">Próximo: Conferir →</button></div>
      </div>
      <div data-etapa="3" class="oculto">
      <h3 class="secao-titulo">🔒 Conferir e fechar</h3>
      <div id="cxfResumo" class="resumo-caixa"></div>
      <div class="campo"><label>Valor de fechamento — dinheiro no caixa (R$)</label><input id="cxfValor" inputmode="decimal" placeholder="Ex.: 980,50" style="font-size:22px;font-weight:700"></div>
      <div id="cxfAlerta" class="alerta-caixa oculto"></div>
      <div class="campo"><label id="cxfObsRotulo">Observação (opcional)</label><textarea id="cxfObs" rows="3" maxlength="500"></textarea></div>
      <button class="btn largo" id="cxfConfirmar" style="background:var(--vermelho);color:#fff">🔒 Fechar caixa</button>
      <button class="btn largo" data-etapa-ir="2" style="margin-top:8px">← Voltar</button>
      </div>
      <div class="rodape-caixa" id="cxfRodape"><span>Dinheiro esperado no caixa</span><strong id="cxfRodapeValor">R$ 0,00</strong></div>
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
  if (id === "cxfConfirmar") confirmarFechamento();
  if (id === "cxfLimpar") limparFechamento();
  if (id === "cxfEditarRec") editarRecebimentos();
  if (id === "cxfEditarVoltar") voltarValoresPdv();
  const et = e.target && e.target.closest ? e.target.closest("[data-etapa-ir],[data-etapa-proxima]") : null;
  if (et && et.closest("#cxfPasso2")) {
    if (et.dataset.etapaProxima) proximaEtapa(Number(et.dataset.etapaProxima));
    else { const n = Number(et.dataset.etapaIr); if (n <= cxfEtapa) irEtapa(n); else proximaEtapa(n); }
  }
});
document.addEventListener("input", e => {
  if (!e.target) return;
  if (e.target.id === "cxfValor") verificarDiferenca();
  if (["cxfValor", "cxfObs", "cxfOutroDesc", "cxfJustRec"].includes(e.target.id)) cxSalvarRascunho();
  if (["cxfPix", "cxfDebito", "cxfCredito", "cxfDinheiro"].includes(e.target.id)) atualizarRecebimentos();
  if (["cxfPix", "cxfDebito", "cxfCredito", "cxfDinheiro", "cxfOutroValor"].includes(e.target.id)) atualizarResumoCaixa();
});
document.addEventListener("click", e => {
  const t = e.target && e.target.closest ? e.target.closest("[data-foto],[data-anexo],[data-remover-foto]") : null;
  if (!t) return;
  if (t.dataset.foto) fotoComprovante(t.dataset.foto);
  if (t.dataset.anexo) anexarComprovante(t.dataset.anexo);
  if (t.dataset.removerFoto) {
    const cat = t.dataset.removerFoto, lista = fotosDe(cat).slice();
    lista.splice(Number(t.dataset.idx) || 0, 1); cxfFotos[cat] = lista;
    mostrarFotoGasto(cat); cxSalvarRascunhoJa();
  }
});
document.addEventListener("change", e => { if (e.target && ["cxhDe", "cxhAte", "cxhFunc", "cxhStatus"].includes(e.target.id)) carregarCaixaAdmin(); });
