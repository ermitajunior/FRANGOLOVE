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

registrarModulo({
  icones: {
    rotinas: "M22,5.18L10.59,16.6l-4.24,-4.24 1.41,-1.41 2.83,2.83 10,-10L22,5.18zM19.79,10.22C19.92,10.79 20,11.39 20,12c0,4.42 -3.58,8 -8,8s-8,-3.58 -8,-8c0,-4.42 3.58,-8 8,-8c1.58,0 3.04,0.46 4.28,1.25l1.44,-1.44C16.1,2.67 14.13,2 12,2C6.48,2 2,6.48 2,12c0,5.52 4.48,10 10,10s10,-4.48 10,-10c0,-1.19 -0.22,-2.33 -0.6,-3.39L19.79,10.22z",
  },
  inicio: { tela: "rotinas", titulo: "Rotinas de Afazeres", cor: "#7B1FA2", icone: "rotinas", admin: false, abrir: abrirRotinas, sair: sairRotinas },
  telas: [{ tela: "rotinasadmin", titulo: "Gerenciar Tarefas", cor: "#546E7A", icone: "config", admin: true, abrir: abrirRotinasAdmin, pai: "rotinas" }],
  telasAdmin: ["rotinasadmin"],
  html: `
  <section id="tela-rotinas" class="oculto">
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
document.addEventListener("change", e => { if (e.target && e.target.id === "rotDia") carregarRotinas(); });
document.addEventListener("click", e => {
  const id = e.target && e.target.id;
  if (id === "rotWhats") { if (rotDados && rotDados.tarefas.length) enviarWhatsApp(textoRotinas()); else aviso("Nenhuma tarefa para enviar"); }
  if (id === "rotGerenciar") pedirAdmin(() => { location.hash = "rotinasadmin"; });
  if (id === "rotNova") editarRotina(null);
});
