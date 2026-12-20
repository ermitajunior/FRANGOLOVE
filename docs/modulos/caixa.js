"use strict";
// Caixa: abertura e fechamento por funcionário (funcionário + senha do Ponto) e administração com histórico.

// ---------------------------------------------------------------- Abertura
async function abrirCaixaAbertura() {
  $("cxaValor").value = ""; $("cxaObs").value = ""; $("cxaPin").value = "";
  try { await preencherSelectFuncionarios("cxaFunc"); } catch (e) { aviso(e.message); }
}
async function confirmarAbertura() {
  const fid = Number($("cxaFunc").value), pin = $("cxaPin").value.trim(), valor = lerMoeda($("cxaValor").value);
  if (!fid) { aviso("Escolha o funcionário"); return; }
  if (!/^\d{4,11}$/.test(pin)) { aviso("Digite a senha (código de entrada do Ponto)"); return; }
  if (isNaN(valor) || valor < 0) { aviso("Digite o valor de abertura"); return; }
  const b = $("cxaConfirmar"); b.disabled = true;
  try {
    const r = await api("caixaAbrir", { funcionarioId: fid, pin: pin, valor: valor, obs: $("cxaObs").value.trim() });
    $("cxaPin").value = "";
    modal("Caixa aberto ✔", '<p class="valor-grande">' + moeda(r.valor) + "</p><p>" + esc(r.funcionario) + "<br>" + fmtData(r.momento) + " às " + fmtHoraCurta(r.momento) + "</p>",
      [{ texto: "OK", classe: "principal" }]);
    $("cxaValor").value = ""; $("cxaObs").value = ""; $("cxaFunc").value = "";
  } catch (e) { aviso(e.message); } finally { b.disabled = false; }
}

// ---------------------------------------------------------------- Fechamento
let cxfAberto = null;
async function abrirCaixaFechamento() {
  cxfAberto = null;
  $("cxfPasso2").classList.add("oculto"); $("cxfPasso1").classList.remove("oculto");
  $("cxfPin").value = ""; $("cxfValor").value = ""; $("cxfObs").value = "";
  try { await preencherSelectFuncionarios("cxfFunc"); } catch (e) { aviso(e.message); }
}
async function buscarCaixaAberto() {
  const fid = Number($("cxfFunc").value), pin = $("cxfPin").value.trim();
  if (!fid) { aviso("Escolha o funcionário"); return; }
  if (!/^\d{4,11}$/.test(pin)) { aviso("Digite a senha (código de entrada do Ponto)"); return; }
  try {
    const r = await api("caixaAberto", { funcionarioId: fid, pin: pin });
    if (!r.caixa) { aviso("Não há caixa aberto para " + r.funcionario); return; }
    cxfAberto = { fid: fid, pin: pin, caixa: r.caixa, funcionario: r.funcionario };
    $("cxfInfo").innerHTML = "<strong>" + esc(r.funcionario) + "</strong><br>Aberto em " + esc(r.caixa.abertura) +
      '<br>Valor de abertura: <span class="valor-grande" style="font-size:22px">' + moeda(r.caixa.valorAbertura) + "</span>" +
      (r.caixa.obsAbertura ? '<br><span class="t2">Obs.: ' + esc(r.caixa.obsAbertura) + "</span>" : "");
    $("cxfPasso1").classList.add("oculto"); $("cxfPasso2").classList.remove("oculto");
    verificarDiferenca();
    $("cxfValor").focus();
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
async function confirmarFechamento() {
  if (!cxfAberto) return;
  const v = lerMoeda($("cxfValor").value), obs = $("cxfObs").value.trim();
  if (isNaN(v) || v < 0) { aviso("Digite o valor de fechamento"); return; }
  if (v < cxfAberto.caixa.valorAbertura && obs.length < 5) { aviso("Escreva a justificativa (mínimo 5 letras)"); $("cxfObs").focus(); return; }
  const b = $("cxfConfirmar"); b.disabled = true;
  try {
    const r = await api("caixaFechar", { funcionarioId: cxfAberto.fid, pin: cxfAberto.pin, valor: v, obs: obs });
    const cls = r.diferenca < 0 ? "dif-neg" : "dif-pos";
    modal("Caixa fechado ✔", "<p>" + esc(r.funcionario) + " • " + fmtData(r.momento) + " " + fmtHoraCurta(r.momento) + "</p>" +
      "<p>Abertura: <strong>" + moeda(r.valorAbertura) + "</strong><br>Fechamento: <strong>" + moeda(r.valorFechamento) + "</strong><br>" +
      'Diferença: <span class="' + cls + '">' + (r.diferenca >= 0 ? "+" : "") + moeda(r.diferenca) + "</span></p>",
      [{ texto: "OK", classe: "principal" }]);
    abrirCaixaFechamento();
  } catch (e) { aviso(e.message); } finally { b.disabled = false; }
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
async function carregarCaixaAdmin() {
  const div = $("cxhLista"); div.innerHTML = '<p class="vazio">Carregando…</p>';
  const a = inputParaData($("cxhDe").value), b = inputParaData($("cxhAte").value);
  let caixas;
  try {
    caixas = (await api("caixaHistorico", { inicio: a.getTime(), fim: new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1).getTime() - 1,
      funcionarioId: Number($("cxhFunc").value) || 0 })).caixas;
  } catch (e) { div.innerHTML = '<p class="vazio">' + esc(e.message) + "</p>"; return; }
  if (!caixas.length) { div.innerHTML = '<p class="vazio">Nenhum caixa no período.</p>'; $("cxhResumo").textContent = ""; return; }
  const fechados = caixas.filter(c => c.status === "Fechado");
  const difTotal = fechados.reduce((s, c) => s + (c.valorFechamento - c.valorAbertura), 0);
  const negativos = fechados.filter(c => c.valorFechamento < c.valorAbertura).length;
  $("cxhResumo").innerHTML = caixas.length + " caixa(s) • " + (caixas.length - fechados.length) + " aberto(s) • diferença total: <span class=\"" +
    (difTotal < 0 ? "dif-neg" : "dif-pos") + "\">" + (difTotal >= 0 ? "+" : "") + moeda(difTotal) + "</span>" + (negativos ? " • ⚠ " + negativos + " com valor menor" : "");
  div.innerHTML = "";
  caixas.forEach(c => {
    const d = document.createElement("div"); d.className = "cartao-caixa";
    const aberto = c.status === "Aberto", dif = aberto ? null : c.valorFechamento - c.valorAbertura;
    d.innerHTML = '<div class="linha-cx" style="margin-top:0"><strong>' + esc(c.funcionario) + "</strong>" +
      (aberto ? '<span class="etiqueta entrada">ABERTO</span>' : '<span class="' + (dif < 0 ? "dif-neg" : "dif-pos") + '">' + (dif >= 0 ? "+" : "") + moeda(dif) + "</span>") + "</div>" +
      '<div class="linha-cx"><span>🔓 Abertura: ' + esc(c.abertura) + "</span><strong>" + moeda(c.valorAbertura) + "</strong></div>" +
      (c.obsAbertura ? '<div class="obs">Obs. abertura: ' + esc(c.obsAbertura) + "</div>" : "") +
      (aberto ? "" : '<div class="linha-cx"><span>🔒 Fechamento: ' + esc(c.fechamento) + "</span><strong>" + moeda(c.valorFechamento) + "</strong></div>") +
      (c.obsFechamento ? '<div class="obs">' + (dif !== null && dif < 0 ? "Justificativa: " : "Obs. fechamento: ") + esc(c.obsFechamento) + "</div>" : "");
    div.appendChild(d);
  });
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
      <button class="btn principal largo" id="cxfBuscar">Continuar</button>
    </div>
    <div class="painel oculto" id="cxfPasso2">
      <p id="cxfInfo" style="margin-top:0;line-height:1.6"></p>
      <div class="campo"><label>Valor de fechamento (R$)</label><input id="cxfValor" inputmode="decimal" placeholder="Ex.: 980,50" style="font-size:22px;font-weight:700"></div>
      <div id="cxfAlerta" class="alerta-caixa oculto"></div>
      <div class="campo"><label id="cxfObsRotulo">Observação (opcional)</label><textarea id="cxfObs" rows="3" maxlength="500"></textarea></div>
      <button class="btn largo" id="cxfConfirmar" style="background:var(--vermelho);color:#fff">🔒 Fechar caixa</button>
    </div>
  </section>
  <section id="tela-caixaadmin" class="oculto">
    <div class="painel"><div class="linha">
      <div><label>De</label><input type="date" id="cxhDe"></div><div><label>Até</label><input type="date" id="cxhAte"></div>
      <div><label>Funcionário</label><select id="cxhFunc"></select></div>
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
});
document.addEventListener("input", e => { if (e.target && e.target.id === "cxfValor") verificarDiferenca(); });
document.addEventListener("change", e => { if (e.target && ["cxhDe", "cxhAte", "cxhFunc"].includes(e.target.id)) carregarCaixaAdmin(); });
