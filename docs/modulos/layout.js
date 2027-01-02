"use strict";
// Layout: cartão "Hoje" e avisos na tela inicial, barra fixa embaixo, ícone da área no topo,
// modo escuro e busca no Administrador. Não muda nenhuma função: só organiza o acesso a elas.

// ---------------------------------------------------------------- Tela inicial: cartão Hoje + avisos
let resumoHoje = null;
async function carregarResumoInicio() {
  const cartao = $("cartaoHoje"), avisos = $("avisosInicio");
  if (!LOGIN || !scriptUrl()) { cartao.classList.add("oculto"); avisos.innerHTML = ""; return; }
  try {
    resumoHoje = await apiSilenciosa("inicio");
  } catch (e) {
    cartao.classList.add("oculto"); avisos.innerHTML = "";
    return;
  }
  desenharResumoInicio();
}
/** Igual a api(), mas sem a barra de "carregando" (o resumo carrega por trás). */
async function apiSilenciosa(acao, dados) {
  const corpo = Object.assign({ acao: acao, admin: adminPin(), sessao: LOGIN ? LOGIN.token : "" }, dados || {});
  const cid = typeof conexInicio === "function" ? conexInicio() : 0;
  let r;
  try { r = await (await fetch(scriptUrl(), { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(corpo) })).json(); }
  catch (e) { if (cid) conexFim(cid, false, "Sem conexão com a planilha. Verifique a internet."); throw e; }
  if (cid) conexFim(cid, true);
  if (!r.ok) throw new Error(r.erro || "Erro");
  return r;
}
function chipAviso(texto, cor, destino) {
  return '<button class="aviso-chip ' + cor + '"' + (destino ? ' data-ir="' + destino + '"' : "") + ">" + texto + "</button>";
}
function desenharResumoInicio() {
  const r = resumoHoje, cartao = $("cartaoHoje"), avisos = $("avisosInicio");
  if (!r) return;
  let html = "";
  if (r.eu) {
    // Cartão "Meu turno": ponto, caixa, pedidos pendentes e estoque num lugar só
    const e = r.eu.escala, bat = r.eu.batidas || [], ultima = bat[bat.length - 1];
    const linha = (ico, rot, txt, cor, ir, sub) => '<button class="turno-linha"' + (ir ? ' data-ir="' + ir + '"' : "") + "><span>" + ico + " " + rot + (sub ? '<small class="t2">' + sub + "</small>" : "") + '</span><span class="turno-chip ' + cor + '">' + txt + "</span></button>";
    const escTxt = e ? esc(e.e1 + "–" + e.s1 + (e.e2 ? " / " + e.e2 + "–" + e.s2 : "")) + (Number(e.int) ? " · intervalo " + textoIntervalo(Number(e.int)) : "") : "sem escala lançada";
    const ponto = !ultima ? ["sem entrada", "vermelho"] : ultima.tipo === "ENTRADA" ? ["entrada " + ultima.hora, "verde"] : ["saída " + ultima.hora, "cinza"];
    const caixa = r.eu.caixaAberto ? ["aberto desde " + esc(r.eu.caixaAberto.slice(-5)), "verde"] : ["fechado", "cinza"];
    const pend = Number(r.eu.pedidosPendentes) || 0;
    html += '<div class="turno-titulo">☀️ Meu turno</div>' +
      linha("⏱️", "Ponto", ponto[0], ponto[1], "ponto", "Escala: " + escTxt) +
      linha("💰", "Caixa", caixa[0], caixa[1], "pdv") +
      linha("📋", "Pedidos pendentes", pend ? pend + " aguardando" : "nenhum", pend ? "amarelo" : "verde", "pendentes") +
      linha("📦", "Check list do estoque", r.checklistHoje ? "feito" : "não feito", r.checklistHoje ? "verde" : "amarelo", "checklist") +
      (r.risco ? linha("⚠️", "Estoque", r.risco + " em risco/falta", "vermelho", "compras") : "") +
      '<button class="btn principal largo btn-hoje-ponto" data-ir="ponto">⏱️ Registrar ' + (ultima && ultima.tipo === "ENTRADA" ? "saída" : "entrada") + "</button>";
  }
  if (r.loja) {
    const l = r.loja;
    html += (html ? '<div class="hoje-sep"></div>' : "") + '<div class="hoje-titulo">🏪 Loja hoje</div>' +
      '<div class="hoje-linha"><span>🟢 <strong>Trabalhando agora:</strong> ' + (l.trabalhando.length ? l.trabalhando.map(t => esc(t.nome.split(" ")[0]) + " <small>(" + t.desde + ")</small>").join(", ") : "ninguém") + "</span></div>" +
      (l.semPonto.length ? '<div class="hoje-linha"><span>🔴 <strong>Escalados sem ponto:</strong> ' + l.semPonto.map(t => esc(t.nome.split(" ")[0]) + " <small>(" + t.entrada + ")</small>").join(", ") + "</span></div>" : "");
  }
  cartao.innerHTML = html;
  cartao.classList.toggle("oculto", !html);
  const ch = [];
  // funcionário: caixa, estoque e check list já aparecem no cartão "Meu turno"
  if (!r.eu && r.risco) ch.push(chipAviso("📦 " + r.risco + " item(ns) do estoque em risco/falta", "vermelho", "compras"));
  if (!r.eu && !r.checklistHoje) ch.push(chipAviso("📋 Check list do estoque de hoje não feito", "cinza", "checklist"));
  if (r.loja) {
    const l = r.loja;
    if (l.caixasAbertos.length) ch.push(chipAviso("💰 " + l.caixasAbertos.length + " caixa(s) aberto(s)", "amarelo", "caixaadmin"));
    if (l.pedidosPendentes) ch.push(chipAviso("📋 " + l.pedidosPendentes + " pedido(s) aguardando entrega", "amarelo", "pendentesadmin"));
    if (l.motoboysPendente && l.motoboysPendente.qtd) ch.push(chipAviso("🛵 " + moeda(l.motoboysPendente.total) + " a pagar aos motoboys (" + l.motoboysPendente.qtd + ")", "amarelo", "acerto"));
    if (l.caixasSemConferir) ch.push(chipAviso("✔ " + l.caixasSemConferir + " caixa(s) sem conferência", "azul", "caixaadmin"));
    if (l.problemas) ch.push(chipAviso("🔧 " + l.problemas + " problema(s) de manutenção (48h)", "vermelho", "manuthist"));
    if (l.compras) ch.push(chipAviso("🛒 " + l.compras + " item(ns) na lista de compras", "cinza", "compras"));
  }
  if (typeof pdvFila === "function" && pdvFila().length) ch.unshift(chipAviso("⏳ " + pdvFila().length + " venda(s) aguardando internet", "amarelo", "vendasdia"));
  avisos.innerHTML = ch.join("");
  desenharContadoresIcones();
}
/** Número em cima dos ícones da tela inicial (pedidos pendentes, estoque em risco, tarefas abertas). */
function desenharContadoresIcones() {
  const r = resumoHoje; if (!r) return;
  const pend = Number(r.loja && r.loja.pedidosPendentes != null ? r.loja.pedidosPendentes : r.eu ? r.eu.pedidosPendentes : 0) || 0;
  const cont = { pdv: [pend, "amarelo"], estoque: [Number(r.risco) || 0, "vermelho"], rotinas: [Number(r.tarefasAbertas) || 0, "amarelo"] };
  document.querySelectorAll("#grade .card-icone").forEach(b => {
    const velho = b.querySelector(".icone-num"); if (velho) velho.remove();
    const c = cont[b.dataset.tela];
    if (c && c[0] > 0) b.insertAdjacentHTML("beforeend", '<span class="icone-num ' + c[1] + '">' + (c[0] > 99 ? "99+" : c[0]) + "</span>");
  });
}

// ---------------------------------------------------------------- Barra fixa embaixo
function itensNav() {
  const it = [{ tela: "", rotulo: "Início", icone: "M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z" },
    { tela: "pdv", rotulo: "Vender", icone: ICONES.pdv || ICONES.ponto },
    { tela: "pontomenu", rotulo: "Ponto", icone: ICONES.ponto }];
  if (ehAdminLogado()) it.push({ tela: "adminmenu", rotulo: "Admin", icone: ICONES.admin || ICONES.config });
  else it.push({ tela: "meuponto", rotulo: "Meu Ponto", icone: ICONES.pessoa || ICONES.ponto });
  return it.filter(i => i.tela === "" || TELAS.some(t => t.tela === i.tela));
}
function raizDaTela(nome) {
  let item = TELAS.find(t => t.tela === nome), passos = 0;
  while (item && item.pai && passos++ < 6) item = TELAS.find(t => t.tela === item.pai) || null;
  if (!item) return null;
  if (MENU.includes(item) && item.tela !== "pontomenu") return TELAS.find(t => t.tela === "pontomenu") || item;
  if (ADMIN_MENU.includes(item) && item.tela !== "adminmenu") return TELAS.find(t => t.tela === "adminmenu") || item;
  return item;
}
function desenharNav(nome) {
  const nav = $("navInferior");
  if (!LOGIN) { nav.classList.add("oculto"); document.body.classList.remove("com-nav"); return; }
  const raiz = nome === "inicio" ? null : raizDaTela(nome);
  const ativa = nome === "pdv" ? "pdv" : raiz ? raiz.tela : "";
  nav.innerHTML = itensNav().map(i => {
    const sel = i.tela === ativa || (i.tela === "meuponto" && nome === "meuponto") || (i.tela === "pdv" && nome === "pdv");
    return '<button data-ir="' + i.tela + '" class="' + (sel ? "ativo" : "") + '" aria-current="' + (sel ? "page" : "false") + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + i.icone + '"/></svg><span>' + i.rotulo + "</span></button>";
  }).join("");
  nav.classList.remove("oculto"); document.body.classList.add("com-nav");
}

// ---------------------------------------------------------------- Ícone e cor da área no topo das telas
function marcarAreaNoTopo(nome, item) {
  const h1 = $("tituloTela");
  const velho = document.getElementById("areaTopo"); if (velho) velho.remove();
  if (!item) return;
  const raiz = raizDaTela(nome) || item;
  const cor = raiz.cor || "#B71C1C", icone = ICONES[raiz.icone] || "";
  if (!icone) return;
  h1.insertAdjacentHTML("beforebegin", '<span id="areaTopo" class="area-topo" title="' + esc(raiz.titulo) + '" style="color:' + cor + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icone + '"/></svg></span>');
}

// ---------------------------------------------------------------- Modo escuro
function aplicarTema(t) {
  if (t === "escuro") document.documentElement.dataset.tema = "escuro"; else delete document.documentElement.dataset.tema;
  try { localStorage.setItem("tema", t); } catch (e) {}
  // ícone discreto, em linha branca: lua no modo claro, sol no modo escuro
  const lua = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  const sol = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  $("btnTema").innerHTML = t === "escuro" ? sol : lua;
  $("btnTema").setAttribute("aria-label", t === "escuro" ? "Modo claro" : "Modo escuro");
  $("btnTema").title = t === "escuro" ? "Modo claro" : "Modo escuro";
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = t === "escuro" ? "#1A1A1A" : "#B71C1C";
}

// ---------------------------------------------------------------- Busca no Administrador
function instalarBuscaAdmin() {
  const c = $("centralAdmin");
  if (!c || $("buscaAdmin")) return;
  c.insertAdjacentHTML("beforebegin", '<input id="buscaAdmin" class="busca-admin" placeholder="🔎 Procurar configuração (ex.: caixa, escala, senha)">');
  $("buscaAdmin").addEventListener("input", filtrarAdmin);
}
// palavras extras para achar cada configuração pela busca
const PALAVRAS_ADMIN = {
  config: "senha administrador nome empresa foto gps localizacao tolerancia atualizar planilha endereco",
  funcionarios: "cadastro pin codigo entrada administrador celular desligado ativo",
  registros: "batidas ponto corrigir incluir excluir motivo",
  horas: "horas trabalhadas total extras banco",
  escala: "escala folga horario intervalo atraso falta",
  exportar: "relatorio pdf jpeg imprimir compartilhar",
  historicogeral: "historico atividades quem fez log",
  afazercontrole: "tarefas semanal mensal controle",
  estoqueitens: "estoque itens politica maximo normal risco",
  checklisthist: "check list historico estoque",
  caixaadmin: "caixa conferir corrigir excluir fechar administracao",
  produtos: "produtos cardapio preco pdv venda categoria",
  cupons: "cupom cupons desconto promocao promoção porcentagem validade",
  pendentesadmin: "pedidos pendentes entrega aguardando cancelar entregue",
  vendasdia: "vendas do dia pedidos cancelar venda impressora comprovante",
  caixapainel: "painel grafico resumo vendas gastos lucro mes ano caixa ganho",
  manutequip: "equipamentos manutencao cadastro",
  manuthist: "problemas manutencao historico",
};
function filtrarAdmin() {
  const t = $("buscaAdmin").value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  document.querySelectorAll("#centralAdmin .grupo-admin").forEach(g => {
    const grupo = g.querySelector("h3").textContent.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    let algum = false;
    g.querySelectorAll(".card-icone").forEach(card => {
      const nome = (card.textContent + " " + (PALAVRAS_ADMIN[card.dataset.tela] || "")).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const mostra = !t || nome.includes(t) || grupo.includes(t);
      card.classList.toggle("oculto", !mostra); algum = algum || mostra;
    });
    g.classList.toggle("oculto", !algum);
  });
}

// ---------------------------------------------------------------- Ganchos
function aoMudarTela(nome, item) {
  desenharNav(nome);
  marcarAreaNoTopo(nome, item);
  if (nome === "inicio") carregarResumoInicio();
  if (nome === "adminmenu") { instalarBuscaAdmin(); if ($("buscaAdmin").value) filtrarAdmin(); }
}
document.addEventListener("click", e => {
  const alvo = e.target && e.target.closest ? e.target.closest("[data-ir]") : null;
  if (alvo && (alvo.closest("#navInferior") || alvo.closest("#tela-inicio"))) {
    const destino = alvo.dataset.ir;
    const item = TELAS.find(t => t.tela === destino);
    if (item && item.admin && !ehAdminLogado()) return;
    if (location.hash.slice(1) === destino) rota(); else location.hash = destino;
  }
  if (e.target && e.target.closest && e.target.closest("#btnTema")) aplicarTema(document.documentElement.dataset.tema === "escuro" ? "claro" : "escuro");
});
aplicarTema(document.documentElement.dataset.tema === "escuro" ? "escuro" : "claro");
// login/logout: a barra embaixo acompanha
window.addEventListener("hashchange", () => { if (!LOGIN) desenharNav(""); });
