"use strict";
// Login do app: ao abrir, pede o código de entrada. Senha do administrador = acesso total;
// código de um funcionário = só as funções do dia a dia (sem as áreas administrativas).
// Fica logado neste aparelho até tocar em "Sair" — e todas as contas saem sozinhas todo dia às 00:01 (Rondônia).

document.querySelector("main").insertAdjacentHTML("afterbegin", `
  <section id="tela-login" class="oculto">
    <div class="login-caixa">
      <img src="logo.png" alt="Frango Love" class="logo">
      <h2>Bem-vindo!</h2>
      <p class="dica">Digite o seu código de entrada (o mesmo do Ponto).<br>Administrador: use a senha do administrador.</p>
      <input id="loginPin" type="password" inputmode="numeric" maxlength="11" autocomplete="off" placeholder="Código de entrada">
      <p id="loginErro" class="erro"></p>
      <button class="btn principal largo" id="loginEntrar">Entrar</button>
    </div>
  </section>`);

function salvarLogin(dados) {
  LOGIN = dados;
  try { dados ? localStorage.setItem("frangolove_login", JSON.stringify(dados)) : localStorage.removeItem("frangolove_login"); } catch (e) {}
}
function mostrarLogin() {
  document.querySelectorAll("main > section").forEach(s => s.classList.add("oculto"));
  $("tela-login").classList.remove("oculto");
  $("barra").classList.add("oculto");
  if (typeof desenharNav === "function") desenharNav("");
  $("loginErro").textContent = "";
  document.title = "Entrar — Frango Love";
  setTimeout(() => $("loginPin").focus(), 100);
}
function atualizarBarraUsuario() {
  if (!LOGIN) return;
  const primeiro = String(LOGIN.nome || "").split(" ")[0];
  $("saudacao").textContent = LOGIN.id > 0 || !ehAdminLogado() ? "Olá, " + primeiro + "!" : "Olá, Admin!";
  if (LOGIN) $("usuarioNome").textContent = (ehAdminLogado() ? "🛡️ " : "👤 ") + LOGIN.nome + (ehAdminLogado() ? (LOGIN.id > 0 ? " (administrador)" : " (acesso total)") : "");
}
async function entrarNoApp() {
  const pin = $("loginPin").value.trim();
  if (!/^\d{1,11}$/.test(pin)) { $("loginErro").textContent = "Digite o código de entrada"; return; }
  const b = $("loginEntrar"); b.disabled = true; $("loginErro").textContent = "";
  try {
    const r = await api("entrar", { pin: pin });
    $("loginPin").value = "";
    salvarLogin({ papel: r.papel, id: r.id, nome: r.nome, token: r.token, em: agoraCerta() });
    montarTodasGrades();
    if (location.hash) location.hash = ""; else rota();
    aviso(r.papel === "admin" ? "Bem-vindo, administrador" : "Olá, " + r.nome + "!");
    if (r.adminPadrao) setTimeout(() => modal("Troque a senha do administrador", "<p>A senha do administrador ainda é a padrão (1234). Troque em Ponto → Administrador → Configurações.</p>", [{ texto: "OK", classe: "principal" }]), 600);
  } catch (e) {
    $("loginErro").textContent = /desconhecida/i.test(e.message) ? "A planilha precisa ser atualizada (avise o responsável)." : e.message;
  } finally { b.disabled = false; }
}
function sairDoApp(semPerguntar) {
  const sair = () => {
    salvarLogin(null);
    try { sessionStorage.removeItem("ponto_admin"); } catch (e) {}
    montarTodasGrades();
    if (location.hash) location.hash = ""; else rota();
  };
  if (semPerguntar === true) { sair(); aviso("Sessão encerrada. Entre novamente."); return; }
  modal("Sair do app?", "<p>Para entrar de novo será preciso digitar o código de entrada.</p>",
    [{ texto: "Cancelar" }, { texto: "Sair", classe: "perigo", acao: sair }]);
}
// ---------------------------------------------------------------- Saída automática diária às 00:01 (horário de Rondônia)
function corteDiarioLogin(agora) {
  const d = emRondonia(agora);
  let corte = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 1) - FUSO_RONDONIA_MS;   // hoje 00:01 em Rondônia
  if (agora < corte) corte -= 864e5;                                                                     // entre 00:00 e 00:01 vale o de ontem
  return corte;
}
function conferirSaidaDiaria() {
  if (!LOGIN) return false;
  const agora = agoraCerta();
  if (!LOGIN.em) { salvarLogin(Object.assign({}, LOGIN, { em: agora })); return false; }   // logins antigos: contam a partir de agora
  if (LOGIN.em < corteDiarioLogin(agora)) {
    salvarLogin(null);
    try { sessionStorage.removeItem("ponto_admin"); } catch (e) {}
    montarTodasGrades();
    if (location.hash) location.hash = ""; else rota();
    setTimeout(() => modal("Novo dia, novo acesso", "<p>Por segurança, todas as contas saem sozinhas todo dia às <strong>00:01</strong>.</p><p>Digite o seu código de entrada para continuar.</p>", [{ texto: "OK", classe: "principal" }]), 300);
    return true;
  }
  return false;
}
setInterval(conferirSaidaDiaria, 30000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") conferirSaidaDiaria(); });

/** Ao abrir o app, confere se o login salvo ainda vale (código ou senha podem ter mudado). */
async function conferirSessao() {
  if (conferirSaidaDiaria()) return;
  if (!LOGIN || !scriptUrl()) return;
  try {
    const r = await api("entrar", { token: LOGIN.token });
    if (r.nome && r.nome !== LOGIN.nome) { salvarLogin(Object.assign({}, LOGIN, { nome: r.nome })); atualizarBarraUsuario(); }
  } catch (e) {
    if (/expirada|não encontrado|incorreto/i.test(e.message) && LOGIN) sairDoApp(true);
  }
}

// Funcionário logado: os formulários já usam quem está logado
const _identificarPorPin = identificarPorPin;
identificarPorPin = function (titulo, explicacao) {
  if (temIdentidade()) return Promise.resolve({ id: LOGIN.id, nome: LOGIN.nome, pin: LOGIN.token });
  return _identificarPorPin(titulo, explicacao);
};
/** Preenche funcionário + senha com quem está logado e esconde esses campos. Devolve true se preencheu. */
function preencherComLogin(idSelect, idPin) {
  const sel = $(idSelect), pinEl = idPin ? $(idPin) : null, logado = temIdentidade();
  const campoSel = sel.closest(".campo"), campoPin = pinEl && pinEl.closest(".campo");
  if (campoSel) campoSel.classList.toggle("oculto", logado && !!pinEl);
  if (campoPin) campoPin.classList.toggle("oculto", logado);
  if (!logado) return false;
  if (![...sel.options].some(o => o.value === String(LOGIN.id))) sel.insertAdjacentHTML("beforeend", '<option value="' + LOGIN.id + '">' + esc(LOGIN.nome) + "</option>");
  sel.value = String(LOGIN.id);
  if (pinEl) pinEl.value = LOGIN.token;
  return true;
}

document.addEventListener("click", e => {
  const id = e.target && e.target.id;
  if (id === "loginEntrar") entrarNoApp();
  if (id === "btnSair") sairDoApp();
  if (id === "btnPontoLogado" && temIdentidade() && !enviando) { pin = LOGIN.token; confirmarPonto(); }
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target && e.target.id === "loginPin") entrarNoApp(); });

// ---------------------------------------------------------------- Ícone "Administrador" (tela inicial)
// Reúne todas as configurações e controles administrativos, separados pela área a que pertencem.
const GRUPOS_ADMIN = [
  { nome: "Geral", icone: "config", cor: "#546E7A", telas: ["historicogeral", "config"] },
  { nome: "Ponto", icone: "ponto", cor: "#E53935", telas: ["funcionarios", "registros", "horas", "escala", "exportar"] },
  { nome: "Tarefas", modulo: "rotinas", telas: ["afazercontrole"] },
  { nome: "Estoque", modulo: "estoque", telas: ["estoqueitens", "checklisthist"] },
  { nome: "Caixa e Vendas", modulo: "pdv", telas: ["painelvendas", "pendentesadmin", "caixaadmin", "caixapainel", "vendasdia", "produtos", "cupons"] },
  { nome: "Equipamento p/ Manutenção", modulo: "manut", telas: ["manutequip", "manuthist"] },
];
const TITULOS_ADMIN = { config: "Configurações Gerais", afazercontrole: "Controle de Tarefas", caixaadmin: "Administração do Caixa", exportar: "Exportar Relatórios",
  painelvendas: "Painel de vendas", vendasdia: "Vendas do dia", pendentesadmin: "Pedidos pendentes", produtos: "Produtos e modo teste", cupons: "Cupons de desconto" };
(function prepararCentralAdmin() {
  const item = TELAS.find(t => t.tela === "adminmenu");
  if (!item) return;
  const i = MENU.indexOf(item); if (i >= 0) MENU.splice(i, 1);   // sai de dentro do Ponto
  item.titulo = "Administrador"; item.cor = "#263238"; delete item.pai;
  if (!MODULOS.includes(item)) MODULOS.push(item);               // vai para a tela inicial (só o admin vê)
  const usados = new Set(["adminmenu", "manutcontrole"]);
  GRUPOS_ADMIN.forEach(g => g.telas.forEach(t => usados.add(t)));
  const outros = TELAS.filter(t => t.admin && !usados.has(t.tela) && !TELAS.some(x => x.pai === t.tela));
  if (outros.length) GRUPOS_ADMIN.push({ nome: "Outros", icone: "admin", cor: "#37474F", telas: outros.map(t => t.tela) });
  TELAS.forEach(t => {
    if (!GRUPOS_ADMIN.some(g => g.telas.includes(t.tela))) return;
    if (TITULOS_ADMIN[t.tela]) t.titulo = TITULOS_ADMIN[t.tela];
    t.pai = "adminmenu";                                          // voltar leva para o Administrador
    t.admin = true;
  });
})();
function montarCentralAdmin() {
  const c = $("centralAdmin"); if (!c) return;
  c.innerHTML = "";
  if (!ehAdminLogado()) return;
  GRUPOS_ADMIN.forEach((g, k) => {
    const mod = g.modulo ? TELAS.find(t => t.tela === g.modulo) : null;
    const cor = mod ? mod.cor : g.cor, icone = mod ? mod.icone : g.icone;
    const lista = g.telas.map(n => TELAS.find(t => t.tela === n)).filter(Boolean);
    if (!lista.length) return;
    c.insertAdjacentHTML("beforeend", '<div class="grupo-admin" style="border-left-color:' + cor + '">' +
      '<h3><span class="bola-mini" style="background:' + cor + '"><svg viewBox="0 0 24 24"><path d="' + ICONES[icone] + '"/></svg></span>' + esc(g.nome) + "</h3>" +
      '<div id="gradeCentral' + k + '" class="grade"></div></div>');
    montarGrade("gradeCentral" + k, lista);
  });
}
