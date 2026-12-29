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
async function abrirAcerto() {
  if (!$("acDia").value) $("acDia").value = hojeInput();
  $("acMotoboys").classList.toggle("oculto", !ehAdminLogado());
  carregarAcerto();
}
async function carregarAcerto() {
  const div = $("acLista"); div.innerHTML = '<p class="vazio">Carregando…</p>';
  try { acDados = await api("entregasDia", { dia: $("acDia").value, pin: LOGIN.token }); guardarMotoboys(acDados.motoboys); }
  catch (e) { div.innerHTML = '<p class="vazio">' + esc(e.message) + "</p>"; return; }
  const r = acDados.resumo, ents = acDados.entregas;
  $("acResumo").innerHTML = '<div class="pc-cards"><div class="pc-card"><span>🛵 Entregas</span><strong>' + r.qtd + "</strong></div>" +
    '<div class="pc-card saiu"><span>A pagar</span><strong>' + moeda(r.pendente) + '</strong></div><div class="pc-card entrou"><span>Já pago</span><strong>' + moeda(r.pago) + "</strong></div></div>";
  if (!ents.length) { div.innerHTML = '<p class="vazio">Nenhuma entrega neste dia. As vendas Delivery da Nova venda entram aqui sozinhas, ou use "+ Lançar entrega".</p>'; return; }
  const nomes = acDados.motoboys.map(m => m.nome);
  const linha = e => '<div class="ac-entrega' + (e.status === "Pago" ? " pago" : "") + '"><div><strong>' + esc(e.hora) + "</strong> " + (e.pedido ? "• nº " + esc(e.pedido) + " " : "") + "• " + esc(e.bairro) +
    (e.origem === "Manual" ? ' <span class="chip-mini">manual</span>' : "") + (e.obs ? '<br><small class="t2">' + esc(e.obs) + "</small>" : "") + "</div>" +
    "<div><strong>" + moeda(e.taxa) + "</strong> " + (e.status === "Pago" ? '<span class="ok-cat" style="font-size:12px">✔ pago</span>' : '<button class="btn-x" data-ac-excluir="' + e.id + '" title="Excluir entrega" aria-label="Excluir entrega">🗑</button>') + "</div></div>";
  const semMoto = ents.filter(e => !e.motoboy);
  let html = "";
  if (semMoto.length) html += '<div class="ac-moto sem"><h3>❓ Sem motoboy definido (' + semMoto.length + ")</h3>" + semMoto.map(e => linha(e) +
    '<div class="ac-atribuir"><select data-ac-atribuir="' + e.id + '"><option value="">Quem entregou?</option>' + nomes.map(n => '<option>' + esc(n) + "</option>").join("") + "</select></div>").join("") + "</div>";
  const grupos = [...new Set(nomes.concat(ents.filter(e => e.motoboy).map(e => e.motoboy)))];
  grupos.forEach(n => {
    const lista = ents.filter(e => e.motoboy === n); if (!lista.length) return;
    const pend = lista.filter(e => e.status !== "Pago"), totP = pend.reduce((t, e) => t + e.taxa, 0), pago = lista.filter(e => e.status === "Pago").reduce((t, e) => t + e.taxa, 0);
    html += '<div class="ac-moto"><div class="ac-moto-topo"><h3>🛵 ' + esc(n) + "</h3><span>" + lista.length + " entrega(s)</span></div>" + lista.map(linha).join("") +
      '<div class="linha-cx" style="margin-top:6px"><span>Já pago</span><span>' + moeda(pago) + '</span></div><div class="linha-cx"><strong>A pagar</strong><strong class="' + (totP ? "dif-neg" : "") + '">' + moeda(totP) + "</strong></div>" +
      '<div class="barra-acoes" style="margin-bottom:0">' + (totP ? '<button class="btn principal" data-ac-pagar="' + esc(n) + '">💵 Pagar ' + moeda(totP) + "</button>" : "") +
      '<button class="btn" data-ac-whats="' + esc(n) + '">📲 Extrato</button></div></div>';
  });
  div.innerHTML = html;
}
function lancarEntrega() {
  const nomes = (acDados ? acDados.motoboys : motoboysGuardados()).map(m => m.nome);
  modal("Lançar entrega",
    '<div class="campo"><label for="mAcMoto">Motoboy</label><select id="mAcMoto"><option value="">Definir depois</option>' + nomes.map(n => "<option>" + esc(n) + "</option>").join("") + "</select></div>" +
    '<div class="campo"><label for="mAcBairro">Bairro / local</label><select id="mAcBairro"><option value="">Escolha</option>' + TAXAS_DELIVERY.map(t => '<option value="' + esc(t[0]) + '">' + esc(t[0]) + " — " + moeda(t[1]) + "</option>").join("") + "</select></div>" +
    '<div class="linha"><div><label for="mAcTaxa">Taxa (R$)</label><input id="mAcTaxa" inputmode="decimal" placeholder="0,00"></div><div><label for="mAcPed">Pedido nº (opcional)</label><input id="mAcPed" inputmode="numeric" maxlength="10"></div></div>' +
    '<div class="campo"><label for="mAcObs">Observação (opcional)</label><input id="mAcObs" maxlength="200" placeholder="Ex.: pedido do iFood"></div>',
    [{ texto: "Cancelar" }, { texto: "Salvar entrega", classe: "principal", acao: async () => {
      const taxa = lerMoeda($("mAcTaxa").value);
      if (!$("mAcBairro").value) throw new Error("Escolha o bairro / local");
      if (isNaN(taxa) || taxa <= 0) throw new Error("Informe a taxa");
      await api("salvarEntrega", { pin: LOGIN.token, entrega: { motoboy: $("mAcMoto").value, bairro: $("mAcBairro").value, taxa: taxa, pedido: $("mAcPed").value.trim(), obs: $("mAcObs").value.trim() } });
      aviso("Entrega lançada ✔"); carregarAcerto();
    } }]);
  $("mAcBairro").onchange = () => { const t = taxaDoBairro($("mAcBairro").value); $("mAcTaxa").value = t ? String(t.toFixed(2)).replace(".", ",") : ""; };
}
function pagarMotoboy(nome) {
  const pend = acDados.entregas.filter(e => e.motoboy === nome && e.status !== "Pago"), tot = pend.reduce((t, e) => t + e.taxa, 0);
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
  lista = lista || acDados.entregas.filter(e => e.motoboy === nome);
  total = total !== undefined ? total : lista.reduce((t, e) => t + e.taxa, 0);
  const txt = "*🛵 " + $("nomeEmpresa").textContent + " — Entregas de " + nome + "*\n" + diaExibir(acDados ? acDados.dia : hojeInput()) + "\n\n" +
    lista.map(e => e.hora + (e.pedido ? " • nº " + e.pedido : "") + " • " + e.bairro + " — " + moeda(e.taxa) + (e.status === "Pago" ? " ✔" : "")).join("\n") +
    "\n\n*Total: " + moeda(total) + "*" + (forma ? " (pago no " + (forma === "Pix" ? "Pix" : "dinheiro") + ")" : "");
  enviarWhatsApp(txt, m.telefone || "");
}
function excluirEntrega(id) {
  const e = acDados.entregas.find(x => x.id === id); if (!e) return;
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
  const t = e.target && e.target.closest ? e.target.closest("[data-ac-pagar],[data-ac-whats],[data-ac-excluir],#acNova,#acMotoboys") : null; if (!t) return;
  if (t.id === "acNova") lancarEntrega();
  else if (t.id === "acMotoboys") editarMotoboys();
  else if (t.dataset.acPagar) pagarMotoboy(t.dataset.acPagar);
  else if (t.dataset.acWhats) enviarExtratoMotoboy(t.dataset.acWhats);
  else if (t.dataset.acExcluir) excluirEntrega(Number(t.dataset.acExcluir));
});
document.addEventListener("change", async e => {
  if (!e.target) return;
  if (e.target.id === "acDia") carregarAcerto();
  if (e.target.dataset && e.target.dataset.acAtribuir && e.target.value) {
    try { await api("atribuirEntrega", { pin: LOGIN.token, id: Number(e.target.dataset.acAtribuir), motoboy: e.target.value }); aviso("Motoboy definido ✔"); } catch (x) { aviso(x.message); }
    carregarAcerto();
  }
});

registrarModulo({
  icones: {
    delivery: "M19,7c0,-1.1 -0.9,-2 -2,-2h-3v2h3v2.65L13.52,14H10V9H6c-2.21,0 -4,1.79 -4,4v3h2c0,1.66 1.34,3 3,3s3,-1.34 3,-3h4.48L19,10.35V7zM7,17c-0.55,0 -1,-0.45 -1,-1h2C8,16.55 7.55,17 7,17zM5,6h5v2H5V6zM19,13c-1.66,0 -3,1.34 -3,3s1.34,3 3,3s3,-1.34 3,-3S20.66,13 19,13zM19,17c-0.55,0 -1,-0.45 -1,-1s0.45,-1 1,-1s1,0.45 1,1S19.55,17 19,17z",
    mapa: "M20.5,3l-0.16,0.03L15,5.1 9,3 3.36,4.9c-0.21,0.07 -0.36,0.25 -0.36,0.48V20.5c0,0.28 0.22,0.5 0.5,0.5l0.16,-0.03L9,18.9l6,2.1 5.64,-1.9c0.21,-0.07 0.36,-0.25 0.36,-0.48V3.5c0,-0.28 -0.22,-0.5 -0.5,-0.5zM15,19l-6,-2.11V5l6,2.11V19z",
    acerto: "M11.8,10.9c-2.27,-0.59 -3,-1.2 -3,-2.15 0,-1.09 1.01,-1.85 2.7,-1.85 1.78,0 2.44,0.85 2.5,2.1h2.21c-0.07,-1.72 -1.12,-3.3 -3.21,-3.81V3h-3v2.16c-1.94,0.42 -3.5,1.68 -3.5,3.61 0,2.31 1.91,3.46 4.7,4.13 2.5,0.6 3,1.48 3,2.41 0,0.69 -0.49,1.79 -2.7,1.79 -2.06,0 -2.87,-0.92 -2.98,-2.1h-2.2c0.12,2.19 1.76,3.42 3.68,3.83V21h3v-2.15c1.95,-0.37 3.5,-1.5 3.5,-3.55 0,-2.84 -2.43,-3.81 -4.7,-4.4z",
  },
  inicio: { tela: "delivery", titulo: "Delivery", cor: "#F57C00", icone: "delivery", admin: false, abrir: () => {} },
  telas: [
    { tela: "deliverytaxas", titulo: "Taxas de entrega", cor: "#F57C00", icone: "mapa", admin: false, abrir: abrirDelivery, pai: "delivery" },
    { tela: "acerto", titulo: "Acerto com motoboys", cor: "#2E7D32", icone: "acerto", admin: false, abrir: abrirAcerto, pai: "delivery" },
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
  <section id="tela-acerto" class="oculto">
    <div class="painel"><div class="linha"><div><label for="acDia">Dia</label><input type="date" id="acDia"></div></div>
      <div class="barra-acoes" style="margin:10px 0 0"><button class="btn principal" id="acNova">+ Lançar entrega</button><button class="btn" id="acMotoboys">🛵 Motoboys</button></div></div>
    <div id="acResumo"></div>
    <div id="acLista"></div>
  </section>`,
});
GRADES_EXTRAS[GRADES_EXTRAS.length - 1][1] = TELAS.filter(t => t.pai === "delivery");
document.addEventListener("input", e => { if (e.target && e.target.id === "delBusca") listarTaxas(); });
