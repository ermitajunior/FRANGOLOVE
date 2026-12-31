"use strict";
// PDV — ponto de venda (pedido não fiscal; a nota fiscal continua no sistema de nota da loja).
// Nova venda: escolhe os produtos, Balcão/Delivery, desconto, forma(s) de pagamento e troco.
// Sem internet, a venda fica guardada no aparelho e é enviada sozinha quando a conexão voltar.

const FORMAS_PAG = [["Dinheiro", "💵"], ["Pix", "⚡"], ["Débito", "💳"], ["Crédito", "💳"]];
let pdvProdutos = [], pdvCategoria = "", pdvCarrinho = [], pdvTipo = "Balcão", pdvBairro = "", pdvMotoboy = "", pdvMotoPago = null, pdvPag = {};
try { pdvProdutos = JSON.parse(localStorage.getItem("pdv_produtos") || "[]"); } catch (e) { pdvProdutos = []; }

// ---------------------------------------------------------------- Fila offline
const pdvFila = () => { try { return JSON.parse(localStorage.getItem("pdv_fila") || "[]"); } catch (e) { return []; } };
const gravarFila = f => { try { localStorage.setItem("pdv_fila", JSON.stringify(f)); } catch (e) {} };
let enviandoFila = false;
async function enviarFilaPdv() {
  const fila = pdvFila();
  if (!fila.length || enviandoFila || !LOGIN || !scriptUrl()) return;
  enviandoFila = true;
  try {
    for (const v of fila) {
      try {
        await apiSilenciosa("registrarVenda", { venda: v, pin: LOGIN.token });
        gravarFila(pdvFila().filter(x => x.idCliente !== v.idCliente));
      } catch (e) {
        if (!(e instanceof TypeError)) {   // erro da planilha (não de internet): tira da fila e avisa
          gravarFila(pdvFila().filter(x => x.idCliente !== v.idCliente));
          aviso("Uma venda guardada não pôde ser enviada: " + e.message);
        } else break;
      }
    }
  } finally { enviandoFila = false; atualizarAvisoFila(); }
}
function atualizarAvisoFila() {
  const n = pdvFila().length;
  document.querySelectorAll(".pdv-fila").forEach(el => {
    el.classList.toggle("oculto", !n);
    el.innerHTML = n ? "⏳ " + n + " venda(s) guardada(s) neste aparelho, aguardando internet. <button class=\"btn\" data-pdv-enviar>Enviar agora</button>" : "";
  });
}
window.addEventListener("online", enviarFilaPdv);
setInterval(enviarFilaPdv, 60000);

// ---------------------------------------------------------------- Nova venda
const ICONE_CAT = c => { const t = c.toLowerCase();
  return t.includes("prato") ? "🍽️" : t.includes("balde") ? "🍗" : t.includes("barca") ? "🍟" : t.includes("aperitivo") ? "🐔" : t.includes("molho") ? "🥫" :
    t.includes("extra") || t.includes("porç") ? "🍚" : t.includes("bebida") ? "🥤" : t.includes("combo") ? "🎁" : t.includes("sobremesa") ? "🍨" : "🏷️"; };
const NOME_CURTO_CAT = c => c.replace(/^Pratos executivos$/i, "Pratos").replace(/^Baldes de frango$/i, "Baldes").replace(/^Molhos Love.*$/i, "Molhos").replace(/^Porções extras$/i, "Extras");
const modoPdv = () => { try { return localStorage.getItem("pdv_layout") || "lista"; } catch (e) { return "lista"; } };
function aplicarModoPdv() {
  const lista = modoPdv() === "lista";
  $("tela-pdv").classList.toggle("pdv-modo-lista", lista);
  $("pdvLayoutBtn").innerHTML = lista ? '▦<span class="pdv-lay-txt"> Ver em cartões</span>' : '☰<span class="pdv-lay-txt"> Ver em lista</span>';
  $("pdvLayoutBtn").title = lista ? "Ver em cartões" : "Ver em lista";
}
async function atualizarProxNumero() {
  if (!pdvOperacao()) { let n = 0; try { n = Number(localStorage.getItem("pdv_teste_num")) || 0; } catch (e) {} $("pdvProxNum").textContent = "Próximo pedido de teste: " + numPed("T-" + (n >= 999 ? 1 : n + 1)); return; }
  try {
    const r = await apiSilenciosa("proximoPedido", { pin: LOGIN.token });
    $("pdvProxNum").textContent = "Próximo pedido: nº " + numPed(r.pedido);
  } catch (e) { $("pdvProxNum").textContent = ""; }
}
// ---------------------------------------------------------------- Modo teste / em operação
const pdvOperacao = () => { try { return localStorage.getItem("pdv_operacao") === "1"; } catch (e) { return false; } };
function guardarModoPdv(op) { try { localStorage.setItem("pdv_operacao", op ? "1" : "0"); } catch (e) {} }
function proxNumTeste() { let n = 0; try { n = Number(localStorage.getItem("pdv_teste_num")) || 0; n = n >= 999 ? 1 : n + 1; localStorage.setItem("pdv_teste_num", String(n)); } catch (e) { n = 1; } return n; }
// ---------------------------------------------------------------- Regra: só vende com caixa aberto
const chaveCaixaPdv = () => "pdv_caixa_" + (LOGIN && LOGIN.token ? String(LOGIN.token).split(".").slice(0, 3).join(".") : "");
function caixaPdvGuardado() { try { return JSON.parse(localStorage.getItem(chaveCaixaPdv()) || "null"); } catch (e) { return null; } }
function guardarCaixaPdv(c) { try { localStorage.setItem(chaveCaixaPdv(), JSON.stringify(c)); } catch (e) {} }
function caixaPdvMudou() { try { Object.keys(localStorage).filter(k => k.startsWith("pdv_caixa_")).forEach(k => localStorage.removeItem(k)); } catch (e) {} }
function mostrarBloqueioPdv(info) {
  if (info && info.operacao !== undefined && info.operacao !== pdvOperacao()) { guardarModoPdv(info.operacao); atualizarProxNumero(); }
  const teste = !pdvOperacao();
  $("pdvTesteFaixa").classList.toggle("oculto", !teste);
  const el = $("pdvBloqueio"), aberto = teste || (info && info.caixa);
  el.classList.toggle("oculto", !!aberto);
  $("pdvVistaProdutos").classList.toggle("oculto", !aberto); if (!aberto) $("pdvVistaPagar").classList.add("oculto");
  desenharBarraCaixa(info);
  if (aberto) return;
  if (info && info.administrador) {
    el.innerHTML = '<div class="pdv-bloq-icone">🔒</div><h3>Vendas só com caixa aberto</h3><p>Cada venda fica no caixa de quem vendeu. Entre no app com o seu <strong>código de funcionário</strong> e abra o seu caixa para vender.</p>';
    return;
  }
  const sug = info && info.sugestaoTroco !== null && info.sugestaoTroco !== undefined ? info.sugestaoTroco : "";
  el.innerHTML = '<div class="pdv-bloq-icone">🔒</div><h3>Seu caixa está fechado</h3>' +
    '<p>Abra uma vez no começo do turno e venda o dia todo. As vendas e os gastos entram sozinhos no fechamento.</p>' +
    '<div class="campo" style="text-align:left"><label for="pdvTroco">Troco inicial na gaveta (R$)</label><input id="pdvTroco" inputmode="decimal" placeholder="0,00" style="font-size:22px;font-weight:700" value="' +
    (sug !== "" ? esc(String(sug.toFixed(2)).replace(".", ",")) : "") + '">' + (sug !== "" ? '<small class="t2">Sugerido: o que ficou no último fechamento</small>' : "") + "</div>" +
    '<button class="btn principal largo" id="pdvAbrirCaixa">▶ Abrir e vender</button>';
}
async function abrirCaixaPeloPdv(valorTxt, botao) {
  const v = lerMoeda(valorTxt);
  if (isNaN(v) || v < 0) { aviso("Digite o troco inicial (pode ser 0)"); return false; }
  if (botao) botao.disabled = true;
  try {
    await api("caixaAbrir", { funcionarioId: LOGIN.id, pin: LOGIN.token, valor: v });
    caixaPdvMudou(); aviso("Caixa aberto com " + moeda(v) + " ✔ Boas vendas!");
    await conferirCaixaPdv(); return true;
  } catch (e) { aviso(e.message); return false; } finally { if (botao) botao.disabled = false; }
}
/** Barra do caixa no topo da Nova venda: situação, "+ Gasto" e "Fechar caixa". */
function desenharBarraCaixa(info) {
  const bar = $("pdvCaixaBarra"); if (!bar) return;
  if (!info || info.administrador || !temIdentidade()) { bar.classList.add("oculto"); return; }
  bar.classList.remove("oculto");
  const c = info.caixa;
  if (!c) {
    bar.className = "pdv-caixa-barra fechado";
    bar.innerHTML = '<span>🔒 Caixa fechado</span><div class="pdv-cb-bts"><button class="pdv-cb-bt" id="pdvCbAbrir">▶ Abrir caixa</button></div>';
    return;
  }
  const r = c.resumo || {}, hora = String(c.abertura || "").slice(-5);
  const partes = ["desde " + hora];
  if (r.vendasQtd !== null && r.vendasQtd !== undefined) partes.push(r.vendasQtd + " venda" + (r.vendasQtd === 1 ? "" : "s") + " · " + moeda(r.vendasTotal || 0));
  if (r.gastosQtd) partes.push("gastos " + moeda(r.gastosTotal));
  bar.className = "pdv-caixa-barra";
  bar.innerHTML = '<span>💰 <strong>Caixa aberto</strong> · ' + esc(partes.join(" · ")) + "</span>" +
    '<div class="pdv-cb-bts"><button class="pdv-cb-bt" id="pdvCbGasto">+ Gasto</button><button class="pdv-cb-bt fechar" id="pdvCbFechar">🔒 Fechar caixa</button></div>';
}
function confirmarFecharCaixaPdv() {
  const info = caixaPdvGuardado() || {}, c = info.caixa; if (!c) return;
  const r = c.resumo || {};
  modal("Fechar o caixa agora?",
    (r.vendasQtd !== null && r.vendasQtd !== undefined ? "<p>Hoje: <strong>" + r.vendasQtd + " venda(s) · " + moeda(r.vendasTotal || 0) + "</strong>" + (r.gastosQtd ? "<br>Gastos lançados: " + moeda(r.gastosTotal) : "") + "</p>" :
      "<p>Caixa aberto desde " + esc(c.abertura) + (r.gastosQtd ? "<br>Gastos lançados: " + moeda(r.gastosTotal) : "") + "</p>") +
    "<p>No fechamento você confere os gastos, a maquininha e conta a gaveta." + (pdvOperacao() ? " Depois disso, novas vendas só com o caixa aberto de novo." : "") + "</p>",
    [{ texto: "Não, continuar vendendo" }, { texto: "Sim, ir para o fechamento", classe: "principal", acao: () => { location.hash = "caixafechar"; } }]);
}
document.addEventListener("click", e => {
  const id = e.target && e.target.id;
  const bx = e.target && e.target.closest ? e.target.closest("[data-vd-excluir]") : null;
  if (bx) { e.stopPropagation(); const v = vdDados.vendas.find(x => x.id === Number(bx.dataset.vdExcluir)); if (v) excluirVendaPdv(v); return; }
  const mp = e.target && e.target.closest ? e.target.closest("[data-moto-pag]") : null;
  if (mp) { pdvMotoPago = mp.dataset.motoPag === "true"; document.querySelectorAll("[data-moto-pag]").forEach(b => b.classList.toggle("ativo", b === mp)); return; }
  const rp = e.target && e.target.closest ? e.target.closest("[data-pdv-rapido]") : null;
  if (rp) { pdvPag.Dinheiro = Number(rp.dataset.pdvRapido).toFixed(2).replace(".", ","); atualizarTotaisPdv(); return; }
  if (id === "pdvCupomAplicar") aplicarCupomPdv();
  else if (id === "pdvCupomTirar") tirarCupomPdv();
  else if (id === "pdvAbrirCaixa") abrirCaixaPeloPdv($("pdvTroco").value, e.target);
  else if (id === "pdvCbAbrir") {
    const g = caixaPdvGuardado() || {}, sug = g.sugestaoTroco !== null && g.sugestaoTroco !== undefined ? String(g.sugestaoTroco.toFixed(2)).replace(".", ",") : "";
    modal("Abrir caixa", '<div class="campo"><label for="mPdvTroco">Troco inicial na gaveta (R$)</label><input id="mPdvTroco" inputmode="decimal" placeholder="0,00" value="' + esc(sug) + '" style="font-size:22px;font-weight:700"></div>',
      [{ texto: "Cancelar" }, { texto: "▶ Abrir caixa", classe: "principal", acao: async () => { if (!(await abrirCaixaPeloPdv($("mPdvTroco").value))) return false; } }]);
  }
  else if (id === "pdvCbGasto") abrirLancarGasto({ fid: LOGIN.id, pin: LOGIN.token, depois: () => conferirCaixaPdv() });
  else if (id === "pdvCbFechar") confirmarFecharCaixaPdv();
});
async function conferirCaixaPdv() {
  const guardado = caixaPdvGuardado();
  if (guardado) mostrarBloqueioPdv(guardado);
  else { $("pdvBloqueio").classList.remove("oculto"); $("pdvBloqueio").innerHTML = '<p class="vazio">Conferindo o seu caixa…</p>'; $("pdvVistaProdutos").classList.add("oculto"); }
  try {
    const r = await apiSilenciosa("meuCaixa", { pin: LOGIN.token });
    guardarCaixaPdv(r); mostrarBloqueioPdv(r);
  } catch (e) {
    if (!(e instanceof TypeError)) { $("pdvBloqueio").innerHTML = '<p class="vazio">' + esc(e.message) + "</p>"; return; }
    if (!guardado) { $("pdvBloqueio").innerHTML = '<div class="pdv-bloq-icone">📶</div><h3>Sem internet</h3><p>Não deu para conferir se o seu caixa está aberto. Conecte-se uma vez para liberar as vendas.</p>'; }
  }
}
async function abrirPdv() {
  conferirCaixaPdv();
  carregarPendentes();
  apiSilenciosa("motoboys", { pin: LOGIN.token }).then(r => { if (typeof guardarMotoboys === "function") { guardarMotoboys(r.motoboys); guardarRecentes(r.recentes); } }).catch(() => {});
  aplicarModoPdv(); atualizarProxNumero();
  mostrarVistaPdv("produtos");
  desenharProdutosPdv(); desenharBarraPdv(); atualizarAvisoFila();
  enviarFilaPdv();
  try {
    const r = await apiSilenciosa("produtos");
    pdvProdutos = r.produtos;
    try { localStorage.setItem("pdv_produtos", JSON.stringify(pdvProdutos)); } catch (e) {}
    desenharProdutosPdv();
  } catch (e) { if (!pdvProdutos.length) $("pdvGrade").innerHTML = '<p class="vazio">' + esc(e instanceof TypeError ? "Sem internet e sem produtos guardados." : e.message) + "</p>"; }
}
function mostrarVistaPdv(v) {
  $("pdvVistaProdutos").classList.toggle("oculto", v !== "produtos");
  $("pdvVistaPagar").classList.toggle("oculto", v !== "pagar");
  if (v === "pagar") desenharPagamentoPdv();
  window.scrollTo({ top: 0 });
}
function desenharProdutosPdv() {
  const cats = [...new Set(pdvProdutos.map(p => p.categoria))];
  if (!cats.includes("Bebidas")) cats.push("Bebidas");   // aba Bebidas sempre aparece
  if (pdvCategoria && !cats.includes(pdvCategoria)) pdvCategoria = "";
  const modoLista = modoPdv() === "lista";
  $("pdvCats").innerHTML = ['<button class="' + (!pdvCategoria ? "ativo" : "") + '" data-pdv-cat=""><i>⭐</i><span>Todos</span></button>']
    .concat(cats.map(c => '<button class="' + (c === pdvCategoria ? "ativo" : "") + '" data-pdv-cat="' + esc(c) + '" title="' + esc(c) + '"><i>' + ICONE_CAT(c) + "</i><span>" + esc(modoLista ? NOME_CURTO_CAT(c) : c) + "</span></button>"))
    .join("");
  atualizarBotaoPendentes();
  const busca = $("pdvBusca").value.trim().toLowerCase();
  const porCodigo = /^\d+$/.test(busca);
  const lista = pdvProdutos.filter(p => (porCodigo ? String(p.id) === busca || p.produto.toLowerCase().includes(busca) : (!pdvCategoria || p.categoria === pdvCategoria) && (!busca || p.produto.toLowerCase().includes(busca))));
  if (pdvCategoria && !lista.length && !busca) {
    $("pdvGrade").innerHTML = '<p class="vazio">Nenhum produto em <strong>' + esc(pdvCategoria) + "</strong> ainda." +
      (ehAdminLogado() ? '<br><button class="btn principal" data-pdv-novo-cat="' + esc(pdvCategoria) + '" style="margin-top:10px">+ Cadastrar em ' + esc(pdvCategoria) + "</button>" : "<br>Peça ao administrador para cadastrar.") + "</p>";
    desenharResumoPdv();
    return;
  }
  if (!pdvProdutos.length) {
    $("pdvGrade").innerHTML = '<p class="vazio">Nenhum produto cadastrado.' + (ehAdminLogado() ? '<br>Cadastre em <strong>Admin → Vendas (PDV) → Produtos</strong>.' : "<br>Peça ao administrador para cadastrar.") + "</p>";
    return;
  }
  if (modoPdv() === "lista") {
    $("pdvGrade").innerHTML = lista.map(p => {
      const q = pdvCarrinho.filter(i => i.produtoId === p.id).reduce((t, i) => t + i.qtd, 0);
      return '<div class="pdv-linha' + (q ? " tem" : "") + '"><div class="pdv-linha-info" data-pdv-add="' + p.id + '" role="button" tabindex="0"><span class="nome">' + esc(p.produto) + '</span>' +
        '<span class="preco">' + moeda(p.preco) + ' <small class="t2">cód. ' + p.id + "</small></span></div>" +
        (q ? '<button class="pdv-bt menos" data-pdv-rem="' + p.id + '" aria-label="Tirar um">−</button><b class="pdv-q">' + q + "</b>" : "") +
        '<button class="pdv-bt mais" data-pdv-add="' + p.id + '" aria-label="Pôr mais um">+</button></div>';
    }).join("") || '<p class="vazio">Nada encontrado.</p>';
    desenharResumoPdv();
    return;
  }
  $("pdvGrade").innerHTML = lista.map(p => {
    const q = pdvCarrinho.filter(i => i.produtoId === p.id).reduce((t, i) => t + i.qtd, 0);
    return '<div class="pdv-prod' + (q ? " tem" : "") + '" role="button" tabindex="0" data-pdv-add="' + p.id + '" aria-label="Adicionar ' + esc(p.produto) + '">' +
      (q ? '<span class="pdv-qtd">' + q + "</span>" : "") +
      '<span class="nome">' + esc(p.produto) + '</span><span class="preco">' + moeda(p.preco) + "</span>" +
      (q ? '<span class="pdv-mais-menos"><button data-pdv-rem="' + p.id + '" aria-label="Tirar um">−</button><b>' + q + '</b><button data-pdv-add="' + p.id + '" aria-label="Pôr mais um">+</button></span>' : "") +
      "</div>";
  }).join("") || '<p class="vazio">Nada encontrado.</p>';
  desenharResumoPdv();
}
/** Lista do que já foi pedido, logo abaixo dos produtos. */
function desenharResumoPdv() {
  const el = $("pdvResumo");
  if (!pdvCarrinho.length || modoPdv() === "lista") { el.classList.add("oculto"); el.innerHTML = ""; return; }
  el.classList.remove("oculto");
  el.innerHTML = '<h3 class="secao-titulo" style="margin-top:0">🧾 Itens do pedido</h3><ul class="lista pdv-resumo-lista">' +
    pdvCarrinho.map((i, k) => '<li><span class="pdv-res-nome"><strong>' + i.qtd + "x</strong> " + esc(i.nome) + (i.obs ? ' <small class="t2">(' + esc(i.obs) + ")</small>" : "") + "</span>" +
      '<span class="pdv-res-dir"><span>' + moeda(i.preco * i.qtd) + '</span><span class="pdv-item-acoes"><button data-pdv-menos="' + k + '" aria-label="Tirar um">−</button><button data-pdv-mais="' + k + '" aria-label="Pôr mais um">+</button></span></span></li>').join("") +
    '</ul><div class="linha-cx pdv-total" style="display:flex;justify-content:space-between;margin-top:8px"><span>Subtotal</span><strong>' + moeda(subtotalPdv()) + "</strong></div>";
}
function removerPdv(id) {
  for (let k = pdvCarrinho.length - 1; k >= 0; k--) {
    if (pdvCarrinho[k].produtoId === Number(id)) { pdvCarrinho[k].qtd--; if (pdvCarrinho[k].qtd <= 0) pdvCarrinho.splice(k, 1); break; }
  }
  desenharProdutosPdv(); desenharBarraPdv();
}
const totalItens = () => pdvCarrinho.reduce((t, i) => t + i.qtd, 0);
const subtotalPdv = () => Math.round(pdvCarrinho.reduce((t, i) => t + i.preco * i.qtd, 0) * 100) / 100;
function taxaPdv() { if (pdvTipo !== "Delivery" || !pdvBairro) return 0; const t = (typeof TAXAS_DELIVERY !== "undefined" ? TAXAS_DELIVERY : []).find(x => x[0] === pdvBairro); return t ? t[1] : 0; }
// ---------------------------------------------------------------- Cupom de desconto (cadastrado pelo administrador)
let pdvCupom = null;   // { codigo, tipo: "Porcentagem"|"Valor", valor }
function descontoPdv() {
  if (!pdvCupom) return 0;
  const sub = subtotalPdv();
  return Math.round(Math.min(sub, pdvCupom.tipo === "Valor" ? pdvCupom.valor : sub * pdvCupom.valor / 100) * 100) / 100;
}
const textoCupom = c => c.tipo === "Valor" ? moeda(c.valor) + " de desconto" : String(c.valor).replace(".", ",") + "% de desconto";
function desenharCupomPdv(msg, erro) {
  const box = $("pdvCupomInfo"); if (!box) return;
  $("pdvCupomLinha").classList.toggle("oculto", !!pdvCupom);
  if (pdvCupom) box.innerHTML = '<div class="cupom-ok"><span>🎟 <strong>' + esc(pdvCupom.codigo) + "</strong> — " + textoCupom(pdvCupom) + " (− " + moeda(descontoPdv()) + ')</span><button class="btn-x" id="pdvCupomTirar" aria-label="Tirar cupom">✕</button></div>';
  else box.innerHTML = msg ? '<div class="' + (erro ? "cupom-erro" : "t2") + '">' + msg + "</div>" : "";
}
async function aplicarCupomPdv() {
  const cod = $("pdvCupom").value.trim();
  if (!cod) { desenharCupomPdv("Digite o código do cupom", true); return; }
  const b = $("pdvCupomAplicar"); b.disabled = true;
  try {
    const r = await apiSilenciosa("validarCupom", { codigo: cod, pin: LOGIN.token });
    pdvCupom = r.cupom; $("pdvCupom").value = ""; desenharCupomPdv(); atualizarTotaisPdv();
    aviso("Cupom " + r.cupom.codigo + " aplicado ✔");
  } catch (e) {
    pdvCupom = null;
    desenharCupomPdv(e instanceof TypeError ? "📶 Sem internet: não dá para conferir o cupom agora." : "⚠ " + esc(e.message), true); atualizarTotaisPdv();
  } finally { b.disabled = false; }
}
function tirarCupomPdv() { pdvCupom = null; desenharCupomPdv(); atualizarTotaisPdv(); }
const totalPdv = () => Math.round((subtotalPdv() - descontoPdv() + taxaPdv()) * 100) / 100;
function desenharBarraPdv() {
  const n = totalItens();
  if (modoPdv() === "lista") {
    $("pdvBarra").classList.add("oculto");
    const painel = $("pdvPainel");
    painel.classList.toggle("oculto", !n);
    painel.innerHTML = n ? '<div class="pdv-painel-tit">🧾 Pedido</div><div class="pdv-painel-itens">' +
      pdvCarrinho.map((i, k) => '<div class="pdv-painel-item"><span><b>' + i.qtd + "×</b> " + esc(i.nome) + (i.obs ? ' <small class="t2">· ' + esc(i.obs) + "</small>" : "") + "</span><span>" + moeda(i.preco * i.qtd) + "</span></div>").join("") +
      '</div><div class="pdv-painel-rodape"><div><small class="t2">' + n + ' item(ns)</small><strong>' + moeda(subtotalPdv()) + '</strong></div><button class="btn principal" id="pdvIrPagar2">Pagar →</button></div>' : "";
    return;
  }
  $("pdvPainel").classList.add("oculto");
  $("pdvBarra").classList.toggle("oculto", !n);
  $("pdvBarraTxt").innerHTML = "🛒 <strong>" + n + "</strong> item(ns) • <strong>" + moeda(subtotalPdv()) + '</strong><br><small style="opacity:.8">toque aqui para ver os itens</small>';
}
function adicionarPdv(id) {
  const p = pdvProdutos.find(x => x.id === Number(id)); if (!p) return;
  const i = pdvCarrinho.find(x => x.produtoId === p.id && !x.obs);
  if (i) i.qtd++; else pdvCarrinho.push({ produtoId: p.id, nome: p.produto, preco: p.preco, qtd: 1, obs: "" });
  if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) {}
  desenharProdutosPdv(); desenharBarraPdv();
}

// ---------------------------------------------------------------- Carrinho e pagamento
function desenharPagamentoPdv() {
  $("pdvItens").innerHTML = pdvCarrinho.map((i, k) =>
    '<li class="pdv-item"><div class="pdv-item-info"><strong>' + esc(i.nome) + "</strong>" +
    '<small>' + moeda(i.preco) + " cada</small></div>" +
    '<div class="pdv-item-acoes"><button data-pdv-menos="' + k + '" aria-label="Menos">−</button><span>' + i.qtd + '</span><button data-pdv-mais="' + k + '" aria-label="Mais">+</button></div>' +
    '<div class="pdv-item-total">' + moeda(i.preco * i.qtd) + "</div>" +
    '<input class="pdv-obs-item" data-pdv-obsinput="' + k + '" maxlength="120" value="' + esc(i.obs) + '" placeholder="📝 Observação (ex.: retirar o milho)"></li>').join("");
  document.querySelectorAll("[data-pdv-tipo]").forEach(b => b.classList.toggle("ativo", b.dataset.pdvTipo === pdvTipo));
  $("pdvDelivery").classList.toggle("oculto", pdvTipo !== "Delivery");
  const sel = $("pdvBairro");
  if (sel.options.length <= 1 && typeof TAXAS_DELIVERY !== "undefined") {
    sel.innerHTML = '<option value="">Escolha o bairro / local</option>' + TAXAS_DELIVERY.map(t => '<option value="' + esc(t[0]) + '">' + esc(t[0]) + " — " + moeda(t[1]) + "</option>").join("");
  }
  sel.value = pdvBairro;
  if (typeof htmlChipsMotoboys === "function") $("pdvMotoChips").innerHTML = htmlChipsMotoboys("pdvMotoboy", "pdvMotoboyTel");
  $("pdvMotoboy").value = pdvMotoboy;
  document.querySelectorAll("[data-moto-pag]").forEach(b => b.classList.toggle("ativo", pdvMotoPago !== null && String(pdvMotoPago) === b.dataset.motoPag));
  atualizarTotaisPdv();
}
function restantePdv() {
  const pago = Object.keys(pdvPag).reduce((t, f) => t + (f === "Dinheiro" ? 0 : (lerMoeda(pdvPag[f]) || 0)), 0);
  return Math.round((totalPdv() - pago) * 100) / 100;
}
function atualizarTotaisPdv() {
  const sub = subtotalPdv(), des = descontoPdv(), tx = taxaPdv(), tot = totalPdv();
  $("pdvTotais").innerHTML = '<div class="linha-cx"><span>Subtotal</span><span>' + moeda(sub) + "</span></div>" +
    (des ? '<div class="linha-cx"><span>Desconto (cupom ' + esc(pdvCupom ? pdvCupom.codigo : "") + ')</span><span>− ' + moeda(des) + "</span></div>" : "") +
    (tx ? '<div class="linha-cx"><span>Taxa de entrega</span><span>+ ' + moeda(tx) + "</span></div>" : "") +
    "";
  $("pdvTotais").classList.toggle("oculto", !(des || tx));
  $("pdvTotalGrande").textContent = moeda(tot);
  const qtd = pdvCarrinho.reduce((t, i) => t + i.qtd, 0);
  $("pdvResumoQtd").textContent = qtd + " item(ns) · " + (pdvTipo === "Delivery" ? "🛵 Delivery" : "🏪 Balcão");
  $("pdvFinalizar").textContent = "✔ Finalizar venda · " + moeda(tot);
  if (pdvCupom) $("pdvCupomBox").open = true;
  // formas de pagamento
  document.querySelectorAll("[data-pdv-forma]").forEach(b => b.classList.toggle("ativo", b.dataset.pdvForma in pdvPag));
  const formas = Object.keys(pdvPag);
  $("pdvValores").innerHTML = formas.map(f => {
    const dinheiro = f === "Dinheiro";
    return '<div class="pdv-valor"><label for="pdvV_' + f + '">' + (dinheiro ? "💵 Dinheiro recebido" : f) + '</label><input id="pdvV_' + f + '" data-pdv-valor="' + f + '" inputmode="decimal" value="' + esc(pdvPag[f]) + '" placeholder="0,00"></div>';
  }).join("");
  // troco / falta
  const restante = restantePdv();
  // atalhos de dinheiro recebido: valor exato + próximas notas
  if ("Dinheiro" in pdvPag && restante > 0) {
    const notas = [10, 20, 50, 100, 200].filter(n => n > restante + 0.004).slice(0, 3), rec = lerMoeda(pdvPag.Dinheiro) || 0;
    $("pdvRapidos").innerHTML = '<span class="t2" style="font-size:13px">Recebido:</span>' +
      [["Exato", restante]].concat(notas.map(n => ["R$ " + n, n])).map(([t, v]) => '<button type="button" class="' + (Math.abs(rec - v) < 0.005 ? "ativo" : "") + '" data-pdv-rapido="' + v + '">' + t + "</button>").join("");
  } else $("pdvRapidos").innerHTML = "";
  let msg = "";
  if (!formas.length) msg = '<span class="t2">Escolha a forma de pagamento</span>';
  else if ("Dinheiro" in pdvPag) {
    const rec = lerMoeda(pdvPag.Dinheiro) || 0;
    msg = rec >= restante ? '<span class="pdv-troco">Troco: <strong>' + moeda(rec - Math.max(restante, 0)) + "</strong></span>" : '<span class="pdv-falta">Falta: <strong>' + moeda(restante - rec) + "</strong></span>";
  } else msg = Math.abs(restante) < 0.005 ? '<span class="pdv-troco">✔ Pagamento completo</span>' : restante > 0 ? '<span class="pdv-falta">Falta: <strong>' + moeda(restante) + "</strong></span>" : '<span class="pdv-falta">Passou ' + moeda(-restante) + " do total</span>";
  $("pdvTroco").innerHTML = msg;
}
function alternarForma(f) {
  if (f in pdvPag) delete pdvPag[f];
  else {
    const r = restantePdv() - ("Dinheiro" in pdvPag ? (lerMoeda(pdvPag.Dinheiro) || 0) : 0);
    pdvPag[f] = r > 0 ? r.toFixed(2).replace(".", ",") : "";
    if (f === "Dinheiro") pdvPag[f] = r > 0 ? r.toFixed(2).replace(".", ",") : "";
  }
  atualizarTotaisPdv();
  const inp = $("pdvV_" + f); if (inp) { inp.focus(); inp.select(); }
}
function novoIdCliente() { return "V" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
async function finalizarVendaPdv() {
  if (!pdvCarrinho.length) { aviso("O pedido está vazio"); return; }
  if (pdvTipo === "Delivery" && !pdvBairro) { aviso("Escolha o bairro da entrega"); return; }
  if (pdvTipo === "Delivery" && pdvMotoPago === null) { aviso("Informe se a taxa do motoboy foi paga na hora ou fica a pagar"); $("pdvMotoPag").scrollIntoView({ block: "center" }); return; }
  const formas = Object.keys(pdvPag);
  if (!formas.length) { aviso("Escolha a forma de pagamento"); return; }
  const total = totalPdv(), outras = formas.filter(f => f !== "Dinheiro").reduce((t, f) => t + (lerMoeda(pdvPag[f]) || 0), 0);
  const recebido = "Dinheiro" in pdvPag ? (lerMoeda(pdvPag.Dinheiro) || 0) : 0;
  if (outras - total > 0.004) { aviso("Os valores de Pix/cartão passam do total"); return; }
  if (outras + recebido + 0.004 < total) { aviso("Falta " + moeda(total - outras - recebido) + " para completar o pagamento"); return; }
  let motoPdv = { nome: "", telefone: "" };
  if (pdvTipo === "Delivery" && typeof conferirMotoboy === "function") { try { motoPdv = conferirMotoboy($("pdvMotoboy").value, $("pdvMotoboyTel").value); } catch (x) { aviso(x.message); $("pdvMotoboyTel").focus(); return; } }
  const venda = { idCliente: novoIdCliente(), obs: $("pdvObsGeral").value.trim(), itens: pdvCarrinho.map(i => Object.assign({}, i)), tipo: pdvTipo, bairro: pdvTipo === "Delivery" ? pdvBairro : "", motoboy: motoPdv.nome, motoboyTel: motoPdv.telefone, motoboyPago: pdvTipo === "Delivery" && pdvMotoPago === true,
    taxaEntrega: taxaPdv(), desconto: descontoPdv(), cupom: pdvCupom ? pdvCupom.codigo : "", recebido: recebido, momentoCliente: agoraCerta(),
    pagamentos: formas.map(f => ({ forma: f, valor: f === "Dinheiro" ? Math.max(0, Math.round((total - outras) * 100) / 100) : lerMoeda(pdvPag[f]) || 0 })) };
  const b = $("pdvFinalizar"); b.disabled = true;
  let r = null, offline = false;
  const teste = !pdvOperacao();
  if (teste) { r = null; b.disabled = false; }
  else try { r = (await apiSilenciosa("registrarVenda", { venda: venda, pin: LOGIN.token })).venda; }
  catch (e) {
    if (e instanceof TypeError) { offline = true; venda.offline = true; const f = pdvFila(); f.push(venda); gravarFila(f); }
    else {
      if (/[Cc]upom/.test(e.message)) { pdvCupom = null; desenharCupomPdv("⚠ " + esc(e.message), true); atualizarTotaisPdv(); }
      if (/MODO TESTE/.test(e.message)) { guardarModoPdv(false); conferirCaixaPdv(); }
      if (/Abra o seu caixa|código de funcionário/.test(e.message)) { guardarCaixaPdv({ caixa: null }); mostrarBloqueioPdv({ caixa: null, administrador: /código de funcionário/.test(e.message) }); }
      aviso(e.message); b.disabled = false; return;
    }
  } finally { b.disabled = false; }
  const troco = Math.max(0, recebido - Math.max(0, total - outras));
  const dados = r || { teste: teste, pedido: teste ? "T-" + proxNumTeste() : null, total: total, troco: troco, hora: fmtHoraCurta(agoraCerta()), data: fmtData(agoraCerta()), itens: venda.itens, tipo: venda.tipo, bairro: venda.bairro,
    subtotal: subtotalPdv(), desconto: venda.desconto, cupom: venda.cupom, taxa: venda.taxaEntrega, funcionario: LOGIN.nome, obs: venda.obs, dinheiro: Math.max(0, total - outras),
    pix: lerMoeda(pdvPag.Pix) || 0, debito: lerMoeda(pdvPag["Débito"]) || 0, credito: lerMoeda(pdvPag["Crédito"]) || 0, recebido: recebido };
  pdvCarrinho = []; pdvPag = {}; pdvTipo = "Balcão"; pdvBairro = ""; pdvMotoboy = ""; pdvMotoPago = null; $("pdvMotoboyTel").value = ""; pdvCupom = null; $("pdvCupomBox").open = false; $("pdvObsBox").open = false; $("pdvCupom").value = ""; desenharCupomPdv(); $("pdvObsGeral").value = "";
  mostrarVistaPdv("produtos"); desenharProdutosPdv(); desenharBarraPdv(); atualizarAvisoFila(); atualizarProxNumero();
  if (!offline) setTimeout(() => conferirCaixaPdv(), 300);
  if (teste) { const l = pendTeste(); l.push(Object.assign({ id: "t" + Date.now(), momento: Date.now(), teste: true }, dados)); gravarPendTeste(l); }
  if (!offline) { carregarPendentes(); setTimeout(() => aviso("✔ Pedido nº " + numPed(dados.pedido) + " enviado para Pendentes"), 600); }
  modal(teste ? "🧪 Venda de TESTE " + numPed(dados.pedido) : offline ? "Venda guardada (sem internet)" : "Pedido nº " + numPed(dados.pedido),
    '<div class="pdv-ok"><div class="pdv-ok-num">' + (offline ? "⏳" : "Nº " + numPed(dados.pedido)) + "</div>" +
    (teste ? '<p class="dica" style="color:var(--vermelho)">Modo teste: esta venda <strong>não foi gravada</strong> na planilha nem no caixa.</p>' : "") +
    "<div>Total <strong>" + moeda(dados.total) + "</strong></div>" +
    (dados.troco > 0 ? '<div class="pdv-ok-troco">Troco: <strong>' + moeda(dados.troco) + "</strong></div>" : "") +
    (offline ? '<p class="dica">A venda foi guardada neste aparelho e será enviada sozinha quando a internet voltar.</p>' : "") + "</div>",
    [{ texto: "🖨 Imprimir", acao: () => { imprimirComprovantePdv(dados); return false; } },
     { texto: "📲 WhatsApp", acao: () => { enviarWhatsApp(textoComprovantePdv(dados)); return false; } },
     { texto: "Nova venda", classe: "principal" }]);
  if (imprimirSozinho()) setTimeout(() => imprimirComprovantePdv(dados), 400);
}
function textoComprovantePdv(v) {
  const l = ["*🍗 " + $("nomeEmpresa").textContent + "*", "Pedido" + (v.pedido ? " nº *" + numPed(v.pedido) + "*" : "") + " — " + v.data + " " + v.hora,
    "_Comprovante de pedido (não é documento fiscal)_", ""];
  if (v.teste) l.splice(3, 0, "*🧪 VENDA DE TESTE — NÃO VALE*");
  (v.itens || []).forEach(i => l.push(i.qtd + "x " + i.nome + (i.obs ? " (" + i.obs + ")" : "") + " — " + moeda(i.preco * i.qtd)));
  if (v.obs) l.push("", "📝 Obs.: " + v.obs);
  l.push("");
  if (v.desconto) l.push("Desconto" + (v.cupom ? " (cupom " + v.cupom + ")" : "") + ": − " + moeda(v.desconto));
  if (v.taxa) l.push("Entrega (" + v.bairro + "): " + moeda(v.taxa));
  l.push("*Total: " + moeda(v.total) + "*");
  const pg = [["Dinheiro", v.dinheiro], ["Pix", v.pix], ["Débito", v.debito], ["Crédito", v.credito]].filter(x => x[1] > 0).map(x => x[0] + " " + moeda(x[1]));
  if (pg.length) l.push("Pago: " + pg.join(" + "));
  if (v.troco > 0) l.push("Troco: " + moeda(v.troco));
  l.push("", "Obrigado pela preferência! ❤️");
  return l.join("\n");
}

// ---------------------------------------------------------------- Vendas do dia
let vdDados = null;
const imprimirSozinho = () => { try { return localStorage.getItem("pdv_auto_imprimir") === "1"; } catch (e) { return false; } };
async function abrirVendasDia() {
  $("pdvLargura").value = String(larguraRecibo()); $("pdvMargem").value = String(margemRecibo()); $("pdvLetra").value = String(letraRecibo()); $("pdvViaPedido").checked = viaPedidoLigada(); $("pdvCortarVias").checked = cortarEntreVias(); $("pdvAutoImp").checked = imprimirSozinho();
  if (!$("vdDia").value) $("vdDia").value = diaChave(agoraCerta());
  atualizarAvisoFila(); enviarFilaPdv();
  carregarVendasDia();
}
async function carregarVendasDia() {
  const ul = $("vdLista"); ul.innerHTML = '<li class="vazio">Carregando…</li>';
  try { vdDados = await api("vendasDia", { dia: $("vdDia").value, pin: LOGIN.token }); }
  catch (e) { ul.innerHTML = '<li class="vazio">' + esc(e.message) + "</li>"; $("vdTotais").innerHTML = ""; return; }
  const t = vdDados.totais;
  $("vdTotais").innerHTML = '<div class="pc-cards">' +
    '<div class="pc-card entrou"><span>💰 Vendido</span><strong>' + moeda(t.total) + "</strong></div>" +
    '<div class="pc-card"><span>🧾 Pedidos</span><strong>' + t.qtd + "</strong><small>ticket médio " + moeda(t.qtd ? t.total / t.qtd : 0) + "</small></div></div>" +
    '<p class="dica" style="margin:8px 2px">💵 Dinheiro ' + moeda(t.dinheiro) + " • ⚡ Pix " + moeda(t.pix) + " • 💳 Débito " + moeda(t.debito) + " • 💳 Crédito " + moeda(t.credito) +
    (t.canceladas ? " • ❌ " + t.canceladas + " cancelada(s)" : "") + "</p>";
  if (!vdDados.vendas.length) { ul.innerHTML = '<li class="vazio">Nenhuma venda neste dia.</li>'; return; }
  ul.innerHTML = vdDados.vendas.map(v => '<li class="clicavel pdv-venda' + (v.status === "Cancelada" ? " cancelada" : "") + '" data-vd="' + v.id + '">' +
    '<div class="esc-linha"><strong>Nº ' + numPed(v.pedido) + " • " + v.hora + "</strong><span><strong>" + moeda(v.total) + "</strong>" +
      (ehAdminLogado() ? ' <button class="btn-x vd-excluir" data-vd-excluir="' + v.id + '" title="Excluir venda" aria-label="Excluir venda nº ' + numPed(v.pedido) + '">🗑</button>' : "") + "</span></div>" +
    '<div class="t2" style="font-size:13px">👤 Atendente: ' + esc(v.funcionario || "—") + " • " + (v.tipo === "Delivery" ? "🛵 Delivery" : "🍽 Balcão") + (v.bairro ? " (" + esc(v.bairro) + ")" : "") + (v.status === "Cancelada" ? " • ❌ CANCELADA" : "") + "</div>" +
    '<div style="font-size:13px">' + esc(v.itens.map(i => i.qtd + "x " + i.nome + (i.obs ? " (" + i.obs + ")" : "")).join(", ")) + (v.obs ? "<br>📝 " + esc(v.obs) : "") + "</div></li>").join("");
}
function excluirVendaPdv(v) {
  modal("Excluir o pedido nº " + numPed(v.pedido) + "?",
    "<p><strong>Nº " + numPed(v.pedido) + " • " + esc(v.hora) + " • " + moeda(v.total) + "</strong><br>" + esc(v.funcionario) + " — " + esc(v.itens.map(i => i.qtd + "x " + i.nome).join(", ")) + "</p>" +
    '<div class="alerta-caixa">⚠ A venda sai das Vendas do dia, dos totais e do Painel. Uma <strong>cópia completa</strong> fica na aba <strong>VendasExcluidas</strong> e a exclusão vai para o Histórico com a justificativa.</div>' +
    '<div class="campo"><label for="mVdExcMotivo">Justificativa (obrigatória)</label><textarea id="mVdExcMotivo" rows="2" maxlength="300" placeholder="Ex.: venda de teste / lançada em duplicidade"></textarea></div>',
    [{ texto: "Cancelar" }, { texto: "🗑 Excluir venda", classe: "perigo", acao: async () => {
      const motivo = $("mVdExcMotivo").value.trim();
      if (motivo.length < 5) throw new Error("Escreva a justificativa (mínimo 5 letras)");
      await api("excluirVenda", { id: v.id, motivo: motivo });
      aviso("Pedido nº " + numPed(v.pedido) + " excluído"); carregarVendasDia(); atualizarProxNumero();
    } }]);
}
function detalheVenda(id) {
  const v = vdDados.vendas.find(x => x.id === Number(id)); if (!v) return;
  const botoes = [{ texto: "🖨 Imprimir", acao: () => { imprimirComprovantePdv(v); return false; } },
    { texto: "📲 WhatsApp", acao: () => { enviarWhatsApp(textoComprovantePdv(v)); return false; } }];
  if (ehAdminLogado() && v.status !== "Cancelada") botoes.push({ texto: "Cancelar venda", classe: "perigo", acao: () => { setTimeout(() => cancelarVendaPdv(v), 50); } });
  if (ehAdminLogado()) botoes.push({ texto: "🗑 Excluir", classe: "perigo", acao: () => { setTimeout(() => excluirVendaPdv(v), 50); } });
  botoes.push({ texto: "Fechar", classe: "principal" });
  modal("Pedido nº " + numPed(v.pedido) + " — " + v.hora,
    "<p>👤 Atendente: " + esc(v.funcionario || "—") + " • " + (v.tipo === "Delivery" ? "🛵 Delivery" : "🍽 Balcão") + (v.bairro ? " (" + esc(v.bairro) + ")" : "") + "</p>" +
    '<ul class="lista">' + v.itens.map(i => "<li><span>" + i.qtd + "x " + esc(i.nome) + (i.obs ? " <small>(" + esc(i.obs) + ")</small>" : "") + "</span><strong>" + moeda(i.preco * i.qtd) + "</strong></li>").join("") + "</ul>" +
    '<div class="resumo-caixa">' + (v.desconto ? '<div class="linha-cx"><span>Desconto</span><span>− ' + moeda(v.desconto) + "</span></div>" : "") +
    (v.taxa ? '<div class="linha-cx"><span>Entrega</span><span>' + moeda(v.taxa) + "</span></div>" : "") +
    '<div class="linha-cx"><span>Total</span><strong>' + moeda(v.total) + "</strong></div>" +
    [["💵 Dinheiro", v.dinheiro], ["⚡ Pix", v.pix], ["💳 Débito", v.debito], ["💳 Crédito", v.credito]].filter(x => x[1] > 0).map(x => '<div class="linha-cx"><span>' + x[0] + "</span><span>" + moeda(x[1]) + "</span></div>").join("") +
    (v.troco ? '<div class="linha-cx"><span>Troco</span><span>' + moeda(v.troco) + "</span></div>" : "") + "</div>" +
    (v.obs ? '<p>📝 <strong>Obs.:</strong> ' + esc(v.obs) + "</p>" : "") +
    (v.status === "Cancelada" ? '<div class="alerta-caixa">❌ Cancelada: ' + esc(v.cancelamento) + "</div>" : ""), botoes);
}
function cancelarVendaPdv(v) {
  modal("Cancelar pedido nº " + numPed(v.pedido), '<p>Total ' + moeda(v.total) + ". A venda continua no histórico, marcada como cancelada, e sai dos totais.</p>" +
    '<div class="campo"><label>Motivo (obrigatório)</label><textarea id="mVdMotivo" rows="3" maxlength="300"></textarea></div>',
    [{ texto: "Voltar" }, { texto: "Cancelar venda", classe: "perigo", acao: async () => {
      const m = $("mVdMotivo").value.trim(); if (m.length < 5) throw new Error("Escreva o motivo (mínimo 5 letras)");
      await api("cancelarVenda", { id: v.id, motivo: m }); aviso("Venda cancelada"); carregarVendasDia();
    } }]);
}

// ---------------------------------------------------------------- Produtos (administrador)
let prodTodos = [];
function desenharModoPdvAdmin() {
  const op = pdvOperacao();
  $("prodModo").innerHTML = '<div class="linha-cx"><span><strong>Nova venda:</strong> ' + (op ? '<span class="dif-pos">✅ EM OPERAÇÃO</span><br><small class="t2">Grava na planilha, só vende com caixa aberto e entra no fechamento.</small>'
    : '<span class="dif-neg">🧪 MODO TESTE</span><br><small class="t2">Nada é gravado na planilha nem no caixa. Use para ajustar produtos, preços e impressão.</small>') + "</span></div>" +
    '<button class="btn largo ' + (op ? "" : "principal") + '" id="prodModoBtn" style="margin-top:8px">' + (op ? "🧪 Voltar para modo teste" : "✅ Colocar em operação") + "</button>";
  $("prodModoBtn").onclick = () => modal(op ? "Voltar para modo teste?" : "Colocar a Nova venda em operação?",
    op ? "<p>As vendas deixam de ser gravadas e não entram mais no fechamento do caixa.</p>"
      : "<p>A partir de agora:</p><ul><li>as vendas são <strong>gravadas na planilha</strong>;</li><li>só vende quem estiver com o <strong>caixa aberto</strong>;</li><li>o fechamento puxa sozinho dinheiro, Pix, débito e crédito — alterar exige <strong>justificativa</strong>.</li></ul>",
    [{ texto: "Cancelar" }, { texto: op ? "Voltar para teste" : "Colocar em operação", classe: "principal", acao: async () => {
      try { const r = await api("modoPdv", { operacao: !op }); guardarModoPdv(r.pdvOperacao); caixaPdvMudou(); desenharModoPdvAdmin(); aviso(r.pdvOperacao ? "Nova venda em operação ✔" : "Nova venda em modo teste"); }
      catch (e) { aviso(e.message); }
    } }]);
}
// ---------------------------------------------------------------- Pedidos pendentes (aguardando entrega)
let pdvPendentes = [];
function pendTeste() { try { return JSON.parse(localStorage.getItem("pdv_pend_teste") || "[]"); } catch (e) { return []; } }
function gravarPendTeste(l) { try { localStorage.setItem("pdv_pend_teste", JSON.stringify(l)); } catch (e) {} }
function htmlBotaoPendentes() {
  const n = pdvPendentes.length;
  return '<button id="pdvPendBtn" class="btn pdv-pend-topo' + (n ? "" : " zero") + '" title="Pedidos pendentes">📋 Pendentes <b>' + n + "</b></button>";
}
function atualizarBotaoPendentes() { const b = $("pdvPendTopo"); if (b) b.innerHTML = htmlBotaoPendentes(); }
async function carregarPendentes() {
  // sempre busca na planilha (vale para o administrador sem caixa) e junta os pedidos de teste deste aparelho
  try { pdvPendentes = (await apiSilenciosa("pedidosPendentes", { pin: LOGIN.token })).pedidos.concat(pendTeste()); }
  catch (e) { if (!pdvPendentes.length) pdvPendentes = pendTeste(); }
  atualizarBotaoPendentes();
  if (location.hash === "#pendentes" || location.hash === "#pendentesadmin") desenharPendentes();
}
async function abrirPendentes() { desenharPendentes(); await carregarPendentes(); }
function formaPagPendente(v) {
  return [["Dinheiro", v.dinheiro], ["Pix", v.pix], ["Débito", v.debito], ["Crédito", v.credito]].filter(x => Number(x[1]) > 0).map(x => x[0]).join(" + ") || "—";
}
function desenharPendentes() {
  const ul = $(location.hash === "#pendentesadmin" ? "pendListaAdm" : "pendLista"); if (!ul) return;
  if (!pdvPendentes.length) { ul.innerHTML = '<p class="vazio">✔ Nenhum pedido pendente.</p>'; return; }
  const agora = agoraCerta().getTime ? agoraCerta().getTime() : Date.now();
  ul.innerHTML = (pdvPendentes.some(v => v.teste) ? '<p class="dica" style="color:var(--vermelho)">🧪 Pedidos de teste ficam só neste aparelho.</p>' : "") +
    pdvPendentes.map((v, i) => {
      const min = Math.max(0, Math.round((agora - Number(v.momento || agora)) / 60000)), cor = min >= 15 ? "#C62828" : min >= 5 ? "#FB8C00" : "#9E9E9E";
      return '<div class="painel pend-card" style="border-left-color:' + cor + '"><div class="pend-topo"><span class="pend-num">Nº ' + esc(numPed(v.pedido)) + "</span>" +
        '<span class="t2">' + esc(v.hora || "") + " · <b" + (min >= 15 ? ' style="color:#C62828"' : "") + ">" + (min < 1 ? "agora" : "há " + min + " min") + "</b></span></div>" +
        '<div style="margin:2px 0 6px"><span class="chip-mini">' + (v.tipo === "Delivery" ? "🛵 Delivery" + (v.bairro ? " · " + esc(v.bairro) : "") : "🍽 Balcão") + '</span> <span class="t2" style="font-size:13px">' + moeda(v.total) + " · " + esc(formaPagPendente(v)) + "</span></div>" +
        (v.itens || []).map(it => '<div class="pend-item">' + esc(String(it.qtd)) + "x " + esc(it.nome) + "</div>" + (it.obs ? '<div class="pend-obs">→ ' + esc(it.obs) + "</div>" : "")).join("") +
        (v.obs ? '<div class="pend-obs">Obs.: ' + esc(v.obs) + "</div>" : "") +
        '<div class="pend-bts"><button class="btn pend-ok" data-pend-ok="' + i + '">✅ Entregue</button><button class="btn pend-cancel" data-pend-cancel="' + i + '">✖ Cancelar</button></div>' +
        '<button class="btn largo pend-via" data-pend-via="' + i + '">🖨 Imprimir via da cozinha</button></div>';
    }).join("");
}
function resumoItensPend(v) { return (v.itens || []).map(it => "<b>" + esc(String(it.qtd)) + "x " + esc(it.nome) + "</b>" + (it.obs ? " (" + esc(it.obs) + ")" : "")).join("<br>"); }
function pedidoEntregue(i) {
  const v = pdvPendentes[i]; if (!v) return;
  modal("Pedido nº " + numPed(v.pedido) + " entregue?", '<p style="margin-top:0">' + resumoItensPend(v) + '</p><p class="t2">Ele sai da lista de pendentes.</p>',
    [{ texto: "Voltar" }, { texto: "✅ Sim, entregue", classe: "principal", acao: async () => {
      if (v.teste) gravarPendTeste(pendTeste().filter(x => x.id !== v.id));
      else await api("pedidoEntregue", { pin: LOGIN.token, id: v.id });
      aviso("Pedido nº " + numPed(v.pedido) + " entregue ✔"); carregarPendentes();
    } }]);
}
function pedidoCancelar(i) {
  const v = pdvPendentes[i]; if (!v) return;
  modal("Cancelar o pedido nº " + numPed(v.pedido) + "?",
    '<p style="margin-top:0">' + resumoItensPend(v) + '<br><span class="t2">' + moeda(v.total) + " · pago no " + esc(formaPagPendente(v)) + "</span></p>" +
    '<label style="font-weight:700">Como o dinheiro foi devolvido? (obrigatório)</label>' +
    '<div class="pend-dev" id="mPendDev"><button class="forma-btn" data-forma="Estorno">💳 Estornado (cartão)</button><button class="forma-btn" data-forma="Dinheiro">💵 Em dinheiro (sai da gaveta)</button><button class="forma-btn" data-forma="Pix">⚡ No Pix</button></div>' +
    '<div class="campo"><label for="mPendMot">Motivo (obrigatório)</label><input id="mPendMot" maxlength="200" placeholder="Ex.: cliente desistiu"></div>',
    [{ texto: "Voltar" }, { texto: "✖ Confirmar cancelamento", classe: "perigo", acao: async () => {
      const sel = $("mPendDev").querySelector(".ativo"), mot = $("mPendMot").value.trim();
      if (!sel) throw new Error("Informe como o dinheiro foi devolvido");
      if (mot.length < 5) throw new Error("Escreva o motivo (mínimo 5 letras)");
      if (v.teste) gravarPendTeste(pendTeste().filter(x => x.id !== v.id));
      else await api("pedidoCancelar", { pin: LOGIN.token, id: v.id, devolucao: sel.dataset.forma, motivo: mot });
      aviso("Pedido nº " + numPed(v.pedido) + " cancelado"); carregarPendentes();
      if (typeof caixaPdvMudou === "function") caixaPdvMudou();
    } }]);
  $("mPendDev").querySelectorAll(".forma-btn").forEach(b => b.onclick = () => $("mPendDev").querySelectorAll(".forma-btn").forEach(x => x.classList.toggle("ativo", x === b)));
}
document.addEventListener("click", e => {
  const t = e.target && e.target.closest ? e.target.closest("#pdvPendBtn,[data-pend-ok],[data-pend-cancel],[data-pend-via]") : null; if (!t) return;
  if (t.id === "pdvPendBtn") location.hash = "pendentes";
  else if (t.dataset.pendVia !== undefined) { const v = pdvPendentes[Number(t.dataset.pendVia)]; if (v) imprimirComprovantePdv(v, true); }
  else if (t.dataset.pendOk !== undefined) pedidoEntregue(Number(t.dataset.pendOk));
  else if (t.dataset.pendCancel !== undefined) pedidoCancelar(Number(t.dataset.pendCancel));
});
setInterval(() => { if ((location.hash === "#pdv" || location.hash === "#pendentes" || location.hash === "#pendentesadmin") && document.visibilityState === "visible" && temIdentidade()) carregarPendentes(); }, 60000);

// ---------------------------------------------------------------- Cupons (administrador)
let cupLista = [], cupHoje = "";
const dataBR = d => { const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}:\d{2}))?/); return m ? m[3] + "/" + m[2] + "/" + m[1] + (m[4] ? " às " + m[4] : "") : ""; };
function situacaoCupom(c) {
  if (!c.ativo) return ["Desativado", "c-cinza"];
  if (c.validade && cupHoje > c.validade) return ["Vencido", "c-vermelho"];
  if (c.limite && c.usos >= c.limite) return ["Limite atingido", "c-laranja"];
  return ["Ativo", "c-verde"];
}
async function abrirCupons() {
  const ul = $("cupLista"); ul.innerHTML = '<li class="vazio">Carregando…</li>';
  try { const r = await api("cupons"); cupLista = r.cupons; cupHoje = r.hoje; } catch (e) { ul.innerHTML = '<li class="vazio">' + esc(e.message) + "</li>"; return; }
  if (!cupLista.length) { ul.innerHTML = '<li class="vazio">Nenhum cupom cadastrado. Toque em "+ Novo cupom".</li>'; return; }
  const ordem = c => ({ "Ativo": 0, "Limite atingido": 1, "Vencido": 2, "Desativado": 3 })[situacaoCupom(c)[0]];
  cupLista.sort((x, y) => ordem(x) - ordem(y) || y.id - x.id);
  ul.innerHTML = cupLista.map(c => { const [sit, cls] = situacaoCupom(c);
    return '<li class="cupom-item"><div><strong>🎟 ' + esc(c.codigo) + '</strong> <span class="chip-sit ' + cls + '">' + sit + "</span><br>" +
      '<span class="t2">' + (c.tipo === "Valor" ? moeda(c.valor) : String(c.valor).replace(".", ",") + "%") + " de desconto • " + (c.validade ? "válido até " + dataBR(c.validade) : "sem validade") +
      " • usado " + c.usos + (c.limite ? " de " + c.limite : "") + " vez(es)" + (c.limite ? "" : " (sem limite)") + "</span>" + (c.obs ? '<br><small class="t2">' + esc(c.obs) + "</small>" : "") + "</div>" +
      '<div class="barra-acoes" style="margin:6px 0 0">' + (sit === "Vencido" || sit === "Limite atingido" ? '<button class="btn principal" data-cup-renovar="' + c.id + '">📅 Renovar</button>' : "") + '<button class="btn" data-cup-editar="' + c.id + '">✏ Editar</button><button class="btn perigo" data-cup-excluir="' + c.id + '">🗑</button></div></li>'; }).join("");
}
function editarCupom(c) {
  c = c || { tipo: "Porcentagem", ativo: true };
  modal(c.id ? "Editar cupom" : "Novo cupom",
    '<div class="campo"><label for="mCupCod">Código do cupom</label><input id="mCupCod" maxlength="40" autocapitalize="off" value="' + esc(c.codigo || "") + '" placeholder="Ex.: menos15%"></div>' +
    '<label>Tipo de desconto</label><div class="afz-botoes" id="mCupTipo"><button class="forma-btn' + (c.tipo !== "Valor" ? " ativo" : "") + '" data-forma="Porcentagem">% Porcentagem</button><button class="forma-btn' + (c.tipo === "Valor" ? " ativo" : "") + '" data-forma="Valor">R$ Valor fixo</button></div>' +
    '<div class="campo"><label for="mCupVal" id="mCupValRot">' + (c.tipo === "Valor" ? "Valor do desconto (R$)" : "Porcentagem (%)") + '</label><input id="mCupVal" inputmode="decimal" value="' + (c.valor ? esc(String(c.valor).replace(".", ",")) : "") + '" placeholder="' + (c.tipo === "Valor" ? "10,00" : "15") + '"></div>' +
    '<div class="campo"><label for="mCupAte">Válido até — data e hora (em branco = sem validade)</label><input id="mCupAte" type="datetime-local" value="' + esc(String(c.validade || "").replace(" ", "T")) + '"></div>' +
    '<label class="check"><input type="checkbox" id="mCupSemLim"' + (c.limite ? "" : " checked") + '> Pode usar sem limite</label>' +
    '<div class="campo' + (c.limite ? "" : " oculto") + '" id="mCupLimBox"><label for="mCupLim">Quantas vezes pode ser usado</label><input id="mCupLim" type="number" min="1" value="' + (c.limite || "") + '" placeholder="Ex.: 50"></div>' +
    (c.id ? '<p class="t2">Já usado ' + c.usos + ' vez(es).</p><label class="check"><input type="checkbox" id="mCupAtivo"' + (c.ativo ? " checked" : "") + "> Cupom ativo</label>" : "") +
    '<div class="campo"><label for="mCupObs">Observação (opcional)</label><input id="mCupObs" maxlength="200" value="' + esc(c.obs || "") + '" placeholder="Ex.: promoção de fim de ano"></div>',
    [{ texto: "Cancelar" }, { texto: "Salvar cupom", classe: "principal", acao: async () => {
      const tipo = $("mCupTipo").querySelector(".ativo").dataset.forma, semLim = $("mCupSemLim").checked;
      const valor = lerMoeda($("mCupVal").value);
      if (!$("mCupCod").value.trim()) throw new Error("Digite o código do cupom");
      if (isNaN(valor) || valor <= 0) throw new Error("Digite o desconto");
      if (!semLim && !(Number($("mCupLim").value) >= 1)) throw new Error("Digite quantas vezes o cupom pode ser usado");
      await api("salvarCupom", { cupom: { id: c.id, codigo: $("mCupCod").value.trim(), tipo: tipo, valor: valor, validade: $("mCupAte").value, limite: semLim ? 0 : Number($("mCupLim").value),
        ativo: $("mCupAtivo") ? $("mCupAtivo").checked : true, obs: $("mCupObs").value.trim() } });
      aviso("Cupom salvo ✔"); abrirCupons();
    } }]);
  $("mCupTipo").querySelectorAll(".forma-btn").forEach(b => b.onclick = () => {
    $("mCupTipo").querySelectorAll(".forma-btn").forEach(x => x.classList.toggle("ativo", x === b));
    $("mCupValRot").textContent = b.dataset.forma === "Valor" ? "Valor do desconto (R$)" : "Porcentagem (%)";
  });
  $("mCupSemLim").onchange = () => $("mCupLimBox").classList.toggle("oculto", $("mCupSemLim").checked);
}
function excluirCupom(c) {
  modal("Excluir cupom?", "<p>🎟 <strong>" + esc(c.codigo) + "</strong> — usado " + c.usos + " vez(es). As vendas que já usaram continuam registradas.</p>",
    [{ texto: "Cancelar" }, { texto: "🗑 Excluir", classe: "perigo", acao: async () => { await api("excluirCupom", { id: c.id }); aviso("Cupom excluído"); abrirCupons(); } }]);
}
document.addEventListener("click", e => {
  const t = e.target && e.target.closest ? e.target.closest("[data-cup-editar],[data-cup-excluir],[data-cup-renovar],#cupNovo") : null; if (!t) return;
  if (t.id === "cupNovo") editarCupom(null);
  else if (t.dataset.cupRenovar) {
    const c = cupLista.find(x => x.id === Number(t.dataset.cupRenovar)), [sit] = situacaoCupom(c);
    editarCupom(c);
    setTimeout(() => { const el = sit === "Vencido" ? $("mCupAte") : $("mCupLim"); if (el) { el.focus(); el.scrollIntoView({ block: "center" }); el.style.borderColor = "var(--marca)"; } }, 80);
  }
  else if (t.dataset.cupEditar) editarCupom(cupLista.find(c => c.id === Number(t.dataset.cupEditar)));
  else if (t.dataset.cupExcluir) excluirCupom(cupLista.find(c => c.id === Number(t.dataset.cupExcluir)));
});
async function abrirProdutos() {
  desenharModoPdvAdmin();
  apiSilenciosa("info").then(r => { if (r.pdvOperacao !== undefined) { guardarModoPdv(r.pdvOperacao); desenharModoPdvAdmin(); } }).catch(() => {});
  const ul = $("prodLista"); ul.innerHTML = '<li class="vazio">Carregando…</li>';
  try { prodTodos = (await api("produtosTodos")).produtos; } catch (e) { ul.innerHTML = '<li class="vazio">' + esc(e.message) + "</li>"; return; }
  redesenharProdutos();
}
function redesenharProdutos() {
  const ul = $("prodLista");
  if (!prodTodos.length) { ul.innerHTML = '<li class="vazio">Nenhum produto. Toque em "+ Adicionar produto".</li>'; return; }
  let cat = null, html = "";
  const busca = ($("prodBusca").value || "").trim().toLowerCase();
  prodTodos.filter(p => !busca || (p.produto + " " + p.categoria).toLowerCase().includes(busca)).forEach(p => {
    if (p.categoria !== cat) { cat = p.categoria; html += '<li class="pdv-cat-titulo">' + esc(cat) + "</li>"; }
    html += '<li class="prod-linha"><div class="prod-info"><span>' + esc(p.produto) + (p.ativo ? "" : ' <small class="t2">(inativo)</small>') + "</span><strong>" + moeda(p.preco) + "</strong></div>" +
      '<div class="prod-acoes"><button class="btn" data-prod-valor="' + p.id + '">💲 Alterar valor</button><button class="btn" data-prod="' + p.id + '">✏️ Editar</button><button class="btn perigo" data-prod-excluir="' + p.id + '">🗑 Excluir</button></div></li>';
  });
  ul.innerHTML = html;
}
function alterarValorProduto(p) {
  modal("Alterar valor — " + p.produto, '<p class="t2">Valor atual: <strong>' + moeda(p.preco) + "</strong></p>" +
    '<label for="mPrNovoValor">Novo valor (R$)</label><input id="mPrNovoValor" inputmode="decimal" value="' + String(p.preco.toFixed(2)).replace(".", ",") + '" style="font-size:22px;font-weight:700">',
    [{ texto: "Cancelar" }, { texto: "Salvar valor", classe: "principal", acao: async () => {
      const v = lerMoeda($("mPrNovoValor").value);
      if (isNaN(v) || v < 0) throw new Error("Digite um valor válido");
      await api("salvarProduto", { produto: Object.assign({}, p, { preco: v }) });
      aviso("Valor de " + p.produto + " alterado para " + moeda(v)); abrirProdutos();
    } }]);
  setTimeout(() => { const i = $("mPrNovoValor"); if (i) { i.focus(); i.select(); } }, 80);
}
function excluirProduto(p) {
  modal("Excluir produto?", "<p>Excluir <strong>" + esc(p.produto) + "</strong> (" + moeda(p.preco) + ")?</p>" +
    '<p class="dica">Ele sai do PDV. As vendas já feitas com ele continuam no histórico. Se for só por um tempo, prefira <strong>Editar → desmarcar "Ativo"</strong>.</p>',
    [{ texto: "Cancelar" }, { texto: "🗑 Excluir", classe: "perigo", acao: async () => {
      await api("excluirProduto", { id: p.id }); aviso("Produto excluído"); abrirProdutos();
    } }]);
}
function editarProduto(p, modelo, depois) {
  const v = p || Object.assign({ produto: "", categoria: "", preco: "", ordem: 0, ativo: true }, modelo || {});
  const cats = [...new Set(prodTodos.map(x => x.categoria))];
  modal(p ? "Editar produto" : "Novo produto",
    '<div class="campo"><label>Nome</label><input id="mPrNome" maxlength="80" value="' + esc(v.produto) + '" placeholder="Ex.: Balde 10 pedaços"></div>' +
    '<div class="linha"><div><label>Categoria</label><input id="mPrCat" list="mPrCats" maxlength="40" value="' + esc(v.categoria) + '" placeholder="Ex.: Baldes"></div>' +
    '<div><label>Preço (R$)</label><input id="mPrPreco" inputmode="decimal" value="' + (v.preco === "" ? "" : String(v.preco).replace(".", ",")) + '"></div></div>' +
    '<datalist id="mPrCats">' + cats.map(c => '<option value="' + esc(c) + '">').join("") + "</datalist>" +
    '<div class="campo" style="margin-top:8px"><label>Ordem na tela (menor aparece primeiro)</label><input id="mPrOrdem" type="number" value="' + (Number(v.ordem) || 0) + '" style="max-width:120px"></div>' +
    '<label class="check"><input type="checkbox" id="mPrAtivo"' + (v.ativo ? " checked" : "") + "> Ativo (aparece no PDV)</label>",
    [{ texto: "Cancelar" }, { texto: "Salvar", classe: "principal", acao: async () => {
      const preco = lerMoeda($("mPrPreco").value);
      if (!$("mPrNome").value.trim()) throw new Error("Informe o nome");
      if (isNaN(preco) || preco < 0) throw new Error("Informe o preço");
      await api("salvarProduto", { produto: { id: p ? p.id : 0, produto: $("mPrNome").value, categoria: $("mPrCat").value, preco: preco, ordem: $("mPrOrdem").value, ativo: $("mPrAtivo").checked } });
      aviso("Produto salvo"); if (depois) depois(); else abrirProdutos();
    } }]);
}

// ---------------------------------------------------------------- Registro do módulo
registrarModulo({
  icones: {
    grafico: "M5,9.2h3V19H5V9.2zM10.6,5h2.8v14h-2.8V5zM16.2,13H19v6h-2.8V13z",
    pdv: "M7,18C5.9,18 5,18.9 5,20s0.9,2 2,2 2,-0.9 2,-2 -0.9,-2 -2,-2zM1,2v2h2l3.6,7.59 -1.35,2.45C4.52,15.37 5.48,17 7,17h12v-2H7l1.1,-2h7.45c0.75,0 1.41,-0.41 1.75,-1.03l3.58,-6.49A1,1 0 0,0 20,4H5.21l-0.94,-2H1zM17,18c-1.1,0 -2,0.9 -2,2s0.9,2 2,2 2,-0.9 2,-2 -0.9,-2 -2,-2z",
    recibo: "M18,17H6v-2h12v2zM18,13H6v-2h12v2zM18,9H6V7h12v2zM3,22l1.5,-1.5L6,22l1.5,-1.5L9,22l1.5,-1.5L12,22l1.5,-1.5L15,22l1.5,-1.5L18,22l1.5,-1.5L21,22V2l-1.5,1.5L18,2l-1.5,1.5L15,2l-1.5,1.5L12,2l-1.5,1.5L9,2 7.5,3.5 6,2 4.5,3.5 3,2v20z",
    etiqueta: "M21.41,11.58l-9,-9C12.05,2.22 11.55,2 11,2H4c-1.1,0 -2,0.9 -2,2v7c0,0.55 0.22,1.05 0.59,1.42l9,9c0.36,0.36 0.86,0.58 1.41,0.58s1.05,-0.22 1.41,-0.59l7,-7c0.37,-0.36 0.59,-0.86 0.59,-1.41s-0.23,-1.06 -0.59,-1.42zM5.5,7C4.67,7 4,6.33 4,5.5S4.67,4 5.5,4 7,4.67 7,5.5 6.33,7 5.5,7z",
  },
  html: `
  <section id="tela-vendas" class="oculto"><div id="gradeVendas" class="grade"></div><div class="pdv-fila alerta-caixa oculto" style="margin-top:12px"></div></section>
  <section id="tela-pdv" class="oculto">
    <div class="pdv-fila alerta-caixa oculto"></div>
    <div id="pdvTesteFaixa" class="pdv-teste-faixa oculto">🧪 <strong>MODO TESTE</strong> — as vendas não são gravadas na planilha nem no caixa</div>
    <div id="pdvBloqueio" class="pdv-bloqueio oculto"></div>
    <div id="pdvVistaProdutos">
      <div id="pdvCaixaBarra" class="pdv-caixa-barra oculto"></div>
      <div class="pdv-topo"><span><span id="pdvProxNum" class="t2"></span></span><div class="pdv-topo-bts"><span id="pdvPendTopo"></span><button class="btn" id="pdvLayoutBtn"></button></div></div>
      <input id="pdvBusca" placeholder="🔎 Procurar produto ou digitar o código" autocomplete="off">
      <div class="pdv-corpo">
        <div id="pdvCats" class="pdv-cats"></div>
        <div class="pdv-meio">
          <div id="pdvGrade" class="pdv-grade"></div>
          <div id="pdvResumo" class="painel pdv-resumo oculto"></div>
        </div>
        <div id="pdvPainel" class="pdv-painel oculto"></div>
      </div>
      <div id="pdvBarra" class="pdv-barra oculto"><span id="pdvBarraTxt"></span><button class="btn principal" id="pdvIrPagar">Pagar →</button></div>
    </div>
    <div id="pdvVistaPagar" class="oculto pdv-pagar">
      <button class="btn" id="pdvVoltar">← Adicionar mais itens</button>
      <div class="painel pag-topo" style="margin-top:10px">
        <div class="pag-total"><span id="pdvResumoQtd" class="t2"></span><strong id="pdvTotalGrande">R$ 0,00</strong></div>
        <div id="pdvTotais" class="resumo-caixa pag-detalhe"></div>
        <div class="pdv-formas pag-formas">${FORMAS_PAG.map(f => '<button data-pdv-forma="' + f[0] + '">' + f[1] + " " + f[0] + "</button>").join("")}</div>
        <small class="t2">Toque em mais de uma forma para dividir o pagamento.</small>
        <div id="pdvValores"></div>
        <div id="pdvRapidos" class="pag-rapidos"></div>
        <div id="pdvTroco" class="pdv-troco-caixa"></div>
      </div>
      <div class="painel">
        <h3 class="secao-titulo" style="margin-top:0">🧾 Pedido</h3><ul id="pdvItens" class="lista pdv-itens"></ul>
        <div class="pdv-opcoes" style="margin-top:8px"><button data-pdv-tipo="Balcão">🏪 Balcão</button><button data-pdv-tipo="Delivery">🛵 Delivery</button></div>
        <div id="pdvDelivery" class="oculto" style="margin-top:8px"><select id="pdvBairro"></select><div class="linha" style="margin-top:6px"><div><input id="pdvMotoboy" maxlength="40" autocomplete="off" placeholder="🛵 Nome do motoboy"></div><div><input id="pdvMotoboyTel" type="tel" inputmode="tel" maxlength="20" placeholder="📞 Telefone (obrigatório)"></div></div>
          <div id="pdvMotoChips"></div>
          <small class="t2">Nome e telefone em branco = definir o motoboy depois.</small>
          <div class="afz-botoes" id="pdvMotoPag" style="margin-top:6px"><span class="t2" style="align-self:center;font-size:13px">Taxa do motoboy:</span><button class="forma-btn" data-moto-pag="true">✅ Pago na hora</button><button class="forma-btn" data-moto-pag="false">⏳ Fica a pagar</button></div></div>
        <details id="pdvCupomBox" class="pag-recolhe"><summary>🎟 Tenho cupom de desconto</summary>
          <div class="cupom-linha" id="pdvCupomLinha" style="margin-top:6px"><input id="pdvCupom" maxlength="40" autocomplete="off" autocapitalize="off" placeholder="Digite o cupom (ex.: menos15%)"><button class="btn" id="pdvCupomAplicar">Aplicar</button></div>
          <div id="pdvCupomInfo"></div></details>
        <details id="pdvObsBox" class="pag-recolhe"><summary>📝 Adicionar observação do pedido</summary>
          <textarea id="pdvObsGeral" rows="2" maxlength="300" placeholder="Ex.: entregar no balcão 3, troco para R$ 100" style="margin-top:6px"></textarea></details>
        <button class="btn largo perigo" id="pdvLimpar" style="margin-top:10px">Limpar pedido</button>
      </div>
      <div class="pag-fixo"><button class="btn principal largo" id="pdvFinalizar">✔ Finalizar venda</button></div>
    </div>
  </section>
  <section id="tela-painelvendas" class="oculto">
    <div class="pv-abas" id="pvAbas"><button data-pv="hoje" class="ativo">Hoje</button><button data-pv="7d">7 dias</button><button data-pv="30d">30 dias</button></div>
    <div id="pvConteudo"><p class="vazio">Carregando…</p></div>
  </section>
  <section id="tela-vendasdia" class="oculto">
    <div class="pdv-fila alerta-caixa oculto"></div>
    <div class="painel"><label for="vdDia">Dia</label><input type="date" id="vdDia">
      <details style="margin-top:10px"><summary><strong>🖨 Impressora deste aparelho</strong></summary>
        <div class="linha" style="margin-top:8px"><div><label for="pdvLargura">Largura da bobina</label><select id="pdvLargura"><option value="80">80 mm (Epson NFC-e)</option><option value="58">58 mm</option></select></div></div>
        <div class="linha" style="margin-top:8px">
          <div><label for="pdvMargem">Margem nas bordas</label><select id="pdvMargem"><option value="3">3 mm</option><option value="4">4 mm</option><option value="5">5 mm</option><option value="6">6 mm</option><option value="7">7 mm</option><option value="8">8 mm</option><option value="10">10 mm</option></select></div>
          <div><label for="pdvLetra">Tamanho da letra</label><select id="pdvLetra"><option value="85">Pequena</option><option value="100">Normal</option><option value="115">Grande</option></select></div>
        </div>
        <p class="dica">Se as letras saírem cortadas nas bordas, aumente a margem e toque em "Imprimir teste".</p>
        <label class="check"><input type="checkbox" id="pdvViaPedido"> Imprimir também a via do pedido (nº grande + itens, sem preço)</label>
        <label class="check" style="margin-left:22px"><input type="checkbox" id="pdvCortarVias"> Cortar o papel entre as duas vias</label>
        <label class="check"><input type="checkbox" id="pdvAutoImp"> Imprimir sozinho ao finalizar a venda</label>
        <button class="btn largo" id="pdvTesteImp">Imprimir teste</button>
      </details></div>
    <div id="vdTotais"></div>
    <ul id="vdLista" class="lista"></ul>
  </section>
  <section id="tela-pendentes" class="oculto">
    <p class="dica" style="margin:0 0 10px">Pedidos aguardando entrega, do mais antigo para o mais novo.</p>
    <div id="pendLista"></div>
  </section>
  <section id="tela-pendentesadmin" class="oculto">
    <p class="dica" style="margin:0 0 10px">Pedidos de todos os caixas aguardando entrega. Atualiza sozinho a cada minuto.</p>
    <div id="pendListaAdm"></div>
  </section>
  <section id="tela-cupons" class="oculto">
    <div class="painel"><p class="dica" style="margin-top:0">Crie cupons com desconto em <strong>%</strong> ou <strong>valor fixo</strong>, data de validade e limite de usos. Na venda, a funcionária digita o código no campo "Cupom de desconto".</p>
      <button class="btn principal largo" id="cupNovo">+ Novo cupom</button></div>
    <ul id="cupLista" class="lista"></ul>
  </section>
  <section id="tela-produtos" class="oculto">
    <div class="painel" id="prodModo"></div>
    <button class="btn principal largo" id="prodNovo">+ Adicionar produto</button>
    <p class="dica">Produtos ativos aparecem no PDV, separados pela categoria. Só o administrador vê esta tela.</p>
    <input id="prodBusca" placeholder="🔎 Procurar produto" autocomplete="off" style="margin-bottom:8px">
    <ul id="prodLista" class="lista"></ul>
  </section>`,
  // "Vender" abre direto a Nova venda: abrir caixa, + Gasto e Fechar caixa ficam na barra do caixa
  inicio: { tela: "pdv", titulo: "Vender", cor: "#C62828", icone: "pdv", admin: false, abrir: abrirPdv },
  telas: [
    { tela: "painelvendas", titulo: "Painel de vendas", cor: "#C62828", icone: "grafico", admin: true, noModulo: true, abrir: abrirPainelVendas },
    { tela: "vendasdia", titulo: "Vendas do dia (admin)", cor: "#6D4C41", icone: "recibo", admin: true, noModulo: true, abrir: abrirVendasDia },
    { tela: "pendentes", titulo: "Pedidos pendentes", cor: "#C62828", icone: "pdv", admin: false, abrir: abrirPendentes, pai: "pdv" },
    { tela: "pendentesadmin", titulo: "Pedidos pendentes", cor: "#C62828", icone: "recibo", admin: true, noModulo: true, abrir: abrirPendentes },
    { tela: "cupons", titulo: "Cupons (admin)", cor: "#8E24AA", icone: "etiqueta", admin: true, noModulo: true, abrir: abrirCupons },
    { tela: "produtos", titulo: "Produtos (admin)", cor: "#00897B", icone: "etiqueta", admin: true, noModulo: true, abrir: abrirProdutos },
  ],
  telasAdmin: ["produtos", "vendasdia", "cupons"],
});
GRADES_EXTRAS.push(["gradeVendas", TELAS.filter(t => t.pai === "vendas")]);
(function () { const i = MODULOS.findIndex(m => m.tela === "pdv"); if (i > 0) { const [it] = MODULOS.splice(i, 1); MODULOS.splice(0, 0, it); } })();

document.addEventListener("click", e => {
  const t = e.target && e.target.closest ? e.target.closest("button,li,[data-pdv-add]") : null;
  if (!t) return;
  const d = t.dataset;
  if (d.pdvRem) removerPdv(d.pdvRem);
  else if (d.pdvAdd) adicionarPdv(d.pdvAdd);
  else if (d.pdvCat !== undefined && t.closest("#pdvCats")) { pdvCategoria = d.pdvCat; desenharProdutosPdv(); }
  else if (t.id === "pdvIrPagar" || t.id === "pdvIrPagar2") mostrarVistaPdv("pagar");
  else if (t.id === "pdvLayoutBtn") { try { localStorage.setItem("pdv_layout", modoPdv() === "lista" ? "cartoes" : "lista"); } catch (x) {} aplicarModoPdv(); desenharProdutosPdv(); desenharBarraPdv(); }
  else if (t.id === "pdvVoltar") { mostrarVistaPdv("produtos"); desenharProdutosPdv(); }
  else if (d.pdvMais || d.pdvMenos) {
    const k = Number(d.pdvMais || d.pdvMenos), i = pdvCarrinho[k];
    if (i) { if (d.pdvMais) i.qtd++; else { i.qtd--; if (i.qtd <= 0) pdvCarrinho.splice(k, 1); } }
    const naPagina = !$("pdvVistaPagar").classList.contains("oculto");
    if (naPagina && pdvCarrinho.length) desenharPagamentoPdv(); else { mostrarVistaPdv("produtos"); desenharProdutosPdv(); }
    desenharBarraPdv();
  }
  else if (d.pdvObs) {
    const i = pdvCarrinho[Number(d.pdvObs)];
    modal("Observação — " + i.nome, '<input id="mPdvObs" maxlength="120" value="' + esc(i.obs) + '" placeholder="Ex.: sem cebola, molho à parte">',
      [{ texto: "Cancelar" }, { texto: "OK", classe: "principal", acao: () => { i.obs = $("mPdvObs").value.trim(); desenharPagamentoPdv(); } }]);
  }
  else if (d.pdvTipo) { pdvTipo = d.pdvTipo; desenharPagamentoPdv(); }
  else if (d.pdvForma) alternarForma(d.pdvForma);
  else if (t.id === "pdvFinalizar") finalizarVendaPdv();
  else if (t.id === "pdvLimpar") { pdvCarrinho = []; pdvPag = {}; $("pdvObsGeral").value = ""; mostrarVistaPdv("produtos"); desenharProdutosPdv(); desenharBarraPdv(); }
  else if (d.pdvEnviar !== undefined) enviarFilaPdv();
  else if (d.vd && !(e.target.closest && e.target.closest("[data-vd-excluir]"))) detalheVenda(d.vd);
  else if (t.id === "prodNovo") editarProduto(null);
  else if (d.pdvNovoCat) editarProduto(null, { categoria: d.pdvNovoCat, ordem: 900 }, () => abrirPdv());
  else if (t.id === "pdvTesteImp") imprimirComprovantePdv({ pedido: 0, data: fmtData(agoraCerta()), hora: fmtHoraCurta(agoraCerta()), funcionario: LOGIN ? LOGIN.nome : "", tipo: "Balcão",
    itens: [{ produtoId: 1, nome: "Teste de impressão", preco: 10, qtd: 1, obs: "" }], subtotal: 10, desconto: 0, taxa: 0, total: 10, dinheiro: 10, recebido: 20, troco: 10, pix: 0, debito: 0, credito: 0 });
  else if (d.prod) editarProduto(prodTodos.find(p => p.id === Number(d.prod)));
  else if (d.prodValor) alterarValorProduto(prodTodos.find(p => p.id === Number(d.prodValor)));
  else if (d.prodExcluir) excluirProduto(prodTodos.find(p => p.id === Number(d.prodExcluir)));
});
document.addEventListener("click", e => {
  if (e.target && e.target.closest && e.target.closest("#pdvBarraTxt")) { const r = $("pdvResumo"); if (r && !r.classList.contains("oculto")) r.scrollIntoView({ behavior: "smooth", block: "center" }); }
});
document.addEventListener("keydown", e => {
  if ((e.key === "Enter" || e.key === " ") && e.target && e.target.classList && (e.target.classList.contains("pdv-prod") || e.target.classList.contains("pdv-linha-info"))) { e.preventDefault(); adicionarPdv(e.target.dataset.pdvAdd); }
});
document.addEventListener("input", e => {
  const id = e.target && e.target.id;
  if (id === "pdvBusca") desenharProdutosPdv();
  if (id === "prodBusca") redesenharProdutos();

  if (e.target && e.target.dataset && e.target.dataset.pdvObsinput !== undefined) { const it = pdvCarrinho[Number(e.target.dataset.pdvObsinput)]; if (it) it.obs = e.target.value.trim(); }
  if (e.target && e.target.dataset && e.target.dataset.pdvValor) {
    pdvPag[e.target.dataset.pdvValor] = e.target.value;
    // atualiza só o troco/falta, sem redesenhar o campo que está sendo digitado
    const v = e.target, pos = v.selectionStart; atualizarTotaisPdv();
    const novo = $("pdvV_" + v.dataset.pdvValor); if (novo) { novo.focus(); try { novo.setSelectionRange(pos, pos); } catch (x) {} }
  }
});
document.addEventListener("keydown", e => { if (e.target && e.target.id === "pdvCupom" && e.key === "Enter") { e.preventDefault(); aplicarCupomPdv(); } });
document.addEventListener("change", e => {
  const id = e.target && e.target.id;
  if (id === "pdvBairro") { pdvBairro = e.target.value; atualizarTotaisPdv(); }
  if (id === "pdvMotoboy") pdvMotoboy = e.target.value;
  if (id === "pdvMotoboy" && typeof normNome === "function") { pdvMotoboy = normNome(e.target.value); e.target.value = pdvMotoboy; const t = telefoneDe(pdvMotoboy); if (t && !$("pdvMotoboyTel").value) $("pdvMotoboyTel").value = fmtTel(t); }
  if (id === "vdDia") carregarVendasDia();
  if (id === "pdvLargura") try { localStorage.setItem("pdv_largura", e.target.value); localStorage.removeItem("pdv_margem"); $("pdvMargem").value = String(margemRecibo()); } catch (x) {}
  if (id === "pdvMargem") try { localStorage.setItem("pdv_margem", e.target.value); } catch (x) {}
  if (id === "pdvCortarVias") try { localStorage.setItem("pdv_cortar_vias", e.target.checked ? "1" : "0"); } catch (x) {}
  if (id === "pdvViaPedido") try { localStorage.setItem("pdv_via_pedido", e.target.checked ? "1" : "0"); } catch (x) {}
  if (id === "pdvLetra") try { localStorage.setItem("pdv_letra", e.target.value); } catch (x) {}
  if (id === "pdvAutoImp") try { localStorage.setItem("pdv_auto_imprimir", e.target.checked ? "1" : "0"); } catch (x) {}
});

// ---------------------------------------------------------------- Comprovante impresso (formato de cupom, bobina 80 ou 58 mm)
const larguraRecibo = () => { try { return Number(localStorage.getItem("pdv_largura")) || 80; } catch (e) { return 80; } };
// A impressora térmica não imprime até a borda do papel (80 mm imprime ~72 mm; 58 mm imprime ~48 mm): margem lateral evita cortar letras
const margemRecibo = () => { try { const v = localStorage.getItem("pdv_margem"); return v === null || v === "" ? (larguraRecibo() < 70 ? 4 : 6) : Number(v); } catch (e) { return 6; } };
const letraRecibo = () => { try { return Number(localStorage.getItem("pdv_letra")) || 100; } catch (e) { return 100; } };
function dadosRecibo() { try { return JSON.parse(localStorage.getItem("dados_recibo") || "{}"); } catch (e) { return {}; } }
async function atualizarDadosRecibo() {
  try { const r = await apiSilenciosa("info"); if (r.recibo) localStorage.setItem("dados_recibo", JSON.stringify(r.recibo)); } catch (e) { /* usa o guardado */ }
}
const num2 = v => (Number(v) || 0).toFixed(2).replace(".", ",");
function htmlReciboPdv(v, largura) {
  const d = dadosRecibo(), mm = largura || larguraRecibo(), estreito = mm < 70, mg = margemRecibo(), esc_ = letraRecibo() / 100;
  const px = n => (n * esc_).toFixed(1) + "px";
  const base = location.href.replace(/[#?].*$/, "").replace(/[^/]*$/, "");
  const linhaKV = (k, val, forte) => '<div class="kv' + (forte ? " forte" : "") + '"><span>' + k + "</span><span>" + val + "</span></div>";
  const itens = (v.itens || []);
  const qtdTotal = itens.reduce((t, i) => t + (Number(i.qtd) || 0), 0);
  const pag = [["Dinheiro", v.recebido > 0 ? v.recebido : v.dinheiro], ["Pix", v.pix], ["Cartão de débito", v.debito], ["Cartão de crédito", v.credito]].filter(x => x[1] > 0);
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Pedido ' + numPed(v.pedido) + "</title><style>" +
    "@page{size:" + mm + "mm auto;margin:0}" +
    "*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#000}" +
    "body{width:" + mm + "mm;padding:3mm " + mg + "mm 14mm " + mg + "mm;font-family:'Courier New',Courier,monospace;font-size:" + px(estreito ? 10 : 11.5) + ";line-height:1.3;overflow-wrap:anywhere;word-break:break-word}" +
    ".kv>span:first-child{min-width:0}.kv>span:last-child{white-space:nowrap;text-align:right}img{max-width:100%}" +
    ".c{text-align:center}.logo{display:block;margin:0 auto 2mm;width:" + (estreito ? "30mm" : "38mm") + ";filter:grayscale(1) contrast(1.4)}" +
    ".tit{font-size:" + px(estreito ? 14 : 16) + ";font-weight:bold;margin:2mm 0 1mm}.peq{font-size:" + px(estreito ? 9 : 10) + "}" +
    ".sep{border-top:1px dashed #000;margin:2mm 0}.kv{display:flex;justify-content:space-between;gap:4px}.forte{font-weight:bold}" +
    "table{width:100%;border-collapse:collapse}th,td{padding:0;vertical-align:top}th{font-weight:normal;text-align:left}.r{text-align:right}" +
    ".item td{padding-top:1mm}.obs{font-size:" + px(estreito ? 9 : 10) + "}" +
    ".via{margin-top:12mm;padding-top:2mm}.corte{height:4mm}.via.cortada{break-before:page;page-break-before:always;margin-top:0;padding-top:3mm}.via-tit{font-weight:bold;font-size:" + px(estreito ? 12 : 13) + ";letter-spacing:1px}" +
    ".via-num{font-size:" + px(estreito ? 34 : 40) + ";font-weight:bold;line-height:1.1;margin:1mm 0}.via-tipo{font-weight:bold;margin-top:1mm}.b{font-weight:bold}" +
    ".via-item{font-size:" + px(estreito ? 12.5 : 14) + ";font-weight:bold;margin-top:1.5mm}.via-q{font-size:" + px(estreito ? 14 : 16) + "}" +
    ".via-obs{font-size:" + px(estreito ? 11.5 : 13) + ";margin-left:4mm;font-style:italic}" +
    "</style></head><body>" +
    '<img class="logo" src="' + base + 'logo.png" alt="">' +
    '<div class="peq">' + esc(d.razao || $("nomeEmpresa").textContent) + "<br>" +
    (d.cnpj ? "CNPJ: " + esc(d.cnpj) + "<br>" : "") + (d.endereco ? esc(d.endereco) + "<br>" : "") + (d.telefone ? "Tel.: " + esc(d.telefone) : "") + "</div>" +
    '<div class="c tit">PEDIDO Nº ' + (numPed(v.pedido) || "—") + "</div>" +
    '<div class="c peq">Comprovante de pedido — NÃO É DOCUMENTO FISCAL</div>' + (v.teste ? '<div class="c b">*** VENDA DE TESTE — NÃO VALE ***</div>' : "") + '<div class="sep"></div>' +
    "<table><tr><th>Cód</th><th>Descrição</th><th></th></tr><tr><th>Qtd</th><th class=\"r\">V.Unit.</th><th class=\"r\">V.Final</th></tr>" +
    itens.map(i => '<tr class="item"><td>' + (i.produtoId || "") + "</td><td colspan=\"2\">" + esc(i.nome) + "</td></tr>" +
      (i.obs ? '<tr><td></td><td colspan="2" class="obs">obs.: ' + esc(i.obs) + "</td></tr>" : "") +
      "<tr><td>" + i.qtd + " UN</td><td class=\"r\">" + num2(i.preco) + "</td><td class=\"r\">" + num2(i.preco * i.qtd) + "</td></tr>").join("") +
    "</table>" + (v.obs ? '<div class="sep"></div><div><b>OBS.:</b> ' + esc(v.obs) + "</div>" : "") + '<div class="sep"></div>' +
    linhaKV("QTD. TOTAL DE ITENS", qtdTotal) +
    linhaKV("VALOR TOTAL R$", num2(v.subtotal)) +
    (v.desconto ? linhaKV("DESCONTO" + (v.cupom ? " " + esc(v.cupom) : "") + " R$", "-" + num2(v.desconto)) : "") +
    (v.taxa ? linhaKV("TAXA DE ENTREGA R$", num2(v.taxa)) : "") +
    linhaKV("VALOR A PAGAR R$", num2(v.total), true) +
    '<div class="sep"></div>' + linhaKV("FORMA DE PAGAMENTO", "Valor pago R$") +
    pag.map(x => linhaKV(x[0], num2(x[1]))).join("") +
    (v.troco > 0 ? linhaKV("Troco", num2(v.troco), true) : "") +
    '<div class="sep"></div><div class="peq">' + esc(v.data || fmtData(agoraCerta())) + " " + esc(v.hora || fmtHoraCurta(agoraCerta())) +
    " • Atendente: " + esc(v.funcionario || (LOGIN ? LOGIN.nome : "")) + "<br>" + esc(v.tipo || "Balcão") + (v.bairro ? " — entrega: " + esc(v.bairro) : "") + "</div>" +
    '<div class="sep"></div><div class="c">' + esc(d.rodape || "Obrigado pela preferência!") + "</div>" +
    (viaPedidoLigada() ? htmlViaPedido(v) : "") +
    "</body></html>";
}
/** 2ª via: número do pedido grande + itens com observações, sem preços (para a cozinha / retirada). */
const cortarEntreVias = () => { try { return localStorage.getItem("pdv_cortar_vias") !== "0"; } catch (e) { return true; } };
const viaPedidoLigada = () => { try { return localStorage.getItem("pdv_via_pedido") !== "0"; } catch (e) { return true; } };
function htmlViaPedido(v, sozinha) {
  const itens = v.itens || [];
  const cortar = cortarEntreVias();
  return (sozinha ? '<div class="via" style="margin-top:0;padding-top:0">' : cortar ? '<div class="corte"></div><div class="via cortada">' : '<div class="via"><div class="c peq" style="white-space:nowrap;overflow:hidden">✂ - - - - - corte aqui - - - - - ✂</div>') +
    '<div class="c via-tit">VIA DO PEDIDO</div>' + (sozinha ? '<div class="c peq">(reimpressão ' + esc(fmtHoraCurta(agoraCerta())) + ")</div>" : "") +
    (v.teste ? '<div class="c b">*** TESTE ***</div>' : "") +
    '<div class="c via-num">Nº ' + esc(numPed(v.pedido) || "—") + "</div>" +
    '<div class="c">' + esc(v.data || fmtData(agoraCerta())) + " " + esc(v.hora || fmtHoraCurta(agoraCerta())) + "</div>" +
    '<div class="c via-tipo">' + (v.tipo === "Delivery" ? "🛵 DELIVERY" + (v.bairro ? " — " + esc(v.bairro) : "") : "BALCÃO") + "</div>" +
    '<div class="sep"></div>' +
    itens.map(i => '<div class="via-item"><span class="via-q">' + esc(String(i.qtd)) + "x</span> " + esc(i.nome) + "</div>" +
      (i.obs ? '<div class="via-obs">→ ' + esc(i.obs) + "</div>" : "")).join("") +
    (v.obs ? '<div class="sep"></div><div class="via-item">OBS.: ' + esc(v.obs) + "</div>" : "") +
    '<div class="sep"></div><div class="peq">' + itens.reduce((t, i) => t + (Number(i.qtd) || 0), 0) + " item(ns) • Atendente: " + esc(v.funcionario || (LOGIN ? LOGIN.nome : "")) + "</div>" +
    "</div>";
}
/** PDF do tamanho da bobina (para mandar ao app da impressora no Android). */
async function pdfReciboPdv(v, soVia) {
  await novoPdf();
  const mm = larguraRecibo(), m = margemRecibo(), w = mm - 2 * m, fs = (mm < 70 ? 7 : 8) * letraRecibo() / 100;
  const linhas = [];
  const L = (t, opt) => linhas.push(Object.assign({ t: String(t) }, opt || {}));
  const kv = (a, b, forte) => L(a, { dir: String(b), forte: forte });
  const d = dadosRecibo();
  L(d.razao || $("nomeEmpresa").textContent, { peq: true }); if (d.cnpj) L("CNPJ: " + d.cnpj, { peq: true }); if (d.endereco) L(d.endereco, { peq: true }); if (d.telefone) L("Tel.: " + d.telefone, { peq: true });
  L("PEDIDO Nº " + (numPed(v.pedido) || "—"), { centro: true, grande: true }); L("Comprovante de pedido — NÃO É DOCUMENTO FISCAL", { centro: true, peq: true }); if (v.teste) L("*** VENDA DE TESTE — NÃO VALE ***", { centro: true }); L("-", { sep: true });
  (v.itens || []).forEach(i => { L((i.produtoId ? i.produtoId + "  " : "") + i.nome); if (i.obs) L("obs.: " + i.obs, { peq: true }); kv("   " + i.qtd + " UN x " + num2(i.preco), num2(i.preco * i.qtd)); });
  if (v.obs) { L("-", { sep: true }); L("OBS.: " + v.obs, { forte: true }); }
  L("-", { sep: true });
  kv("QTD. TOTAL DE ITENS", (v.itens || []).reduce((t, i) => t + i.qtd, 0)); kv("VALOR TOTAL R$", num2(v.subtotal));
  if (v.desconto) kv("DESCONTO" + (v.cupom ? " " + v.cupom : "") + " R$", "-" + num2(v.desconto)); if (v.taxa) kv("TAXA DE ENTREGA R$", num2(v.taxa)); kv("VALOR A PAGAR R$", num2(v.total), true);
  L("-", { sep: true }); kv("FORMA DE PAGAMENTO", "Valor pago R$");
  [["Dinheiro", v.recebido > 0 ? v.recebido : v.dinheiro], ["Pix", v.pix], ["Cartão de débito", v.debito], ["Cartão de crédito", v.credito]].filter(x => x[1] > 0).forEach(x => kv(x[0], num2(x[1])));
  if (v.troco > 0) kv("Troco", num2(v.troco), true);
  L("-", { sep: true }); L((v.data || "") + " " + (v.hora || "") + " • Atendente: " + (v.funcionario || ""), { peq: true }); L(d.rodape || "Obrigado pela preferência!", { centro: true });
  const logoH = 22, alt = 3 + logoH + 4 + linhas.length * 4.6 + 18;
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: [mm, alt] });
  try { const img = await carregarImagem("logo.png"); if (img) { const lw = Math.min(36 * (mm / 80), w), lh = lw * img.height / img.width; doc.addImage(img, "PNG", (mm - lw) / 2, 3, lw, Math.min(lh, logoH)); } } catch (e) { /* sem logo */ }
  let y = 3 + logoH + 4;
  doc.setFont("courier", "normal");
  linhas.forEach(l => {
    if (l.sep) { doc.setLineDashPattern([0.8, 0.8], 0); doc.line(m, y - 1.5, mm - m, y - 1.5); y += 2.5; return; }
    doc.setFontSize(l.grande ? fs + 4 : l.peq ? fs - 1 : fs); doc.setFont("courier", l.grande || l.forte ? "bold" : "normal");
    const partes = doc.splitTextToSize(l.t, l.dir ? w - doc.getTextWidth(l.dir) - 2 : w);
    partes.forEach((p, k) => {
      doc.text(p, l.centro ? mm / 2 : m, y, { align: l.centro ? "center" : "left" });
      if (l.dir && k === 0) doc.text(l.dir, mm - m, y, { align: "right" });
      y += l.grande ? 6 : 4.2;
    });
  });
  if (viaPedidoLigada() || soVia) {
    const itens = v.itens || [], V = [];
    V.push(["VIA DO PEDIDO", fs + 1, true]); if (v.teste) V.push(["*** TESTE ***", fs, true]);
    V.push(["Nº " + (numPed(v.pedido) || "—"), fs + 16, true, 12]); V.push([(v.data || "") + " " + (v.hora || ""), fs, false]);
    V.push([v.tipo === "Delivery" ? "DELIVERY" + (v.bairro ? " — " + v.bairro : "") : "BALCÃO", fs, true]); V.push(["-"]);
    itens.forEach(i => { V.push([i.qtd + "x " + i.nome, fs + 2.5, true, 0, true]); if (i.obs) V.push(["  -> " + i.obs, fs + 1, false, 0, true]); });
    if (v.obs) { V.push(["-"]); V.push(["OBS.: " + v.obs, fs + 1.5, true, 0, true]); }
    V.push(["-"]); V.push([itens.reduce((t, i) => t + i.qtd, 0) + " item(ns) • Atendente: " + (v.funcionario || ""), fs - 1, false, 0, true]);
    const altV = 10 + V.length * 7 + itens.length * 4 + 16;
    doc.addPage([mm, altV]); let yv = 8;
    V.forEach(([t, tam, neg, extra, esq]) => {
      if (t === "-") { doc.setLineDashPattern([0.8, 0.8], 0); doc.line(m, yv - 1.5, mm - m, yv - 1.5); yv += 3; return; }
      doc.setFontSize(tam); doc.setFont("courier", neg ? "bold" : "normal");
      yv += extra || 0;
      doc.splitTextToSize(t, w).forEach(p => { doc.text(p, esq ? m : mm / 2, yv, { align: esq ? "left" : "center" }); yv += tam * 0.45 + 1.2; });
    });
  }
  if (soVia && doc.getNumberOfPages() > 1) doc.deletePage(1);
  return doc;
}
/** Só a via do pedido (cozinha), para reimprimir. */
function htmlSoViaPedido(v) {
  const doc = htmlReciboPdv(v), i = doc.indexOf("<body>");
  return doc.slice(0, i + 6) + htmlViaPedido(v, true) + "</body></html>";
}
async function imprimirComprovantePdv(v, soVia) {
  await atualizarDadosRecibo();
  const html = soVia ? htmlSoViaPedido(v) : htmlReciboPdv(v);
  if (window.AndroidPonto && window.AndroidPonto.imprimirHtml) {
    modal((soVia ? "Imprimir via da cozinha nº " : "Imprimir pedido nº ") + numPed(v.pedido), '<p>Escolha como imprimir:</p><p class="dica">Impressora Epson de cupom no celular: instale o app <strong>Epson TM Print Assistant</strong> e use a 2ª opção, ou ative um serviço de impressão do Android para usar a 1ª.</p>',
      [{ texto: "🖨 Impressoras do Android", classe: "principal", acao: () => { window.AndroidPonto.imprimirHtml("Pedido " + numPed(v.pedido), html, larguraRecibo()); } },
       { texto: "📄 Enviar PDF para o app da impressora", acao: async () => { const doc = await pdfReciboPdv(v, soVia); await compartilharArquivo({ blob: doc.output("blob"), nome: "Pedido_" + (numPed(v.pedido) || "offline") + ".pdf", tipo: "application/pdf" }); } },
       { texto: "Cancelar" }]);
    return;
  }
  // navegador (computador com a Epson instalada, iPhone, etc.)
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(f);
  f.onload = () => {
    const w = f.contentWindow, img = w.document.querySelector("img");
    const imprimir = () => { try { w.focus(); w.print(); } catch (e) { aviso("Não foi possível abrir a impressão"); } setTimeout(() => f.remove(), 60000); };
    if (img && !img.complete) { img.onload = img.onerror = () => setTimeout(imprimir, 100); setTimeout(imprimir, 2500); } else setTimeout(imprimir, 100);
  };
  f.srcdoc = html;
}

// ================================================================ Painel de vendas (admin)
let pvPeriodo = "hoje";
async function abrirPainelVendas() {
  document.querySelectorAll("#pvAbas [data-pv]").forEach(b => b.classList.toggle("ativo", b.dataset.pv === pvPeriodo));
  const box = $("pvConteudo");
  if (!box.dataset.carregado) box.innerHTML = '<p class="vazio">Carregando…</p>';
  try {
    const r = await api("painelVendas", { periodo: pvPeriodo });
    box.dataset.carregado = "1";
    desenharPainelVendas(r);
  } catch (e) { box.innerHTML = '<p class="vazio">' + esc(e.message) + "</p>"; }
}
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("#pvAbas [data-pv]");
  if (b) { pvPeriodo = b.dataset.pv; abrirPainelVendas(); }
});
function pvVariacao(atual, ant, dinheiro) {
  if (!ant) return atual ? '<span class="pv-var neutro">sem dados para comparar</span>' : "";
  const d = atual - ant, pct = Math.round(d / ant * 100);
  if (Math.abs(d) < 0.005 || (!dinheiro && pct === 0 && d === 0)) return '<span class="pv-var neutro">= igual</span>';
  const txt = dinheiro && Math.abs(pct) < 1 ? (d >= 0 ? "+" : "−") + moeda(Math.abs(d)) : (pct >= 0 ? "+" : "−") + Math.abs(pct) + "%";
  return '<span class="pv-var ' + (d >= 0 ? "sobe" : "desce") + '">' + (d >= 0 ? "▲ " : "▼ ") + txt + "</span>";
}
function desenharPainelVendas(r) {
  const a = r.atual, p = r.anterior;
  const compTxt = r.periodo === "hoje" ? "vs mesmo dia da semana passada, até este horário" : r.periodo === "7d" ? "vs 7 dias anteriores" : "vs 30 dias anteriores";
  const cartao = (rot, val, varHtml, sub) => '<div class="pv-card"><div class="pv-rot">' + rot + '</div><div class="pv-val">' + val + "</div>" + (varHtml || "") + (sub ? '<div class="pv-sub">' + sub + "</div>" : "") + "</div>";
  let h = '<div class="pv-periodo t2">' + (r.periodo === "hoje" ? "Hoje, " + esc(r.de) : esc(r.de) + " a " + esc(r.ate)) + " · " + compTxt + " · atualizado " + esc(r.atualizado) + "</div>";
  h += '<div class="pv-grade">' +
    cartao("Vendido", moeda(a.total), pvVariacao(a.total, p.total, true)) +
    cartao("Pedidos", a.pedidos, pvVariacao(a.pedidos, p.pedidos)) +
    cartao("Valor médio por pedido", moeda(a.ticket), pvVariacao(a.ticket, p.ticket, true)) +
    cartao("Cancelados", a.cancelados, "", a.cancelados ? moeda(a.valorCancelado) + " cancelados" : "nenhum") + "</div>";
  if (!a.pedidos) { $("pvConteudo").innerHTML = h + '<p class="vazio">Nenhuma venda neste período.</p>'; return; }
  // gráfico: por hora (hoje) ou por dia (7/30 dias)
  let barras = [];
  if (r.periodo === "hoje") {
    const hs = Object.keys(r.porHora).map(Number); const h0 = Math.min(...hs), h1 = Math.max(...hs);
    for (let x = h0; x <= h1; x++) barras.push({ rot: x + "h", val: r.porHora[x] || 0 });
  } else barras = r.porDia.map(d => ({ rot: r.periodo === "7d" ? d.semana : d.dia.slice(0, 2), val: d.total, dica: d.semana + " " + d.dia }));
  if (!barras.length) barras = [{ rot: "—", val: 0 }];
  const max = Math.max(...barras.map(b => b.val), 1), pico = barras.reduce((m, b) => b.val > m.val ? b : m, barras[0]);
  h += '<div class="painel"><h3 class="secao-titulo" style="margin-top:0">' + (r.periodo === "hoje" ? "Vendas por hora" : "Vendas por dia") + ' <small class="t2">· pico: ' + esc(pico.dica || pico.rot) + " (" + moeda(pico.val) + ")</small></h3>" +
    '<div class="pv-barras' + (barras.length > 12 ? " densas" : "") + '">' + barras.map((b, i) => '<div class="pv-col" title="' + esc((b.dica || b.rot) + ": " + moeda(b.val)) + '"><div class="pv-barra' + (b === pico ? " pico" : "") + '" style="height:' + Math.max(2, Math.round(b.val / max * 100)) + '%"></div><span>' + (barras.length > 12 && i % 5 && i !== barras.length - 1 ? "&nbsp;" : esc(b.rot)) + "</span></div>").join("") + "</div></div>";
  const maxQ = Math.max(...r.produtos.map(x => x.qtd), 1);
  h += '<div class="painel"><h3 class="secao-titulo" style="margin-top:0">Mais vendidos</h3>' + r.produtos.map((x, i) =>
    '<div class="pv-prod"><span class="pv-pn">' + (i + 1) + ". " + esc(x.nome) + '</span><span class="pv-pb"><i style="width:' + Math.round(x.qtd / maxQ * 100) + '%"></i></span><span class="pv-pq">' + x.qtd + ' <small class="t2">' + moeda(x.valor) + "</small></span></div>").join("") + "</div>";
  const totF = Object.values(r.formas).reduce((t, v) => t + v, 0) || 1;
  h += '<div class="painel"><h3 class="secao-titulo" style="margin-top:0">Formas de pagamento</h3>' + Object.keys(r.formas).sort((x, y) => r.formas[y] - r.formas[x]).map(k =>
    '<div class="linha-cx"><span>' + esc(k) + '</span><strong>' + moeda(r.formas[k]) + ' <small class="t2">' + Math.round(r.formas[k] / totF * 100) + "%</small></strong></div>").join("") + "</div>";
  h += '<div class="painel"><h3 class="secao-titulo" style="margin-top:0">Por canal</h3>' + Object.keys(r.canal).map(k =>
    '<div class="linha-cx"><span>' + (k === "Delivery" ? "🛵 " : "🏪 ") + esc(k) + ' <small class="t2">' + r.canal[k].qtd + ' pedidos</small></span><strong>' + moeda(r.canal[k].total) + "</strong></div>").join("") +
    '<h3 class="secao-titulo">Por atendente</h3>' + r.atendentes.map(x =>
    '<div class="linha-cx"><span>👤 ' + esc(x.nome) + ' <small class="t2">' + x.qtd + ' pedidos</small></span><strong>' + moeda(x.total) + "</strong></div>").join("") +
    (a.desconto ? '<div class="linha-cx"><span>🎟 Descontos com cupom</span><strong>' + moeda(a.desconto) + "</strong></div>" : "") + "</div>";
  $("pvConteudo").innerHTML = h;
}
