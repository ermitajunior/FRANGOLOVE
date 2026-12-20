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
      (c.conferido ? '<div class="linha-cx" style="color:var(--verde)"><span>✔ Conferido em ' + esc(c.conferidoEm) + "</span><strong>" + moeda(c.valorConferido) + "</strong></div>" +
        (c.valorConferido !== c.valorFechamento ? '<div class="obs" style="color:var(--vermelho)">Diferença na conferência: ' + moeda(c.valorConferido - c.valorFechamento) + "</div>" : "") +
        (c.obsConferencia ? '<div class="obs">Obs. conferência: ' + esc(c.obsConferencia) + "</div>" : "") : "") +
      (c.correcoes ? '<div class="obs" style="white-space:pre-line">✏ Correções:\n' + esc(c.correcoes) + "</div>" : "") +
      '<div class="barra-acoes" style="margin-bottom:0">' +
      (aberto ? '<button class="btn" data-acao="fechar" style="background:var(--vermelho);color:#fff">🔒 Fechar caixa</button>' : "") +
      '<button class="btn" data-acao="corrigir">✏ Corrigir valores</button>' +
      (aberto ? "" : '<button class="btn principal" data-acao="conferir">' + (c.conferido ? "✔ Conferir de novo" : "✔ Conferir (check)") + "</button>") + "</div>";
    d.querySelector('[data-acao="corrigir"]').onclick = () => corrigirCaixa(c);
    const bc = d.querySelector('[data-acao="conferir"]'); if (bc) bc.onclick = () => conferirCaixa(c);
    const bf = d.querySelector('[data-acao="fechar"]'); if (bf) bf.onclick = () => fecharCaixaAdmin(c);
    div.appendChild(d);
  });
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
});
document.addEventListener("input", e => { if (e.target && e.target.id === "cxfValor") verificarDiferenca(); });
document.addEventListener("change", e => { if (e.target && ["cxhDe", "cxhAte", "cxhFunc", "cxhStatus"].includes(e.target.id)) carregarCaixaAdmin(); });
