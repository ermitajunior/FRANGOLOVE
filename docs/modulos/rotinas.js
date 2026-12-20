"use strict";
// Rotinas de afazeres: tarefas do dia por período; o funcionário se identifica com o PIN do Ponto e marca o que fez.

const PERIODOS = ["Abertura", "Durante o dia", "Fechamento"];
let rotDados = null, rotQuem = null;

async function abrirRotinas() {
  if (!$("rotDia").value) $("rotDia").value = hojeChave();
  atualizarQuemRotinas();
  await carregarRotinas();
}
function sairRotinas() { rotQuem = null; }

function atualizarQuemRotinas() {
  const caixa = $("rotQuem");
  if (rotQuem) {
    caixa.className = "identificado";
    caixa.innerHTML = "<span>✔ Marcando como: " + esc(rotQuem.nome) + '</span><button class="btn" id="rotSair">Sair</button>';
    $("rotSair").onclick = () => { rotQuem = null; atualizarQuemRotinas(); };
  } else {
    caixa.className = "identificado nao";
    caixa.innerHTML = "<span>Toque numa tarefa para marcar. Será pedido o seu código.</span>";
  }
}

async function carregarRotinas() {
  const ul = $("rotLista");
  ul.innerHTML = '<p class="vazio">Carregando…</p>';
  try { rotDados = await api("rotinasDia", { dia: $("rotDia").value }); }
  catch (e) { ul.innerHTML = '<p class="vazio">' + esc(e.message) + "</p>"; return; }
  const ehHoje = rotDados.dia === rotDados.hoje;
  const feitas = new Map(rotDados.feitas.map(f => [f.rotinaId, f]));
  const total = rotDados.tarefas.length, nFeitas = rotDados.tarefas.filter(t => feitas.has(t.id)).length;
  $("rotResumo").textContent = total ? nFeitas + " de " + total + " tarefa(s) feita(s)" + (ehHoje ? "" : " — " + diaExibir(rotDados.dia) + " (somente consulta)") : "";
  $("rotBarra").style.width = total ? Math.round(nFeitas / total * 100) + "%" : "0";
  if (!total) { ul.innerHTML = '<p class="vazio">Nenhuma tarefa cadastrada. Peça ao administrador para cadastrar em "Gerenciar tarefas".</p>'; return; }
  ul.innerHTML = "";
  PERIODOS.forEach(per => {
    const tarefas = rotDados.tarefas.filter(t => t.periodo === per);
    if (!tarefas.length) return;
    const h = document.createElement("h3"); h.className = "secao-titulo"; h.textContent = per; ul.appendChild(h);
    const lista = document.createElement("ul"); lista.className = "lista";
    tarefas.forEach(t => {
      const f = feitas.get(t.id);
      const li = document.createElement("li");
      li.className = "tarefa" + (f ? " feita" : "");
      li.innerHTML = '<div class="esq"><div class="marca">' + (f ? "✓" : "") + '</div><div><div class="t1">' + esc(t.tarefa) + '</div>' +
        '<div class="t2">' + (f ? "Feita por " + esc(f.funcionario) + " às " + esc(f.hora) : "Pendente") + "</div></div></div>";
      li.onclick = () => ehHoje ? alternarRotina(t, f) : aviso("Só é possível marcar as tarefas de hoje");
      lista.appendChild(li);
    });
    ul.appendChild(lista);
  });
}

async function alternarRotina(t, feita) {
  if (!rotQuem) {
    rotQuem = await identificarPorPin("Quem está fazendo?", "Digite o seu código de entrada para marcar as tarefas.");
    atualizarQuemRotinas();
    if (!rotQuem) return;
  }
  if (feita && !(await confirmar("Desmarcar tarefa?", 'A tarefa "' + t.tarefa + '" voltará para pendente.', "Desmarcar", true))) return;
  try {
    await api("marcarRotina", { pin: rotQuem.pin, rotinaId: t.id, desfazer: !!feita });
    await carregarRotinas();
  } catch (e) { aviso(e.message); }
}

function textoRotinas() {
  const feitas = new Map(rotDados.feitas.map(f => [f.rotinaId, f]));
  let txt = "*ROTINAS DE AFAZERES — " + $("nomeEmpresa").textContent + "*\n" + diaExibir(rotDados.dia) + "\n";
  PERIODOS.forEach(per => {
    const tarefas = rotDados.tarefas.filter(t => t.periodo === per);
    if (!tarefas.length) return;
    txt += "\n*" + per + "*\n";
    tarefas.forEach(t => {
      const f = feitas.get(t.id);
      txt += (f ? "✅ " : "⬜ ") + t.tarefa + (f ? " — " + f.funcionario + " " + f.hora : " — pendente") + "\n";
    });
  });
  const n = rotDados.tarefas.filter(t => feitas.has(t.id)).length;
  return txt + "\n*Resumo:* " + n + " de " + rotDados.tarefas.length + " feita(s)";
}

// ---------------------------------------------------------------- Gerenciar tarefas (administrador)
let rotTodas = [];
async function abrirRotinasAdmin() {
  const ul = $("rotAdmLista"); ul.innerHTML = '<li class="vazio">Carregando…</li>';
  try { rotTodas = (await api("rotinasTodas")).rotinas; } catch (e) { ul.innerHTML = '<li class="vazio">' + esc(e.message) + "</li>"; return; }
  if (!rotTodas.length) { ul.innerHTML = '<li class="vazio">Nenhuma tarefa cadastrada.</li>'; return; }
  ul.innerHTML = "";
  PERIODOS.forEach(per => rotTodas.filter(t => t.periodo === per).forEach(t => {
    const li = document.createElement("li"); li.className = "clicavel" + (t.ativa ? "" : " inativo");
    li.innerHTML = '<div><div class="t1">' + esc(t.tarefa) + '</div><div class="t2">' + esc(per) + (t.ativa ? "" : " • INATIVA") + "</div></div>";
    li.onclick = () => editarRotina(t);
    ul.appendChild(li);
  }));
}
function editarRotina(t) {
  const v = t || { tarefa: "", periodo: "Abertura", ativa: true };
  modal(t ? "Editar tarefa" : "Nova tarefa",
    '<div class="campo"><label>Tarefa</label><input id="mRotTarefa" maxlength="200" value="' + esc(v.tarefa) + '" placeholder="Ex.: Ligar a fritadeira e conferir o óleo"></div>' +
    '<div class="campo"><label>Período</label><select id="mRotPer">' + PERIODOS.map(p => "<option" + (p === v.periodo ? " selected" : "") + ">" + p + "</option>").join("") + "</select></div>" +
    '<label class="check"><input type="checkbox" id="mRotAtiva"' + (v.ativa ? " checked" : "") + "> Ativa (aparece na lista do dia)</label>",
    [{ texto: "Cancelar" },
     { texto: "Salvar", classe: "principal", acao: async () => {
        await api("salvarRotina", { rotina: { id: t ? t.id : 0, tarefa: $("mRotTarefa").value, periodo: $("mRotPer").value, ativa: $("mRotAtiva").checked } });
        aviso("Tarefa salva"); abrirRotinasAdmin();
     } }]);
}

// ---------------------------------------------------------------- Afazer Semanal e Mensal
// Cada item: [nome, partes opcionais]. Cada linha recebe "Conferido" ou "Não conferido".
const AFAZERES = {
  Semanal: [
    ["Limpar e organizar a geladeira"],
    ["Lavar fogão", ["Pés", "Grade", "Chapa"]],
    ["Limpar micro-ondas"],
    ["Limpar bancadas de alumínio e organizar"],
    ["Lavar lixeiro", ["Dentro", "Fora"]],
    ["Organizar despensa", ["Embaixo da bancada"]],
    ["Limpar freezer das bebidas"],
    ["Lavar lateral das fritadeiras"],
    ["Lavar baldes e bacias"],
    ["Recolher lixo do buraco de saída de água e jogar água limpa para limpar"],
  ],
  Mensal: [
    ["Limpar geladeira e freezer (descongelar)"],
    ["Lavar bancada de alumínio", ["Cima", "Baixo"]],
    ["Lavar a escada"],
    ["Limpar escritório"],
    ["Limpar despensa"],
    ["Limpar freezer de cima"],
    ["Lavar frente da loja", ["Arrastar freezer", "Dentro do armário"]],
    ["Lavar bandejas"],
    ["Lavar a porta de ferro"],
    ["Lavar a coifa"],
  ],
};
let afzTipo = "Semanal", afzRespostas = {}, afzSalvo = null;
const chaveAfz = (item, parte) => item + "||" + (parte || "");
const rascunhoAfz = tipo => { try { return JSON.parse(localStorage.getItem("ponto_afazer_" + tipo) || "{}"); } catch (e) { return {}; } };
const guardarAfz = () => { try { localStorage.setItem("ponto_afazer_" + afzTipo, JSON.stringify(afzRespostas)); } catch (e) {} };

/** Lista de linhas do formulário: { item, parte } */
function linhasAfazer(tipo) {
  const out = [];
  AFAZERES[tipo].forEach(([item, partes]) => {
    if (partes && partes.length) partes.forEach(p => out.push({ item: item, parte: p }));
    else out.push({ item: item, parte: "" });
  });
  return out;
}

async function abrirAfazer(tipo) {
  afzTipo = tipo; afzSalvo = null; afzRespostas = rascunhoAfz(tipo);
  const sec = $("tela-afazer" + tipo.toLowerCase());
  sec.innerHTML =
    '<p class="dica" id="afzUltimo' + tipo + '">Carregando…</p>' +
    '<div class="legenda"><span class="sit-maximo">✅ Conferido</span><span class="sit-risco">❌ Não conferido</span></div>' +
    '<p class="dica" id="afzConta' + tipo + '" style="margin-bottom:0"></p><div class="progresso"><div id="afzBarra' + tipo + '" style="width:0"></div></div>' +
    '<div id="afzLista' + tipo + '"></div>' +
    '<div id="afzAcoes' + tipo + '" class="barra-acoes"><button class="btn principal largo" data-afz="finalizar">✔ Finalizar formulário</button></div>';
  const lista = $("afzLista" + tipo);
  AFAZERES[tipo].forEach(([item, partes]) => {
    const bloco = document.createElement("div"); bloco.className = "afz-item";
    const sub = partes && partes.length ? partes : [""];
    bloco.innerHTML = '<div class="afz-nome">' + esc(item) + "</div>" + sub.map(p =>
      '<div class="afz-linha" data-chave="' + esc(chaveAfz(item, p)) + '">' + (p ? '<span class="afz-parte">• ' + esc(p) + "</span>" : '<span class="afz-parte"></span>') +
      '<div class="afz-botoes"><button class="afz-sim" data-sit="Conferido">✅ Conferido</button><button class="afz-nao" data-sit="Não conferido">❌ Não conferido</button></div></div>').join("");
    lista.appendChild(bloco);
  });
  lista.querySelectorAll(".afz-linha").forEach(linha => {
    const chave = linha.dataset.chave;
    linha.querySelectorAll("button").forEach(b => b.onclick = () => {
      afzRespostas[chave] = afzRespostas[chave] === b.dataset.sit ? "" : b.dataset.sit; // tocar de novo desmarca
      guardarAfz(); pintarAfz();
    });
  });
  sec.querySelector('[data-afz="finalizar"]').onclick = () => finalizarAfazer(tipo);
  pintarAfz();
  try {
    const r = await api("ultimoAfazer", { tipo: tipo });
    $("afzUltimo" + tipo).textContent = r.ultimo ? "Último formulário: " + r.ultimo.quando + " por " + r.ultimo.funcionario + "." : "Nenhum formulário " + tipo.toLowerCase() + " enviado ainda.";
  } catch (e) { $("afzUltimo" + tipo).textContent = ""; }
}
function pintarAfz() {
  const tipo = afzTipo, todas = linhasAfazer(tipo);
  document.querySelectorAll("#afzLista" + tipo + " .afz-linha").forEach(linha => {
    const sit = afzRespostas[linha.dataset.chave] || "";
    linha.querySelector(".afz-sim").classList.toggle("ativo", sit === "Conferido");
    linha.querySelector(".afz-nao").classList.toggle("ativo", sit === "Não conferido");
  });
  const marcadas = todas.filter(l => afzRespostas[chaveAfz(l.item, l.parte)]).length;
  $("afzConta" + tipo).textContent = marcadas + " de " + todas.length + " marcado(s)";
  $("afzBarra" + tipo).style.width = Math.round(marcadas / todas.length * 100) + "%";
}
async function finalizarAfazer(tipo) {
  const todas = linhasAfazer(tipo);
  const faltam = todas.filter(l => !afzRespostas[chaveAfz(l.item, l.parte)]).length;
  if (faltam && !(await confirmar("Finalizar formulário?", faltam + " linha(s) sem marcação serão enviadas como NÃO MARCADO.", "Finalizar"))) return;
  const quem = await identificarPorPin("Quem preencheu?", "Digite o seu código de entrada para registrar o formulário " + tipo.toLowerCase() + ".");
  if (!quem) return;
  try {
    const respostas = todas.map(l => ({ item: l.item, parte: l.parte, situacao: afzRespostas[chaveAfz(l.item, l.parte)] || "Não marcado" }));
    const r = await api("salvarAfazer", { pin: quem.pin, tipo: tipo, respostas: respostas });
    afzSalvo = { r: r, respostas: respostas };
    try { localStorage.removeItem("ponto_afazer_" + tipo); } catch (e) {}
    const acoes = $("afzAcoes" + tipo);
    acoes.innerHTML = '<div class="painel" style="flex:1 1 100%;margin:0"><strong>Formulário salvo ✔</strong><p class="dica" style="margin:4px 0 0">' +
      esc("Nº " + r.id + " • " + fmtData(r.momento) + " " + fmtHoraCurta(r.momento) + " • " + r.funcionario) + "</p></div>" +
      '<button class="btn whats largo" data-afz="whats" style="font-size:17px;padding:15px">📲 Enviar no WhatsApp</button>' +
      '<button class="btn largo" data-afz="novo">Preencher novo formulário</button>';
    acoes.querySelector('[data-afz="whats"]').onclick = () => enviarWhatsApp(textoAfazer(tipo, afzSalvo));
    acoes.querySelector('[data-afz="novo"]').onclick = () => abrirAfazer(tipo);
    $("afzUltimo" + tipo).textContent = "Último formulário: " + fmtData(r.momento) + " " + fmtHoraCurta(r.momento) + " por " + r.funcionario + ".";
    acoes.scrollIntoView({ behavior: "smooth" });
  } catch (e) { aviso(e.message); }
}
function textoAfazer(tipo, salvo) {
  const sit = {}; salvo.respostas.forEach(x => { sit[chaveAfz(x.item, x.parte)] = x.situacao; });
  const em = s => s === "Conferido" ? "✅" : s === "Não conferido" ? "❌" : "⬜";
  let t = "*🧹 AFAZER " + tipo.toUpperCase() + " — " + $("nomeEmpresa").textContent + "*\n" +
    fmtData(salvo.r.momento) + " " + fmtHoraCurta(salvo.r.momento) + " • Responsável: " + salvo.r.funcionario + "\n\n";
  AFAZERES[tipo].forEach(([item, partes]) => {
    if (partes && partes.length) {
      t += "*" + item + ":*\n" + partes.map(p => "   " + em(sit[chaveAfz(item, p)]) + " " + p).join("\n") + "\n";
    } else {
      t += em(sit[chaveAfz(item, "")]) + " " + item + "\n";
    }
  });
  const c = { ok: 0, nao: 0, vazio: 0 };
  salvo.respostas.forEach(x => { if (x.situacao === "Conferido") c.ok++; else if (x.situacao === "Não conferido") c.nao++; else c.vazio++; });
  return t + "\n*Resumo:* ✅ " + c.ok + " conferido(s) | ❌ " + c.nao + " não conferido(s)" + (c.vazio ? " | ⬜ " + c.vazio + " não marcado(s)" : "") +
    "\nLegenda: ✅ Conferido | ❌ Não conferido" + (c.vazio ? " | ⬜ Não marcado" : "");
}

registrarModulo({
  icones: {
    semanal: "M19,4h-1V2h-2v2H8V2H6v2H5C3.89,4 3.01,4.9 3.01,6L3,20c0,1.1 0.89,2 2,2h14c1.1,0 2,-0.9 2,-2V6C21,4.9 20.1,4 19,4zM19,20H5V10h14V20zM9,14H7v-2h2V14zM13,14h-2v-2h2V14zM17,14h-2v-2h2V14zM9,18H7v-2h2V18zM13,18h-2v-2h2V18zM17,18h-2v-2h2V18z",
    mensal: "M17,12h-5v5h5v-5zM16,1v2H8V1H6v2H5c-1.11,0 -1.99,0.9 -1.99,2L3,19c0,1.1 0.89,2 2,2h14c1.1,0 2,-0.9 2,-2V5c0,-1.1 -0.9,-2 -2,-2h-1V1h-2zM19,19H5V8h14v11z",
    rotinas: "M22,5.18L10.59,16.6l-4.24,-4.24 1.41,-1.41 2.83,2.83 10,-10L22,5.18zM19.79,10.22C19.92,10.79 20,11.39 20,12c0,4.42 -3.58,8 -8,8s-8,-3.58 -8,-8c0,-4.42 3.58,-8 8,-8c1.58,0 3.04,0.46 4.28,1.25l1.44,-1.44C16.1,2.67 14.13,2 12,2C6.48,2 2,6.48 2,12c0,5.52 4.48,10 10,10s10,-4.48 10,-10c0,-1.19 -0.22,-2.33 -0.6,-3.39L19.79,10.22z",
  },
  inicio: { tela: "rotinas", titulo: "Rotinas de Afazeres", cor: "#7B1FA2", icone: "rotinas", admin: false, abrir: () => {} },
  telas: [
    { tela: "rotinasdia", titulo: "Afazer Diário", cor: "#7B1FA2", icone: "rotinas", admin: false, abrir: abrirRotinas, sair: sairRotinas, pai: "rotinas" },
    { tela: "afazersemanal", titulo: "Afazer Semanal", cor: "#00897B", icone: "semanal", admin: false, abrir: () => abrirAfazer("Semanal"), pai: "rotinas" },
    { tela: "afazermensal", titulo: "Afazer Mensal", cor: "#3949AB", icone: "mensal", admin: false, abrir: () => abrirAfazer("Mensal"), pai: "rotinas" },
    { tela: "rotinasadmin", titulo: "Gerenciar Tarefas", cor: "#546E7A", icone: "config", admin: true, abrir: abrirRotinasAdmin, pai: "rotinasdia" },
  ],
  telasAdmin: ["rotinasadmin"],
  grades: [["gradeRotinas", null]],
  html: `
  <section id="tela-rotinas" class="oculto">
    <div id="gradeRotinas" class="grade"></div>
  </section>
  <section id="tela-afazersemanal" class="oculto"></section>
  <section id="tela-afazermensal" class="oculto"></section>
  <section id="tela-rotinasdia" class="oculto">
    <div class="linha" style="margin-bottom:8px"><div><label>Dia</label><input type="date" id="rotDia"></div></div>
    <div id="rotQuem" class="identificado nao"></div>
    <p class="dica" id="rotResumo" style="margin-bottom:0"></p>
    <div class="progresso"><div id="rotBarra" style="width:0"></div></div>
    <div id="rotLista"></div>
    <div class="barra-acoes">
      <button class="btn whats" id="rotWhats">Enviar resumo no WhatsApp</button>
      <button class="btn" id="rotGerenciar">⚙ Gerenciar tarefas</button>
    </div>
  </section>
  <section id="tela-rotinasadmin" class="oculto">
    <button class="btn principal largo" id="rotNova">+ Nova tarefa</button>
    <p class="dica">Toque numa tarefa para editar ou desativar.</p>
    <ul id="rotAdmLista" class="lista"></ul>
  </section>`,
});
GRADES_EXTRAS[GRADES_EXTRAS.length - 1][1] = TELAS.filter(t => t.pai === "rotinas");
document.addEventListener("change", e => { if (e.target && e.target.id === "rotDia") carregarRotinas(); });
document.addEventListener("click", e => {
  const id = e.target && e.target.id;
  if (id === "rotWhats") { if (rotDados && rotDados.tarefas.length) enviarWhatsApp(textoRotinas()); else aviso("Nenhuma tarefa para enviar"); }
  if (id === "rotGerenciar") pedirAdmin(() => { location.hash = "rotinasadmin"; });
  if (id === "rotNova") editarRotina(null);
});
