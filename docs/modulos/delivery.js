"use strict";
// Delivery: taxas de entrega (transcritas da tabela "Entrega Aqui — Taxa de entrega Cacoal Shopping")

const TAXAS_DELIVERY = [
  ["Aeroporto de Cacoal", 40], ["Alpha Parque", 9], ["Alpha Ville", 9], ["Alto Boa Vista 1", 12], ["Alto Boa Vista 2", 12],
  ["Balneário Arco Íris", 10], ["Bandeirantes", 11], ["Briza da Mata", 9], ["Brizon", 12], ["Buritis", 14],
  ["Cabana do Peixe", 18], ["Cacoal Shopping", 7], ["Casa 01", 18], ["Centro", 8], ["Cidade Verde", 13],
  ["Colina Park", 15], ["Conjunto Halley", 12], ["Coopercal", 13], ["Eldorado", 8], ["Embratel", 8],
  ["Floresta", 8], ["Forró da Seis", 25], ["Frigocal", 25], ["Green Ville", 14], ["Habitar Brasil I e II", 13],
  ["Hospital Heuro", 8], ["Hospital Regional", 12], ["Inca", 8], ["Industrial", 10], ["JBS Indústria", 25],
  ["Jardim Clodoaldo", 9], ["Jardim Europa", 13], ["Jardim Itália I e II", 13], ["Jardim Limoeiro", 13], ["Jardim Paulista", 13],
  ["Jardim Saúde", 8], ["Jardim Vitória", 14], ["Jardim São Pedro I e II", 12], ["Josino Brito", 12], ["Lavrama", 15],
  ["Liberdade", 9], ["Loteamento Vienna", 8], ["Morada do Bosque", 12], ["Morada do Sol", 12], ["Morada Digna", 14],
  ["Nova Esperança", 12], ["Novo Cacoal", 10], ["Novo Horizonte", 9], ["Óleo Plan Indústria", 35], ["Paineiras", 13],
  ["Parque Alvorada", 12], ["Parque de Exposições", 18], ["Parque Fortaleza", 11], ["Parque Industrial", 14], ["Parque dos Lagos", 15],
  ["Parque Universitário", 9], ["Piarara Indústria", 15], ["Planalto", 18], ["Princesa Isabel", 8], ["Projeto Mutirão", 13],
  ["Prosperidade", 14], ["Residencial Araçá", 12], ["Residencial Machado", 13], ["Residencial Parque dos Ipês", 9], ["Reserva do Bosque", 9],
  ["Riozinho", 30], ["Santa Clara", 11], ["Santo Antônio", 9], ["São Marcos", 13], ["Selva Parque", 35],
  ["Sete de Setembro", 11], ["Setor Industrial", 15], ["Sítio das Abelhas", 12], ["Sociedade Bela Vista", 13], ["Teixeirão", 8],
  ["UNIR", 13], ["Vale Verde", 9], ["Village do Sol 1", 10], ["Village do Sol 2", 9], ["Village do Sol 3", 11],
  ["Vila Romana", 12], ["Vila Verde I e II", 14], ["Vila Verde III e IV", 14], ["Vila Flora", 10], ["Vista Alegre", 12],
].sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));

const semAcento = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
let deliverySelecionado = null;

function abrirDelivery() {
  $("delBusca").value = "";
  deliverySelecionado = null;
  mostrarTaxa();
  listarTaxas();
}
function listarTaxas() {
  const termo = semAcento($("delBusca").value.trim());
  const ul = $("delLista"); ul.innerHTML = "";
  const lista = TAXAS_DELIVERY.filter(t => !termo || semAcento(t[0]).includes(termo));
  if (!lista.length) { ul.innerHTML = '<li class="vazio">Nenhuma localidade encontrada.</li>'; return; }
  lista.forEach(t => {
    const li = document.createElement("li");
    li.className = deliverySelecionado && deliverySelecionado[0] === t[0] ? "sel" : "";
    li.innerHTML = '<div class="t1">' + esc(t[0]) + '</div><div class="preco">' + moeda(t[1]) + "</div>";
    li.onclick = () => { deliverySelecionado = t; mostrarTaxa(); listarTaxas(); window.scrollTo({ top: 0, behavior: "smooth" }); };
    ul.appendChild(li);
  });
}
function mostrarTaxa() {
  const caixa = $("delTaxa");
  if (!deliverySelecionado) {
    caixa.innerHTML = '<div class="local">Escolha a localidade</div><div class="dica-taxa">Digite o bairro ou toque na lista abaixo.</div>';
    return;
  }
  caixa.innerHTML = '<div class="local">' + esc(deliverySelecionado[0]) + '</div><div class="valor">' + moeda(deliverySelecionado[1]) +
    '</div><div class="dica-taxa">Taxa de entrega</div>';
}

// ---------------------------------------------------------------- Acerto com motoboys
let acDados = null;
const taxaDoBairro = b => { const t = TAXAS_DELIVERY.find(x => x[0] === b); return t ? t[1] : 0; };
function guardarMotoboys(l) { try { localStorage.setItem("motoboys", JSON.stringify(l || [])); } catch (e) {} }
function motoboysGuardados() { try { return JSON.parse(localStorage.getItem("motoboys") || "null") || [{ nome: "Samuel", telefone: "5569984722093" }, { nome: "Igor", telefone: "5569993958828" }]; } catch (e) { return []; } }
function hojeInput() { return diaChave(agoraCerta()); }
/** Nomes sugeridos ao digitar o motoboy: os cadastrados + os já digitados neste aparelho. */
const DIAS_RECENTE = 7, MAX_BOTOES_MOTO = 6;
/** Uso recente: { nome minúsculo: [Nome, último uso em ms] } (deste aparelho + o que vem da planilha). */
function usoMotoboys() { try { return JSON.parse(localStorage.getItem("motoboys_uso") || "{}"); } catch (e) { return {}; } }
function guardarRecentes(lista) {   // nomes da planilha (entregas dos últimos 7 dias, mais recente primeiro)
  try { localStorage.setItem("motoboys_recentes_srv", JSON.stringify(lista || [])); } catch (e) {}
}
/** Só quem trabalhou nos últimos 7 dias, no máximo 6, do mais recente para o mais antigo. */
function nomesMotoboys() {
  let srv = []; try { srv = JSON.parse(localStorage.getItem("motoboys_recentes_srv") || "[]"); } catch (e) {}
  const u = usoMotoboys(), limite = Date.now() - DIAS_RECENTE * 864e5;
  const locais = Object.keys(u).map(k => u[k]).filter(x => x[1] >= limite).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const vistos = new Set(), out = [];
  locais.concat(srv).forEach(n => { const k = String(n).toLowerCase(); if (n && !vistos.has(k)) { vistos.add(k); out.push(n); } });
  return out.slice(0, MAX_BOTOES_MOTO);
}
function lembrarMotoboy(nome) {
  nome = String(nome || "").trim(); if (!nome) return;
  const u = usoMotoboys(); u[nome.toLowerCase()] = [nome, Date.now()];
  try { localStorage.setItem("motoboys_uso", JSON.stringify(u)); } catch (e) {}
}
function preencherListaMotoboys() { /* sugestões agora são botões (htmlChipsMotoboys) */ }
/** Botões com os motoboys já usados: um toque preenche nome e telefone (a lista do Android ficava transparente). */
function htmlChipsMotoboys(idNome, idTel) {
  const nomes = nomesMotoboys();
  if (!nomes.length) return "";
  return '<div class="moto-chips">' + nomes.map(n => '<button type="button" class="chip-moto" data-moto-nome="' + esc(n) + '" data-alvo="' + idNome + '" data-alvo-tel="' + idTel + '">🛵 ' + esc(n) + "</button>").join("") + "</div>";
}
document.addEventListener("click", e => {
  const c = e.target && e.target.closest ? e.target.closest(".chip-moto") : null; if (!c) return;
  e.preventDefault();
  const n = $(c.dataset.alvo), t = $(c.dataset.alvoTel); if (!n) return;
  n.value = c.dataset.motoNome; if (t) t.value = fmtTel(telefoneDe(c.dataset.motoNome)) || t.value;
  n.dispatchEvent(new Event("change", { bubbles: true }));
  c.parentNode.querySelectorAll(".chip-moto").forEach(x => x.classList.toggle("ativo", x === c));
});
function telefoneDe(nome) {
  const n = String(nome || "").trim().toLowerCase(); if (!n) return "";
  let mapa = {}; try { mapa = JSON.parse(localStorage.getItem("motoboys_tel") || "{}"); } catch (e) {}
  const m = motoboysGuardados().find(x => x.nome.toLowerCase() === n);
  return mapa[n] || (m && m.telefone) || "";
}
function lembrarTelefone(nome, tel) {
  const n = String(nome || "").trim().toLowerCase(); if (!n || !soDigitos(tel)) return;
  try { const mapa = JSON.parse(localStorage.getItem("motoboys_tel") || "{}"); mapa[n] = soDigitos(tel); localStorage.setItem("motoboys_tel", JSON.stringify(mapa)); } catch (e) {}
}
/** Nome e telefone do motoboy: os dois juntos (telefone obrigatório) ou os dois em branco (definir depois). */
function conferirMotoboy(nome, tel) {
  nome = normNome(nome); const d = soDigitos(tel);
  if (!nome && !d) return { nome: "", telefone: "" };
  if (!nome) throw new Error("Digite o nome do motoboy");
  if (d.length < 10) throw new Error("Digite o telefone do motoboy com DDD (obrigatório)");
  lembrarMotoboy(nome); lembrarTelefone(nome, d);
  return { nome: nome, telefone: d };
}
function fmtTel(t) {
  let d = soDigitos(t); if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  return d.length === 11 ? "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7) : d.length === 10 ? "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6) : d;
}
const normNome = n => { n = String(n || "").trim().replace(/\s+/g, " "); return n ? n.charAt(0).toUpperCase() + n.slice(1) : ""; };
async function abrirAcerto() {
  $("acMotoboys").classList.toggle("oculto", !ehAdminLogado());
  if (!ehAdminLogado()) {
    $("acTrava").classList.add("oculto"); $("acConteudo").classList.add("oculto");
    let aberto = false;
    try { const r = await api("meuCaixa", { pin: LOGIN.token }); aberto = !!r.caixa; } catch (e) { aviso(e.message); }
    if (!aberto) {
      $("acTrava").classList.remove("oculto");
      $("acTrava").innerHTML = '<div class="pdv-bloq-icone">🔒</div><h3>Abra o seu caixa</h3><p>A solicitação de motoboy só funciona com o caixa aberto, porque o pagamento sai da gaveta e entra no fechamento.</p>' +
        '<button class="btn principal largo" id="acIrVender">💰 Ir para Vender e abrir o caixa</button>';
      return;
    }
  }
  $("acTrava").classList.add("oculto"); $("acConteudo").classList.remove("oculto");
  carregarAcerto();
}
async function carregarAcerto() {
  const div = $("acLista"); div.innerHTML = '<p class="vazio">Carregando…</p>';
  try { acDados = await api("entregasDia", { dia: hojeInput(), pin: LOGIN.token }); guardarMotoboys(acDados.motoboys); guardarRecentes(acDados.recentes); }
  catch (e) { div.innerHTML = '<p class="vazio">' + esc(e.message) + "</p>"; return; }
  const p = acDados.pendentes, r = acDados.resumo, hoje = acDados.dia;
  $("acResumo").innerHTML = '<div class="pc-cards"><div class="pc-card saiu"><span>⏳ A pagar</span><strong>' + moeda(p.total) + "</strong><small>" + p.qtd + " entrega(s)</small></div>" +
    '<div class="pc-card entrou"><span>✅ Pago hoje</span><strong>' + moeda(r.pago) + "</strong><small>já está no caixa</small></div></div>";
  if (!p.qtd) { div.innerHTML = '<p class="vazio">✔ Nenhum motoboy a pagar.</p>'; return; }
  preencherListaMotoboys();
  const linha = e => '<div class="ac-entrega"><div><strong>' + (diaChave(e.momento) !== hoje ? esc(e.data.slice(0, 5)) + " " : "") + esc(e.hora) + "</strong> " + (e.pedido ? "• nº " + esc(numPed(e.pedido)) + " " : "") + "• " + esc(e.bairro) +
    (e.origem === "Manual" ? ' <span class="chip-mini">manual</span>' : "") + (e.obs ? '<br><small class="t2">' + esc(e.obs) + "</small>" : "") + "</div>" +
    "<div><strong>" + moeda(e.taxa) + '</strong> <button class="btn-x" data-ac-excluir="' + e.id + '" title="Excluir entrega" aria-label="Excluir entrega">🗑</button></div></div>';
  div.innerHTML = p.porMotoboy.map(m => {
    const sem = m.nome === "(sem motoboy)";
    return '<div class="ac-moto' + (sem ? " sem" : "") + '"><div class="ac-moto-topo"><h3>' + (sem ? "❓ Sem motoboy definido" : "🛵 " + esc(m.nome)) + "</h3><span>" + m.qtd + " entrega(s)</span></div>" +
      m.entregas.map(e => linha(e) + (sem ? '<div class="ac-atribuir cupom-linha"><input id="acAtr' + e.id + '" data-ac-nome="' + e.id + '" maxlength="40" autocomplete="off" placeholder="Quem entregou?"><input id="acTel' + e.id + '" type="tel" inputmode="tel" maxlength="20" placeholder="Telefone" style="max-width:140px"><button class="btn" data-ac-atribuir="' + e.id + '">OK</button></div>' + htmlChipsMotoboys("acAtr" + e.id, "acTel" + e.id) : "")).join("") +
      '<div class="linha-cx" style="margin-top:6px"><strong>A pagar</strong><strong class="dif-neg">' + moeda(m.total) + "</strong></div>" +
      (sem ? "" : '<div class="barra-acoes" style="margin-bottom:0"><button class="btn principal" data-ac-pagar="' + esc(m.nome) + '">💵 Pagar ' + moeda(m.total) + '</button><button class="btn" data-ac-whats="' + esc(m.nome) + '">📲 Extrato</button></div>') + "</div>";
  }).join("");
}
function lancarEntrega() {
  preencherListaMotoboys();
  modal("Lançar entrega",
    '<div class="linha"><div><label for="mAcMoto">Motoboy</label><input id="mAcMoto" maxlength="40" autocomplete="off" placeholder="Nome"></div>' +
    '<div><label for="mAcTel">Telefone (obrigatório)</label><input id="mAcTel" type="tel" inputmode="tel" maxlength="20" placeholder="(69) 99999-9999"></div></div>' + htmlChipsMotoboys("mAcMoto", "mAcTel") +
    '<p class="dica" style="margin-top:-4px">Deixe nome e telefone em branco para definir o motoboy depois.</p>' +
    '<div class="campo"><label for="mAcBairro">Bairro / local</label><select id="mAcBairro"><option value="">Escolha</option>' + TAXAS_DELIVERY.map(t => '<option value="' + esc(t[0]) + '">' + esc(t[0]) + " — " + moeda(t[1]) + "</option>").join("") + "</select></div>" +
    '<div class="linha"><div><label for="mAcTaxa">Taxa (R$)</label><input id="mAcTaxa" inputmode="decimal" placeholder="0,00"></div><div><label for="mAcPed">Pedido nº (opcional)</label><input id="mAcPed" inputmode="numeric" maxlength="10"></div></div>' +
    '<div class="campo"><label for="mAcObs">Observação (opcional)</label><input id="mAcObs" maxlength="200" placeholder="Ex.: pedido do iFood"></div>' +
    '<label>Taxa do motoboy</label><div class="afz-botoes" id="mAcPag"><button class="forma-btn" data-forma="sim">✅ Pago na hora</button><button class="forma-btn" data-forma="nao">⏳ Fica a pagar</button></div>',
    [{ texto: "Cancelar" }, { texto: "Salvar entrega", classe: "principal", acao: async () => {
      const taxa = lerMoeda($("mAcTaxa").value);
      if (!$("mAcBairro").value) throw new Error("Escolha o bairro / local");
      if (isNaN(taxa) || taxa <= 0) throw new Error("Informe a taxa");
      const pg = $("mAcPag").querySelector(".ativo");
      if (!pg) throw new Error("Informe se a taxa foi paga na hora ou fica a pagar");
      const mb = conferirMotoboy($("mAcMoto").value, $("mAcTel").value);
      await api("salvarEntrega", { pin: LOGIN.token, entrega: { motoboy: mb.nome, telefone: mb.telefone, bairro: $("mAcBairro").value, taxa: taxa, pedido: $("mAcPed").value.trim(), obs: $("mAcObs").value.trim(), pagoNaHora: pg.dataset.forma === "sim" } });
      aviso(pg.dataset.forma === "sim" ? "Entrega paga na hora ✔ (lançada no caixa)" : "Entrega lançada — fica a pagar"); carregarAcerto();
    } }]);
  $("mAcPag").querySelectorAll(".forma-btn").forEach(b2 => b2.onclick = () => $("mAcPag").querySelectorAll(".forma-btn").forEach(x => x.classList.toggle("ativo", x === b2)));
  $("mAcMoto").onchange = () => { const t = telefoneDe($("mAcMoto").value); if (t && !$("mAcTel").value) $("mAcTel").value = fmtTel(t); };
  $("mAcBairro").onchange = () => { const t = taxaDoBairro($("mAcBairro").value); $("mAcTaxa").value = t ? String(t.toFixed(2)).replace(".", ",") : ""; };
}
function pagarMotoboy(nome) {
  const g = acDados.pendentes.porMotoboy.find(m => m.nome === nome) || { entregas: [] }, pend = g.entregas, tot = pend.reduce((t, e) => t + e.taxa, 0);
  modal("Pagar " + nome + "?",
    "<p><strong>" + pend.length + " entrega(s) — " + moeda(tot) + "</strong></p>" + '<ul class="lista">' + pend.map(e => "<li><span>" + esc(e.hora) + " • " + esc(e.bairro) + "</span><strong>" + moeda(e.taxa) + "</strong></li>").join("") + "</ul>" +
    '<label>Pago com</label><div class="afz-botoes" id="mAcForma"><button class="forma-btn ativo" data-forma="Dinheiro">💵 Dinheiro da gaveta</button><button class="forma-btn" data-forma="Pix">⚡ Pix</button></div>' +
    '<p class="dica">O valor entra como gasto <strong>"Taxa de motoboy"</strong> no seu caixa e aparece no fechamento.</p>',
    [{ texto: "Cancelar" }, { texto: "💵 Confirmar pagamento", classe: "principal", acao: async () => {
      const forma = $("mAcForma").querySelector(".ativo").dataset.forma;
      const r = await api("pagarMotoboy", { pin: LOGIN.token, funcionarioId: LOGIN.id, motoboy: nome, dia: acDados.dia, forma: forma });
      aviso(nome + ": " + moeda(r.total) + " pago ✔" + (r.gastoId ? " (lançado no caixa)" : ""));
      if (typeof caixaPdvMudou === "function") caixaPdvMudou();
      carregarAcerto();
      setTimeout(() => modal("Enviar extrato?", "<p>Mandar para " + esc(nome) + " o extrato das entregas pagas pelo WhatsApp?</p>",
        [{ texto: "Não" }, { texto: "📲 Enviar", classe: "principal", acao: () => { enviarExtratoMotoboy(nome, r.entregas, r.total, forma); } }]), 400);
    } }]);
  $("mAcForma").querySelectorAll(".forma-btn").forEach(b => b.onclick = () => $("mAcForma").querySelectorAll(".forma-btn").forEach(x => x.classList.toggle("ativo", x === b)));
}
function enviarExtratoMotoboy(nome, lista, total, forma) {
  const m = (acDados ? acDados.motoboys : motoboysGuardados()).find(x => x.nome === nome) || {};
  lista = lista || ((acDados.pendentes.porMotoboy.find(x => x.nome === nome) || {}).entregas || []);
  total = total !== undefined ? total : lista.reduce((t, e) => t + e.taxa, 0);
  const txt = "*🛵 " + $("nomeEmpresa").textContent + " — Entregas de " + nome + "*\n" + diaExibir(acDados ? acDados.dia : hojeInput()) + "\n\n" +
    lista.map(e => e.data.slice(0, 5) + " " + e.hora + (e.pedido ? " • nº " + numPed(e.pedido) : "") + " • " + e.bairro + " — " + moeda(e.taxa)).join("\n") +
    "\n\n*Total: " + moeda(total) + "*" + (forma ? " (pago no " + (forma === "Pix" ? "Pix" : "dinheiro") + ")" : "");
  enviarWhatsApp(txt, (lista.find(e => e.telefone) || {}).telefone || m.telefone || telefoneDe(nome) || "");
}
function excluirEntrega(id) {
  const e = [].concat(...acDados.pendentes.porMotoboy.map(m => m.entregas)).find(x => x.id === id); if (!e) return;
  modal("Excluir entrega?", "<p>" + esc(e.hora) + " • " + esc(e.bairro) + " • " + moeda(e.taxa) + (e.motoboy ? " • " + esc(e.motoboy) : "") + "</p>" +
    '<div class="campo"><label for="mAcExc">Motivo (obrigatório)</label><input id="mAcExc" maxlength="150" placeholder="Ex.: lançada em duplicidade"></div>',
    [{ texto: "Cancelar" }, { texto: "🗑 Excluir", classe: "perigo", acao: async () => {
      if ($("mAcExc").value.trim().length < 5) throw new Error("Escreva o motivo (mínimo 5 letras)");
      await api("excluirEntrega", { pin: LOGIN.token, id: id, motivo: $("mAcExc").value.trim() }); aviso("Entrega excluída"); carregarAcerto();
    } }]);
}
function editarMotoboys() {
  const l = (acDados ? acDados.motoboys : motoboysGuardados()).slice();
  const desenhar = () => $("mMotoLista").innerHTML = l.map((m, i) => '<div class="linha" style="align-items:end"><div><label>Nome</label><input data-mm-nome="' + i + '" value="' + esc(m.nome) + '"></div>' +
    '<div><label>WhatsApp (com DDD)</label><input data-mm-tel="' + i + '" inputmode="numeric" value="' + esc(m.telefone || "") + '"></div><button class="btn-x" data-mm-rem="' + i + '" aria-label="Remover">🗑</button></div>').join("");
  modal("Motoboys", '<div id="mMotoLista"></div><button class="btn largo" id="mMotoNovo" style="margin-top:8px">+ Adicionar motoboy</button>',
    [{ texto: "Cancelar" }, { texto: "Salvar", classe: "principal", acao: async () => {
      document.querySelectorAll("[data-mm-nome]").forEach(i => { l[Number(i.dataset.mmNome)].nome = i.value.trim(); });
      document.querySelectorAll("[data-mm-tel]").forEach(i => { l[Number(i.dataset.mmTel)].telefone = i.value.replace(/\D/g, ""); });
      const r = await api("salvarMotoboys", { motoboys: l.filter(m => m.nome) }); guardarMotoboys(r.motoboys); aviso("Motoboys salvos ✔"); carregarAcerto();
    } }]);
  desenhar();
  $("mMotoNovo").onclick = () => { document.querySelectorAll("[data-mm-nome]").forEach(i => { l[Number(i.dataset.mmNome)].nome = i.value; }); l.push({ nome: "", telefone: "" }); desenhar(); };
  $("mMotoLista").onclick = e => { const b = e.target.closest("[data-mm-rem]"); if (b) { l.splice(Number(b.dataset.mmRem), 1); desenhar(); } };
}
document.addEventListener("click", e => {
  const t = e.target && e.target.closest ? e.target.closest("[data-ac-pagar],[data-ac-whats],[data-ac-excluir],[data-ac-atribuir],#acNova,#acMotoboys,#acIrVender") : null; if (!t) return;
  if (t.id === "acIrVender") location.hash = "pdv";
  else if (t.id === "acNova") lancarEntrega();
  else if (t.id === "acMotoboys") editarMotoboys();
  else if (t.dataset.acPagar) pagarMotoboy(t.dataset.acPagar);
  else if (t.dataset.acWhats) enviarExtratoMotoboy(t.dataset.acWhats);
  else if (t.dataset.acExcluir) excluirEntrega(Number(t.dataset.acExcluir));
  else if (t.dataset.acAtribuir) atribuirMotoboy(Number(t.dataset.acAtribuir));
});
async function atribuirMotoboy(id) {
  let mb;
  try { mb = conferirMotoboy($("acAtr" + id).value, $("acTel" + id).value); } catch (x) { aviso(x.message); return; }
  if (!mb.nome) { aviso("Digite o nome e o telefone de quem entregou"); $("acAtr" + id).focus(); return; }
  try { await api("atribuirEntrega", { pin: LOGIN.token, id: id, motoboy: mb.nome, telefone: mb.telefone }); aviso("Motoboy definido ✔"); } catch (x) { aviso(x.message); }
  carregarAcerto();
}
document.addEventListener("change", e => { const n = e.target && e.target.dataset && e.target.dataset.acNome; if (n) { const t = telefoneDe(e.target.value); const c = $("acTel" + n); if (t && c && !c.value) c.value = fmtTel(t); } });
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target && /^acAtr\d+$/.test(e.target.id)) { e.preventDefault(); atribuirMotoboy(Number(e.target.id.slice(5))); } });

// ---------------------------------------------------------------- Histórico de corridas
let corDados = null;
async function abrirCorridas() {
  const adm = ehAdminLogado();
  $("corFiltros").classList.toggle("oculto", !adm);
  $("corDica").textContent = adm ? "Corridas de todos os funcionários." : "Corridas que você lançou hoje.";
  if (adm && !$("corDia").value) $("corDia").value = hojeInput();
  carregarCorridas();
}
async function carregarCorridas() {
  const ul = $("corLista"), adm = ehAdminLogado(); ul.innerHTML = '<li class="vazio">Carregando…</li>';
  try { corDados = adm ? await api("corridasTodas", { dia: $("corDia").value }) : await api("corridasDia", { pin: LOGIN.token }); }
  catch (e) { ul.innerHTML = '<li class="vazio">' + esc(e.message) + "</li>"; $("corResumo").innerHTML = ""; return; }
  if (adm) {
    const sel = $("corFunc"), atual = sel.value, nomes = [...new Set(corDados.corridas.map(c => c.lancadoPor).filter(Boolean))].sort();
    sel.innerHTML = '<option value="">Todos os funcionários</option>' + nomes.map(n => "<option>" + esc(n) + "</option>").join("");
    if (nomes.includes(atual)) sel.value = atual;
  }
  desenharCorridas();
}
function desenharCorridas() {
  const ul = $("corLista"), adm = ehAdminLogado(), filtro = adm ? $("corFunc").value : "";
  const lista = corDados.corridas.filter(c => !filtro || c.lancadoPor === filtro), ok = lista.filter(c => c.status !== "Cancelada");
  const soma = f => ok.filter(f).reduce((t, c) => t + c.taxa, 0);
  $("corResumo").innerHTML = '<div class="pc-cards"><div class="pc-card"><span>🛵 Corridas</span><strong>' + ok.length + "</strong><small>" + moeda(soma(() => true)) + "</small></div>" +
    '<div class="pc-card entrou"><span>✅ Pagas</span><strong>' + moeda(soma(c => c.status === "Pago")) + '</strong></div><div class="pc-card saiu"><span>⏳ A pagar</span><strong>' + moeda(soma(c => c.status === "Pendente")) + "</strong></div></div>";
  if (!lista.length) { ul.innerHTML = '<li class="vazio">Nenhuma corrida ' + (adm ? "neste dia." : "hoje.") + "</li>"; return; }
  const selo = c => c.status === "Pago" ? '<span class="chip-sit c-verde">✅ ' + (/na hora/.test(c.obs) || (c.pagoEm && c.pagoEm.slice(-5) === c.hora) ? "paga" : "paga") + "</span>"
    : c.status === "Cancelada" ? '<span class="chip-sit c-cinza">❌ cancelada</span>' : '<span class="chip-sit c-laranja">⏳ a pagar</span>';
  ul.innerHTML = lista.map(c => '<li class="cupom-item' + (c.status === "Cancelada" ? " cancelada" : "") + '"><div class="esc-linha"><strong>' + esc(c.hora) + (c.pedido ? " • nº " + esc(numPed(c.pedido)) : "") + " • " + esc(c.bairro) + "</strong><strong>" + moeda(c.taxa) + "</strong></div>" +
    '<div class="t2" style="font-size:13px">🛵 ' + esc(c.motoboy || "sem motoboy") + (c.telefone ? " • " + esc(fmtTel(c.telefone)) : "") + " " + selo(c) +
    (adm ? " • lançada por <strong>" + esc(c.lancadoPor || "—") + "</strong>" : "") + (c.origem === "Manual" ? ' <span class="chip-mini">manual</span>' : "") +
    (c.status === "Pago" && c.pagoEm ? "<br>pago em " + esc(c.pagoEm) + (c.pagoPor ? " por " + esc(c.pagoPor) : "") + (c.forma ? " (" + esc(c.forma.toLowerCase()) + ")" : "") : "") +
    (c.obs ? "<br>" + esc(c.obs) : "") + "</div></li>").join("");
}
document.addEventListener("change", e => { const id = e.target && e.target.id; if (id === "corDia") carregarCorridas(); if (id === "corFunc") desenharCorridas(); });

registrarModulo({
  icones: {
    delivery: "M19,7c0,-1.1 -0.9,-2 -2,-2h-3v2h3v2.65L13.52,14H10V9H6c-2.21,0 -4,1.79 -4,4v3h2c0,1.66 1.34,3 3,3s3,-1.34 3,-3h4.48L19,10.35V7zM7,17c-0.55,0 -1,-0.45 -1,-1h2C8,16.55 7.55,17 7,17zM5,6h5v2H5V6zM19,13c-1.66,0 -3,1.34 -3,3s1.34,3 3,3s3,-1.34 3,-3S20.66,13 19,13zM19,17c-0.55,0 -1,-0.45 -1,-1s0.45,-1 1,-1s1,0.45 1,1S19.55,17 19,17z",
    mapa: "M20.5,3l-0.16,0.03L15,5.1 9,3 3.36,4.9c-0.21,0.07 -0.36,0.25 -0.36,0.48V20.5c0,0.28 0.22,0.5 0.5,0.5l0.16,-0.03L9,18.9l6,2.1 5.64,-1.9c0.21,-0.07 0.36,-0.25 0.36,-0.48V3.5c0,-0.28 -0.22,-0.5 -0.5,-0.5zM15,19l-6,-2.11V5l6,2.11V19z",
    historico: "M13,3c-4.97,0 -9,4.03 -9,9H1l3.89,3.89 0.07,0.14L9,12H6c0,-3.87 3.13,-7 7,-7s7,3.13 7,7 -3.13,7 -7,7c-1.93,0 -3.68,-0.79 -4.94,-2.06l-1.42,1.42C8.27,19.99 10.51,21 13,21c4.97,0 9,-4.03 9,-9s-4.03,-9 -9,-9zM12,8v5l4.28,2.54 0.72,-1.21 -3.5,-2.08V8H12z",
    acerto: "M11.8,10.9c-2.27,-0.59 -3,-1.2 -3,-2.15 0,-1.09 1.01,-1.85 2.7,-1.85 1.78,0 2.44,0.85 2.5,2.1h2.21c-0.07,-1.72 -1.12,-3.3 -3.21,-3.81V3h-3v2.16c-1.94,0.42 -3.5,1.68 -3.5,3.61 0,2.31 1.91,3.46 4.7,4.13 2.5,0.6 3,1.48 3,2.41 0,0.69 -0.49,1.79 -2.7,1.79 -2.06,0 -2.87,-0.92 -2.98,-2.1h-2.2c0.12,2.19 1.76,3.42 3.68,3.83V21h3v-2.15c1.95,-0.37 3.5,-1.5 3.5,-3.55 0,-2.84 -2.43,-3.81 -4.7,-4.4z",
  },
  inicio: { tela: "delivery", titulo: "Delivery", cor: "#F57C00", icone: "delivery", admin: false, abrir: () => {} },
  telas: [
    { tela: "deliverytaxas", titulo: "Taxas de entrega", cor: "#F57C00", icone: "mapa", admin: false, abrir: abrirDelivery, pai: "delivery" },
    { tela: "acerto", titulo: "Solicitação motoboy", cor: "#2E7D32", icone: "acerto", admin: false, abrir: abrirAcerto, pai: "delivery" },
    { tela: "corridas", titulo: "Histórico de corridas", cor: "#5E35B1", icone: "historico", admin: false, abrir: abrirCorridas, pai: "delivery" },
  ],
  grades: [["gradeDelivery", null]],
  html: `
  <section id="tela-delivery" class="oculto">
    <div id="gradeDelivery" class="grade"></div>
    <div class="contatos-delivery" style="margin-top:14px">
      🛵 <strong>ENTREGA AQUI</strong> — Serviços de entregas<br>
      <a href="https://wa.me/5569984722093" target="_blank" rel="noopener">SAMUEL (69) 98472-2093</a> &nbsp;•&nbsp;
      <a href="https://wa.me/5569993958828" target="_blank" rel="noopener">IGOR (69) 99395-8828</a>
      <small>Taxa de entrega válida para pedidos realizados para o Cacoal Shopping.</small>
    </div>
  </section>
  <section id="tela-deliverytaxas" class="oculto">
    <div id="delTaxa" class="taxa-destaque"></div>
    <input id="delBusca" type="search" placeholder="🔎 Buscar bairro ou local" autocomplete="off" style="margin-bottom:10px">
    <ul id="delLista" class="lista lista-taxas"></ul>
  </section>
  <section id="tela-corridas" class="oculto">
    <div class="painel"><p class="dica" id="corDica" style="margin-top:0"></p>
      <div class="linha oculto" id="corFiltros"><div><label for="corDia">Dia</label><input type="date" id="corDia"></div><div><label for="corFunc">Funcionário</label><select id="corFunc"></select></div></div></div>
    <div id="corResumo"></div>
    <ul id="corLista" class="lista"></ul>
  </section>
  <section id="tela-acerto" class="oculto">
    <div id="acTrava" class="pdv-bloqueio oculto"></div>
    <div id="acConteudo">
    <div class="painel"><p class="dica" style="margin-top:0">Aqui ficam só as entregas <strong>a pagar</strong>. As pagas na hora já estão no caixa.</p>
      <div class="barra-acoes" style="margin:6px 0 0"><button class="btn principal" id="acNova">+ Lançar entrega</button><button class="btn" id="acMotoboys">🛵 Motoboys</button></div></div>
    <div id="acResumo"></div>
    <div id="acLista"></div>
    </div>
  </section>`,
});
GRADES_EXTRAS[GRADES_EXTRAS.length - 1][1] = TELAS.filter(t => t.pai === "delivery");
document.addEventListener("input", e => { if (e.target && e.target.id === "delBusca") listarTaxas(); });
