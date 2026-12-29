"use strict";
// Equipamento para manutenção: informar problema (com foto e WhatsApp) e controle (administrador).

let manFoto = null, manEquip = [];

// ---------------------------------------------------------------- Informar problema
async function abrirInformarProblema() {
  manFoto = null; mostrarFotoManut();
  $("manProblema").value = "";
  try {
    manEquip = (await api("equipamentos")).equipamentos;
    $("manEquip").innerHTML = '<option value="">Escolha o equipamento</option>' + manEquip.map(e => '<option value="' + e.id + '">' + esc(e.equipamento + (e.setor ? " — " + e.setor : "")) + "</option>").join("");
    if (!manEquip.length) aviso("Nenhum equipamento cadastrado. O administrador cadastra em Manutenção → Controle.");
    await preencherSelectFuncionarios("manQuem", "Quem está informando (opcional)");
    preencherComLogin("manQuem");
  } catch (e) { aviso(e.message); }
}
function mostrarFotoManut() {
  $("manFotoPrevia").innerHTML = manFoto ? '<img class="foto-previa" src="' + manFoto + '" alt="Foto do problema"><button class="btn largo" id="manFotoRemover" style="margin-top:6px">Remover foto</button>' : "";
  $("manFotoBtn").textContent = manFoto ? "📷 Tirar outra foto" : "📷 Tirar foto do problema";
}
async function tirarFotoManut() {
  const f = await tirarFotoTraseira();
  if (f) { manFoto = f; mostrarFotoManut(); }
}
function textoManutencao(r, quem) {
  return "*🔧 PROBLEMA EM EQUIPAMENTO — " + $("nomeEmpresa").textContent + "*\n\n" +
    "Equipamento: *" + r.equipamento + "*" + (r.setor ? " (" + r.setor + ")" : "") + "\n" +
    "Problema: " + r.problema + "\n" +
    (quem ? "Informado por: " + quem + "\n" : "") +
    "Data: " + fmtData(r.momento) + " às " + fmtHoraCurta(r.momento) + "\n" +
    "Ocorrência nº " + r.id + (r.foto ? "\nFoto: " + r.foto : "");
}
async function enviarProblema() {
  const eid = Number($("manEquip").value), problema = $("manProblema").value.trim();
  if (!eid) { aviso("Escolha o equipamento"); return; }
  if (problema.length < 3) { aviso("Descreva o problema"); $("manProblema").focus(); return; }
  const sel = $("manQuem"), quem = sel.value ? sel.options[sel.selectedIndex].text : "";
  const b = $("manEnviar"); b.disabled = true; b.textContent = "Registrando…";
  try {
    const r = await api("informarProblema", { equipamentoId: eid, problema: problema, foto: manFoto, informadoPor: quem });
    const texto = textoManutencao(r, quem), foto = manFoto;
    const botoes = [{ texto: "Fechar" }];
    if (foto) botoes.push({ texto: "🖼 Foto + texto", acao: async () => { await compartilharImagemComTexto(foto, "problema_" + r.id + ".jpg", texto); return false; } });
    botoes.push({ texto: "WhatsApp", classe: "principal whats", acao: () => { enviarWhatsApp(texto); return false; } });
    modal("Problema registrado ✔", (foto ? '<img class="foto-previa" src="' + foto + '" alt="">' : "") +
      '<p style="white-space:pre-line">' + esc(texto.replace(/\*/g, "")) + "</p>" +
      '<p class="dica">Toque em <strong>WhatsApp</strong> para enviar o texto' + (foto ? " ou em <strong>Foto + texto</strong> para mandar a foto junto" : "") + ".</p>", botoes);
    manFoto = null; mostrarFotoManut(); $("manProblema").value = "";
  } catch (e) { aviso(e.message); } finally { b.disabled = false; b.textContent = "Registrar e enviar"; }
}

// ---------------------------------------------------------------- Controle: equipamentos (administrador)
let manTodos = [], manOcorr = [];
async function abrirManutEquip() {
  const ul = $("manEqLista"); ul.innerHTML = '<li class="vazio">Carregando…</li>';
  try {
    manTodos = (await api("equipamentosTodos")).equipamentos;
    manOcorr = (await api("manutencaoHistorico", {})).ocorrencias;
  } catch (e) { ul.innerHTML = '<li class="vazio">' + esc(e.message) + "</li>"; return; }
  if (!manTodos.length) { ul.innerHTML = '<li class="vazio">Nenhum equipamento cadastrado.</li>'; return; }
  ul.innerHTML = "";
  manTodos.forEach(e => {
    const n = manOcorr.filter(o => o.equipamentoId === e.id).length;
    const li = document.createElement("li"); li.className = "clicavel" + (e.ativo ? "" : " inativo");
    li.innerHTML = '<div><div class="t1">' + esc(e.equipamento) + '</div><div class="t2">' + esc([e.setor, e.ativo ? "" : "INATIVO"].filter(Boolean).join(" • ")) + "</div></div>" +
      '<span class="chip-mini">' + n + " problema(s)</span>";
    li.onclick = () => editarEquipamento(e);
    ul.appendChild(li);
  });
}
function editarEquipamento(e) {
  const v = e || { equipamento: "", setor: "", ativo: true };
  modal(e ? "Editar equipamento" : "Novo equipamento",
    '<div class="campo"><label>Equipamento</label><input id="mEqNome" maxlength="120" value="' + esc(v.equipamento) + '" placeholder="Ex.: Fritadeira elétrica 1"></div>' +
    '<div class="campo"><label>Setor / local (opcional)</label><input id="mEqSetor" maxlength="60" value="' + esc(v.setor) + '" placeholder="Ex.: Cozinha"></div>' +
    '<label class="check"><input type="checkbox" id="mEqAtivo"' + (v.ativo ? " checked" : "") + "> Ativo (aparece em Informar problema)</label>",
    [{ texto: "Cancelar" },
     { texto: "Salvar", classe: "principal", acao: async () => {
        await api("salvarEquipamento", { equipamento: { id: e ? e.id : 0, equipamento: $("mEqNome").value, setor: $("mEqSetor").value, ativo: $("mEqAtivo").checked } });
        aviso("Equipamento salvo"); abrirManutEquip();
     } }]);
}

// ---------------------------------------------------------------- Controle: histórico (administrador)
async function abrirManutHist() {
  const div = $("manHistLista"); div.innerHTML = '<p class="vazio">Carregando…</p>';
  try {
    manTodos = (await api("equipamentosTodos")).equipamentos;
    manOcorr = (await api("manutencaoHistorico", {})).ocorrencias;
  } catch (e) { div.innerHTML = '<p class="vazio">' + esc(e.message) + "</p>"; return; }
  const sel = $("manHistEquip"), atual = sel.value;
  sel.innerHTML = '<option value="0">Todos os equipamentos</option>' + manTodos.map(e => '<option value="' + e.id + '">' + esc(e.equipamento) + "</option>").join("");
  if (atual) sel.value = atual;
  mostrarManutHist();
}
function mostrarManutHist() {
  const eid = Number($("manHistEquip").value) || 0, div = $("manHistLista");
  div.innerHTML = "";
  const equipamentos = manTodos.filter(e => !eid || e.id === eid)
    .map(e => ({ e: e, oc: manOcorr.filter(o => o.equipamentoId === e.id) }))
    .sort((a, b) => b.oc.length - a.oc.length);
  if (!equipamentos.length) { div.innerHTML = '<p class="vazio">Nenhum equipamento.</p>'; return; }
  equipamentos.forEach(({ e, oc }) => {
    const dias = [...new Set(oc.map(o => o.quando.slice(0, 10)))];
    const card = document.createElement("div"); card.className = "cartao-caixa";
    card.innerHTML = '<div class="linha-cx" style="margin-top:0"><strong>' + esc(e.equipamento) + (e.setor ? ' <span class="t2">• ' + esc(e.setor) + "</span>" : "") + "</strong>" +
      '<span class="chip-mini" style="background:' + (oc.length ? "#FDECEA;color:#B71C1C" : "#E8F5E9;color:#2E7D32") + '">' + oc.length + " vez(es)</span></div>" +
      (oc.length ? '<div class="t2" style="margin-top:4px">Dias: ' + esc(dias.join(", ")) + "</div>" : '<div class="t2" style="margin-top:4px">Nenhum problema informado.</div>') +
      oc.map(o => '<div style="border-top:1px solid var(--borda);margin-top:8px;padding-top:8px;font-size:14px"><strong>' + esc(o.quando) + "</strong>" +
        (o.informadoPor ? " • " + esc(o.informadoPor) : "") + "<br>" + esc(o.problema) +
        (o.foto ? '<br><a href="' + esc(o.foto) + '" target="_blank" rel="noopener" style="color:var(--azul)">📷 Ver foto</a>' : "") + "</div>").join("");
    div.appendChild(card);
  });
}

registrarModulo({
  icones: {
    manutencao: "M22.7,19l-9.1,-9.1c0.9,-2.3 0.4,-5 -1.5,-6.9 -2,-2 -5,-2.4 -7.4,-1.3L9,6 6,9 1.6,4.7C0.4,7.1 0.9,10.1 2.9,12.1c1.9,1.9 4.6,2.4 6.9,1.5l9.1,9.1c0.4,0.4 1,0.4 1.4,0l2.3,-2.3c0.5,-0.4 0.5,-1.1 0.1,-1.4z",
    problema: "M1,21h22L12,2 1,21zM13,18h-2v-2h2v2zM13,14h-2v-4h2v4z",
  },
  inicio: { tela: "manut", titulo: "Equipamento p/ Manutenção", curto: "Manutenção", cor: "#455A64", icone: "manutencao", admin: false, abrir: () => {} },
  telas: [
    { tela: "manutinformar", titulo: "Informar Problema", cor: "#E65100", icone: "problema", admin: false, abrir: abrirInformarProblema, pai: "manut" },
    { tela: "manutcontrole", titulo: "Controle", cor: "#37474F", icone: "admin", admin: true, abrir: () => {}, pai: "manut" },
    { tela: "manutequip", titulo: "Equipamentos", cor: "#455A64", icone: "manutencao", admin: true, abrir: abrirManutEquip, pai: "manutcontrole" },
    { tela: "manuthist", titulo: "Histórico de Problemas", cor: "#546E7A", icone: "historico", admin: true, abrir: abrirManutHist, pai: "manutcontrole" },
  ],
  telasAdmin: ["manutcontrole", "manutequip", "manuthist"],
  grades: [["gradeManut", null], ["gradeManutControle", null]],
  html: `
  <section id="tela-manut" class="oculto">
    <div id="gradeManut" class="grade"></div>
    <p class="dica" style="margin-top:14px;text-align:center">O Controle pede a senha do administrador.</p>
  </section>
  <section id="tela-manutinformar" class="oculto">
    <div class="painel">
      <div class="campo"><label>Equipamento</label><select id="manEquip"></select></div>
      <div class="campo"><label>Problema atual</label><textarea id="manProblema" rows="4" maxlength="1000" placeholder="Descreva o que está acontecendo"></textarea></div>
      <button class="btn largo" id="manFotoBtn">📷 Tirar foto do problema</button>
      <div id="manFotoPrevia"></div>
      <div class="campo" style="margin-top:10px"><label>Quem está informando</label><select id="manQuem"></select></div>
      <button class="btn whats largo" id="manEnviar" style="margin-top:8px;font-size:17px;padding:15px">Registrar e enviar</button>
    </div>
  </section>
  <section id="tela-manutcontrole" class="oculto">
    <div id="gradeManutControle" class="grade"></div>
  </section>
  <section id="tela-manutequip" class="oculto">
    <button class="btn principal largo" id="manEqNovo">+ Novo equipamento</button>
    <p class="dica">Toque num equipamento para editar ou desativar.</p>
    <ul id="manEqLista" class="lista"></ul>
  </section>
  <section id="tela-manuthist" class="oculto">
    <div class="painel"><label>Equipamento</label><select id="manHistEquip"></select></div>
    <div id="manHistLista"></div>
  </section>`,
});
GRADES_EXTRAS[GRADES_EXTRAS.length - 2][1] = TELAS.filter(t => t.pai === "manut");
GRADES_EXTRAS[GRADES_EXTRAS.length - 1][1] = TELAS.filter(t => t.pai === "manutcontrole");

document.addEventListener("click", e => {
  const id = e.target && e.target.id;
  if (id === "manFotoBtn") tirarFotoManut();
  if (id === "manFotoRemover") { manFoto = null; mostrarFotoManut(); }
  if (id === "manEnviar") enviarProblema();
  if (id === "manEqNovo") editarEquipamento(null);
});
document.addEventListener("change", e => { if (e.target && e.target.id === "manHistEquip") mostrarManutHist(); });
