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

registrarModulo({
  icones: {
    delivery: "M19,7c0,-1.1 -0.9,-2 -2,-2h-3v2h3v2.65L13.52,14H10V9H6c-2.21,0 -4,1.79 -4,4v3h2c0,1.66 1.34,3 3,3s3,-1.34 3,-3h4.48L19,10.35V7zM7,17c-0.55,0 -1,-0.45 -1,-1h2C8,16.55 7.55,17 7,17zM5,6h5v2H5V6zM19,13c-1.66,0 -3,1.34 -3,3s1.34,3 3,3s3,-1.34 3,-3S20.66,13 19,13zM19,17c-0.55,0 -1,-0.45 -1,-1s0.45,-1 1,-1s1,0.45 1,1S19.55,17 19,17z",
  },
  inicio: { tela: "delivery", titulo: "Delivery", cor: "#F57C00", icone: "delivery", admin: false, abrir: abrirDelivery },
  html: `
  <section id="tela-delivery" class="oculto">
    <div id="delTaxa" class="taxa-destaque"></div>
    <input id="delBusca" type="search" placeholder="🔎 Buscar bairro ou local" autocomplete="off" style="margin-bottom:10px">
    <ul id="delLista" class="lista lista-taxas"></ul>
    <div class="contatos-delivery">
      🛵 <strong>ENTREGA AQUI</strong> — Serviços de entregas<br>
      <a href="https://wa.me/5569984722093" target="_blank" rel="noopener">SAMUEL (69) 98472-2093</a> &nbsp;•&nbsp;
      <a href="https://wa.me/5569993958828" target="_blank" rel="noopener">IGOR (69) 99395-8828</a>
      <small>Taxa de entrega válida para pedidos realizados para o Cacoal Shopping.</small>
    </div>
  </section>`,
});
document.addEventListener("input", e => { if (e.target && e.target.id === "delBusca") listarTaxas(); });
