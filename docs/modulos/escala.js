"use strict";
// Escala mensal dos funcionários (Ponto → Administrador → Escala) e comparação com as batidas:
// atrasos, saídas antecipadas, faltas e horas extras. O funcionário vê a sua escala no Meu Ponto.

const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const DIAS_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const nomeMesAno = mes => NOMES_MES[Number(mes.slice(5, 7)) - 1] + "/" + mes.slice(0, 4);
const diasDoMes = mes => new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
const chaveMes = d => d.getFullYear() + "-" + dois(d.getMonth() + 1);

// ---------------------------------------------------------------- Cálculos
const minutosDe = h => { const [a, b] = String(h).split(":").map(Number); return a * 60 + b; };
const textoMin = m => { m = Math.round(m); return m >= 60 ? Math.floor(m / 60) + "h" + dois(m % 60) : m + " min"; };
function periodosDia(d) {
  const p = [];
  [[d.e1, d.s1], [d.e2, d.s2]].forEach(([e, s]) => {
    if (e && s) { const a = minutosDe(e); let b = minutosDe(s); if (b <= a) b += 1440; p.push([a, b]); } // passa da meia-noite
  });
  return p;
}
const textoIntervalo = m => m >= 60 ? Math.floor(m / 60) + "h" + (m % 60 ? dois(m % 60) : "") : m + " min";
const textoTurno = d => d.e1 + "–" + d.s1 + (d.e2 ? " / " + d.e2 + "–" + d.s2 : "") + (Number(d.int) ? " (intervalo " + textoIntervalo(Number(d.int)) + ")" : "");
const minutosPrevistos = d => Math.max(0, periodosDia(d).reduce((t, p) => t + p[1] - p[0], 0) - (Number(d.int) || 0));

/** Pares entrada→saída por dia (minutos desde a meia-noite do dia da entrada; saída pode passar de 1440). */
function paresPorDia(registros) {
  const mapa = {};
  let aberta = null;
  const add = (ent, sai) => {
    const dia = diaChave(ent.momento), base = inputParaData(dia).getTime();
    (mapa[dia] = mapa[dia] || []).push([(ent.momento - base) / 60000, sai ? (sai.momento - base) / 60000 : null]);
  };
  registros.slice().sort((a, b) => a.momento - b.momento).forEach(r => {
    if (r.tipo === "ENTRADA") { if (aberta) add(aberta, null); aberta = r; }
    else if (aberta) { add(aberta, r); aberta = null; }
  });
  if (aberta) add(aberta, null);
  return mapa;
}

/** Compara o dia previsto com o realizado. */
function compararDia(dia, prevista, pares, tol) {
  const plano = prevista ? periodosDia(prevista) : [];
  const real = pares || [];
  if (!plano.length && !real.length) return null;
  const agora = new Date(), hoje = diaChave(agora.getTime());
  const base = inputParaData(dia).getTime(), agoraMin = (agora.getTime() - base) / 60000;
  const futuro = dia > hoje, ehHoje = dia === hoje;
  const r = { dia: dia, prevista: prevista, previstoMin: prevista ? minutosPrevistos(prevista) : 0, intervaloFeito: null, intervaloCurto: 0,
    trabalhadoMin: real.reduce((t, p) => t + (p[1] !== null ? p[1] - p[0] : 0), 0),
    atraso: 0, antecipada: 0, extra: 0, falta: false, periodoFaltando: 0, foraEscala: !plano.length, previsto: false, emAndamento: false, semSaida: real.some(p => p[1] === null) };
  if (!plano.length) { r.extra = r.trabalhadoMin; return r; }
  if (!real.length) {
    if (futuro || (ehHoje && agoraMin < plano[0][0] + tol)) r.previsto = true; else r.falta = true;
    return r;
  }
  // cada batida vai para o período da escala mais próximo; várias batidas no mesmo período = pausa/intervalo
  const grupos = plano.map(() => []);
  real.forEach(x => {
    let k = 0;
    for (let i = 1; i < plano.length; i++) if (x[0] >= (plano[i - 1][1] + plano[i][0]) / 2) k = i;
    grupos[k].push(x);
  });
  const intPrev = Number(prevista.int) || 0;
  let pausas = 0, temPausa = false;
  grupos.forEach(g => { for (let i = 1; i < g.length; i++) if (g[i - 1][1] !== null) { pausas += g[i][0] - g[i - 1][1]; temPausa = true; } });
  if (plano.length > 1) grupos.forEach((g, k) => { if (k && g.length && grupos[k - 1].length) { const fimAnt = grupos[k - 1][grupos[k - 1].length - 1][1]; if (fimAnt !== null) { pausas += g[0][0] - fimAnt; temPausa = true; } } });
  if (temPausa) r.intervaloFeito = pausas;
  plano.forEach((p, k) => {
    const g = grupos[k];
    const x = g.length ? [g[0][0], g[g.length - 1][1]] : null;
    if (!x) { if (!(ehHoje && agoraMin < p[1])) r.periodoFaltando++; else r.emAndamento = true; return; }
    if (x[0] > p[0] + tol) r.atraso += x[0] - p[0];
    if (x[1] === null) { if (ehHoje && agoraMin < p[1] + 60) r.emAndamento = true; return; }
    if (x[1] < p[1] - tol) r.antecipada += p[1] - x[1];
  });
  if (intPrev && !r.emAndamento && real.every(x => x[1] !== null)) {
    const feito = r.intervaloFeito || 0;
    if (feito < intPrev - tol) r.intervaloCurto = intPrev - feito;
  }
  const sobra = r.trabalhadoMin - r.previstoMin;
  if (!r.emAndamento && sobra > tol) r.extra = sobra;
  return r;
}

/** Comparativo do mês inteiro: lista de dias (previstos ou trabalhados) e totais. */
function comparativoMes(mes, escalaDias, registros, tol) {
  const prevPorDia = {}; escalaDias.forEach(d => { prevPorDia[d.dia] = d; });
  const pares = paresPorDia(registros);
  const dias = [];
  for (let i = 1; i <= diasDoMes(mes); i++) {
    const dia = mes + "-" + dois(i);
    const c = compararDia(dia, prevPorDia[dia], pares[dia], tol);
    if (c) dias.push(c);
  }
  const t = { previstos: escalaDias.length, cumpridos: 0, faltas: 0, atrasos: 0, atrasoMin: 0, antecipadas: 0, antecipadaMin: 0, extraMin: 0, foraEscala: 0, previstoMin: 0, trabalhadoMin: 0, intervalosCurtos: 0 };
  dias.forEach(c => {
    t.previstoMin += c.previstoMin; t.trabalhadoMin += c.trabalhadoMin;
    if (c.falta) t.faltas++;
    if (c.atraso) { t.atrasos++; t.atrasoMin += c.atraso; }
    if (c.antecipada) { t.antecipadas++; t.antecipadaMin += c.antecipada; }
    t.extraMin += c.extra;
    if (c.foraEscala) t.foraEscala++;
    if (!c.foraEscala && !c.falta && !c.previsto && !c.emAndamento && !c.atraso && !c.antecipada && !c.periodoFaltando && !c.intervaloCurto) t.cumpridos++;
    if (c.intervaloCurto) t.intervalosCurtos++;
  });
  return { dias: dias, totais: t };
}

function chipsDia(c) {
  const ch = [];
  if (c.previsto) ch.push('<span class="esc-chip c-prev">🕓 Previsto</span>');
  if (c.emAndamento) ch.push('<span class="esc-chip c-prev">⏳ Em andamento</span>');
  if (c.falta) ch.push('<span class="esc-chip c-ruim">❌ Falta</span>');
  if (c.atraso) ch.push('<span class="esc-chip c-aviso">⏰ Atraso ' + textoMin(c.atraso) + "</span>");
  if (c.antecipada) ch.push('<span class="esc-chip c-aviso">↩ Saída antecipada ' + textoMin(c.antecipada) + "</span>");
  if (c.periodoFaltando) ch.push('<span class="esc-chip c-ruim">⚠ ' + c.periodoFaltando + " período(s) sem registro</span>");
  if (c.semSaida && !c.emAndamento) ch.push('<span class="esc-chip c-aviso">⚠ Sem saída</span>');
  if (c.intervaloCurto) ch.push('<span class="esc-chip c-aviso">☕ Intervalo ' + (c.intervaloFeito ? "de " + textoMin(c.intervaloFeito) : "não registrado") + " (previsto " + textoIntervalo(Number(c.prevista.int)) + ")</span>");
  if (c.foraEscala) ch.push('<span class="esc-chip c-extra">📌 Fora da escala</span>');
  if (c.extra) ch.push('<span class="esc-chip c-extra">➕ Extra ' + textoMin(c.extra) + "</span>");
  if (!ch.length) ch.push('<span class="esc-chip c-ok">✅ Cumprido</span>');
  return ch.join(" ");
}
function htmlTotais(t) {
  return '<div class="esc-totais">' +
    '<div><strong>' + t.previstos + "</strong><span>dias na escala</span></div>" +
    '<div><strong>' + t.cumpridos + "</strong><span>✅ cumpridos</span></div>" +
    '<div class="' + (t.faltas ? "t-ruim" : "") + '"><strong>' + t.faltas + "</strong><span>❌ faltas</span></div>" +
    '<div class="' + (t.atrasos ? "t-aviso" : "") + '"><strong>' + t.atrasos + "</strong><span>⏰ atrasos" + (t.atrasoMin ? " (" + textoMin(t.atrasoMin) + ")" : "") + "</span></div>" +
    '<div class="' + (t.antecipadas ? "t-aviso" : "") + '"><strong>' + t.antecipadas + "</strong><span>↩ saídas antes" + (t.antecipadaMin ? " (" + textoMin(t.antecipadaMin) + ")" : "") + "</span></div>" +
    '<div class="t-extra"><strong>' + (t.extraMin ? textoMin(t.extraMin) : "0") + "</strong><span>➕ horas extras</span></div>" +
    "</div>" +
    '<p class="dica" style="margin-top:4px">Previsto: ' + duracao(t.previstoMin * 60000) + " • Trabalhado: " + duracao(t.trabalhadoMin * 60000) + (t.foraEscala ? " • " + t.foraEscala + " dia(s) fora da escala" : "") + (t.intervalosCurtos ? " • ☕ " + t.intervalosCurtos + " intervalo(s) menor(es) que o previsto" : "") + "</p>";
}
function htmlListaComparativo(comp) {
  if (!comp.dias.length) return '<p class="vazio">Sem escala nem batidas neste mês.</p>';
  return '<ul class="lista">' + comp.dias.map(c => {
    const d = inputParaData(c.dia);
    return '<li style="display:block"><div class="esc-linha"><strong>' + DIAS_CURTOS[d.getDay()] + " " + diaExibir(c.dia).slice(0, 5) + "</strong>" +
      '<span class="t2">' + (c.prevista ? "Escala " + esc(textoTurno(c.prevista)) : "Sem escala") + "</span></div>" +
      '<div class="t2" style="font-size:13px;margin:2px 0 4px">' + (c.trabalhadoMin || c.semSaida ? "Trabalhado: " + duracao(c.trabalhadoMin * 60000) : "Sem batidas") + "</div>" + chipsDia(c) + "</li>";
  }).join("") + "</ul>";
}

function textoEscalaWhats(nome, mes, dias, comp) {
  let t = "*📅 ESCALA — " + nomeMesAno(mes).toUpperCase() + "*\n" + $("nomeEmpresa").textContent + "\nFuncionário: *" + nome + "*\n\n";
  const marcados = new Set(dias.map(d => d.dia));
  dias.forEach(d => { t += DIAS_CURTOS[inputParaData(d.dia).getDay()] + " " + diaExibir(d.dia).slice(0, 5) + " — " + textoTurno(d) + "\n"; });
  const folgas = [];
  for (let i = 1; i <= diasDoMes(mes); i++) if (!marcados.has(mes + "-" + dois(i))) folgas.push(dois(i));
  t += "\n*Folgas:* " + (folgas.length ? folgas.join(", ") : "nenhuma") + "\n*Total:* " + dias.length + " dia(s) • " + duracao(dias.reduce((s, d) => s + minutosPrevistos(d), 0) * 60000) + " previstas";
  if (comp) {
    const x = comp.totais;
    t += "\n\n*Até agora:* ✅ " + x.cumpridos + " cumprido(s) | ❌ " + x.faltas + " falta(s) | ⏰ " + x.atrasos + " atraso(s) | ↩ " + x.antecipadas + " saída(s) antes | ➕ " + (x.extraMin ? textoMin(x.extraMin) : "0") + " extra";
  }
  return t;
}

// ---------------------------------------------------------------- Tela do administrador
let escFuncs = [], escDias = {}, escTol = 10;   // escDias: { "aaaa-mm-dd": {e1,s1,e2,s2} }
async function abrirEscala() {
  const selM = $("escMes");
  if (!selM.options.length) {
    const hoje = new Date();
    for (let k = -2; k <= 3; k++) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() + k, 1);
      selM.insertAdjacentHTML("beforeend", '<option value="' + chaveMes(d) + '"' + (k === 0 ? " selected" : "") + ">" + nomeMesAno(chaveMes(d)) + "</option>");
    }
  }
  try {
    escFuncs = (await api("funcionarios")).funcionarios.filter(f => f.ativo);
    const sel = $("escFunc"), atual = sel.value;
    sel.innerHTML = '<option value="">Escolha o funcionário</option>' + escFuncs.map(f => '<option value="' + f.id + '">' + esc(f.nome) + "</option>").join("");
    if (atual) sel.value = atual;
    const info = await api("info"); escTol = Number(info.tolerancia) || 0;
  } catch (e) { aviso(e.message); }
  carregarEscala();
}
async function carregarEscala() {
  const fid = Number($("escFunc").value), mes = $("escMes").value;
  $("escConteudo").classList.toggle("oculto", !fid);
  if (!fid) return;
  $("escCalendario").innerHTML = '<p class="vazio">Carregando…</p>';
  try {
    const r = await api("escalaMes", { funcionarioId: fid, mes: mes });
    escDias = {}; r.dias.forEach(d => { escDias[d.dia] = { e1: d.e1, s1: d.s1, e2: d.e2, s2: d.s2, int: Number(d.int) || 0 }; });
  } catch (e) { $("escCalendario").innerHTML = '<p class="vazio">' + esc(e.message) + "</p>"; return; }
  desenharCalendario();
  carregarComparativoAdmin();
}
function horarioPadrao() {
  return { e1: $("escE1").value, s1: $("escS1").value, e2: $("escE2").value, s2: $("escS2").value, int: lerIntervalo($("escInt").value) };
}
function desenharCalendario() {
  const mes = $("escMes").value, n = diasDoMes(mes), primeiro = inputParaData(mes + "-01").getDay();
  let html = '<div class="cal">' + DIAS_CURTOS.map(d => '<div class="cal-cab">' + d + "</div>").join("");
  for (let i = 0; i < primeiro; i++) html += '<div class="cal-vazio"></div>';
  const hoje = diaChave(Date.now());
  for (let i = 1; i <= n; i++) {
    const dia = mes + "-" + dois(i), d = escDias[dia];
    html += '<button class="cal-dia' + (d ? " on" : "") + (dia === hoje ? " hoje" : "") + '" data-dia="' + dia + '"><b>' + i + "</b>" +
      (d ? "<small>" + esc(d.e1 + "–" + d.s1) + (d.e2 ? "<br>" + esc(d.e2 + "–" + d.s2) : "") + (Number(d.int) ? "<br>☕" + textoIntervalo(Number(d.int)) : "") + "</small>" : "<small>folga</small>") + "</button>";
  }
  $("escCalendario").innerHTML = html + "</div>";
  const marcados = Object.keys(escDias).length;
  $("escResumoDias").textContent = marcados + " dia(s) de trabalho • " + (n - marcados) + " folga(s) • " + duracao(Object.values(escDias).reduce((t, d) => t + minutosPrevistos(d), 0) * 60000) + " previstas";
  document.querySelectorAll(".cal-dia").forEach(b => b.onclick = () => tocarDia(b.dataset.dia));
}
function lerIntervalo(v) {
  v = String(v || "").trim(); if (!v) return 0;
  const m = v.match(/^(\d{1,2}):(\d{2})$/); return m ? Number(m[1]) * 60 + Number(m[2]) : Math.round(Number(v) || 0);
}
const intervaloInput = m => m ? dois(Math.floor(m / 60)) + ":" + dois(m % 60) : "";
function validarHorario(h) {
  if (!h.e1 || !h.s1) return "Preencha entrada e saída do 1º período";
  if ((h.e2 && !h.s2) || (!h.e2 && h.s2)) return "Complete o 2º período (entrada e saída) ou deixe os dois vazios";
  const total = periodosDia(h).reduce((t, p) => t + p[1] - p[0], 0);
  if (h.int < 0 || h.int >= total) return "O intervalo precisa ser menor que o horário do dia";
  return "";
}
function tocarDia(dia) {
  const d = escDias[dia];
  if (!d) {
    const h = horarioPadrao(), erro = validarHorario(h);
    if (erro) { aviso("Horário padrão: " + erro); return; }
    escDias[dia] = h; desenharCalendario(); return;
  }
  modal("Dia " + diaExibir(dia) + " (" + DIAS_CURTOS[inputParaData(dia).getDay()] + ")",
    '<p class="dica">1º período</p><div class="linha"><div><label>Entrada</label><input type="time" id="mEscE1" value="' + d.e1 + '"></div><div><label>Saída</label><input type="time" id="mEscS1" value="' + d.s1 + '"></div></div>' +
    '<p class="dica">2º período (opcional)</p><div class="linha"><div><label>Entrada</label><input type="time" id="mEscE2" value="' + (d.e2 || "") + '"></div><div><label>Saída</label><input type="time" id="mEscS2" value="' + (d.s2 || "") + '"></div></div>' +
    '<p class="dica">☕ Intervalo (horas:minutos, vazio = sem intervalo)</p><input type="time" id="mEscInt" value="' + intervaloInput(Number(d.int) || 0) + '" style="max-width:160px">',
    [{ texto: "Folga (desmarcar)", classe: "perigo", acao: () => { delete escDias[dia]; desenharCalendario(); } },
     { texto: "Cancelar" },
     { texto: "OK", classe: "principal", acao: () => {
        const h = { e1: $("mEscE1").value, s1: $("mEscS1").value, e2: $("mEscE2").value, s2: $("mEscS2").value, int: lerIntervalo($("mEscInt").value) };
        const erro = validarHorario(h); if (erro) throw new Error(erro);
        escDias[dia] = h; desenharCalendario();
     } }]);
}
function marcarDias(filtro) {
  const h = horarioPadrao(), erro = validarHorario(h);
  if (erro) { aviso("Horário padrão: " + erro); return; }
  const mes = $("escMes").value;
  for (let i = 1; i <= diasDoMes(mes); i++) {
    const dia = mes + "-" + dois(i);
    if (filtro(inputParaData(dia).getDay(), dia)) escDias[dia] = Object.assign({}, h);
  }
  desenharCalendario();
}
async function salvarEscalaAdmin() {
  const fid = Number($("escFunc").value), mes = $("escMes").value;
  const dias = Object.keys(escDias).sort().map(dia => Object.assign({ dia: dia }, escDias[dia]));
  const b = $("escSalvar"); b.disabled = true;
  try {
    const r = await api("salvarEscala", { funcionarioId: fid, mes: mes, dias: dias });
    aviso("Escala salva: " + r.dias + " dia(s)");
    carregarComparativoAdmin();
  } catch (e) { aviso(e.message); } finally { b.disabled = false; }
}
let escComp = null;
async function carregarComparativoAdmin() {
  const fid = Number($("escFunc").value), mes = $("escMes").value;
  const div = $("escComparativo"); div.innerHTML = '<p class="vazio">Calculando…</p>';
  try {
    const ini = inputParaData(mes + "-01").getTime(), fim = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 1, 6).getTime(); // inclui madrugada do dia 1º seguinte
    const regs = (await api("registros", { inicio: ini, fim: fim, funcionarioId: fid })).registros;
    const salvos = (await api("escalaMes", { funcionarioId: fid, mes: mes })).dias;
    escComp = comparativoMes(mes, salvos, regs, escTol);
    div.innerHTML = '<p class="dica">Tolerância: ' + escTol + " min (muda em Configurações). Compara a escala <strong>salva</strong> com as batidas.</p>" + htmlTotais(escComp.totais) + htmlListaComparativo(escComp);
  } catch (e) { div.innerHTML = '<p class="vazio">' + esc(e.message) + "</p>"; }
}
function enviarEscalaAdmin() {
  const fid = Number($("escFunc").value), mes = $("escMes").value, f = escFuncs.find(x => x.id === fid);
  const dias = Object.keys(escDias).sort().map(dia => Object.assign({ dia: dia }, escDias[dia]));
  if (!dias.length) { aviso("A escala deste mês está vazia"); return; }
  enviarWhatsApp(textoEscalaWhats(f ? f.nome : "", mes, dias, escComp), f && f.celular);
}

// ---------------------------------------------------------------- Meu Ponto (funcionário)
let mpEscMes = null;
function escalaNoMeuPonto(r) {
  const div = $("mpEscala");
  if (!r.escala) { div.innerHTML = ""; return; }
  const hoje = new Date();
  const meses = [-1, 0, 1].map(k => chaveMes(new Date(hoje.getFullYear(), hoje.getMonth() + k, 1)));
  if (!mpEscMes || !meses.includes(mpEscMes)) mpEscMes = meses[1];
  const dias = r.escala.filter(d => d.dia.slice(0, 7) === mpEscMes);
  const regs = r.registros.filter(x => diaChave(x.momento).slice(0, 7) === mpEscMes);
  const comp = comparativoMes(mpEscMes, dias, regs, Number(r.tolerancia) || 0);
  div.innerHTML = '<h3 class="secao-titulo">📅 Minha escala</h3>' +
    '<div class="abas-controle">' + meses.map(m => '<button class="btn' + (m === mpEscMes ? " principal" : "") + '" data-mp-mes="' + m + '">' + NOMES_MES[Number(m.slice(5, 7)) - 1].slice(0, 3) + "/" + m.slice(2, 4) + "</button>").join("") + "</div>" +
    (dias.length ? htmlTotais(comp.totais) + htmlListaComparativo(comp) +
      '<button class="btn whats largo" id="mpEscWhats" style="margin-top:6px">📲 Enviar minha escala no WhatsApp</button>'
      : '<p class="vazio">A escala de ' + nomeMesAno(mpEscMes) + " ainda não foi lançada.</p>");
  div.querySelectorAll("[data-mp-mes]").forEach(b => b.onclick = () => { mpEscMes = b.dataset.mpMes; escalaNoMeuPonto(r); });
  const bw = $("mpEscWhats"); if (bw) bw.onclick = () => enviarWhatsApp(textoEscalaWhats(r.nome, mpEscMes, dias, comp), r.celular);
}

// ---------------------------------------------------------------- Registro (dentro de Ponto → Administrador)
(function () {
  ICONES.escala = "M19,4h-1V2h-2v2H8V2H6v2H5C3.89,4 3.01,4.9 3.01,6L3,20c0,1.1 0.89,2 2,2h14c1.1,0 2,-0.9 2,-2V6C21,4.9 20.1,4 19,4zM19,20H5V10h14V20zM9,14H7v-2h2V14zM13,14h-2v-2h2V14zM17,14h-2v-2h2V14zM9,18H7v-2h2V18zM13,18h-2v-2h2V18zM17,18h-2v-2h2V18z";
  const item = { tela: "escala", titulo: "Escala", cor: "#AD1457", icone: "escala", admin: true, abrir: abrirEscala };
  const pos = ADMIN_MENU.findIndex(m => m.tela === "horas");
  ADMIN_MENU.splice(pos >= 0 ? pos + 1 : ADMIN_MENU.length, 0, item);
  TELAS.push(item);
  TELAS_ADMIN.push("escala");
  document.querySelector("main").insertAdjacentHTML("beforeend", `
  <section id="tela-escala" class="oculto">
    <div class="painel"><div class="linha">
      <div><label>Funcionário</label><select id="escFunc"></select></div>
      <div><label>Mês</label><select id="escMes"></select></div>
    </div></div>
    <div id="escConteudo" class="oculto">
      <div class="painel">
        <strong>Horário padrão</strong>
        <p class="dica" style="margin:2px 0 8px">Toque num dia para marcar com este horário. Toque num dia marcado para mudar o horário ou deixar de folga.</p>
        <div class="linha"><div><label>Entrada</label><input type="time" id="escE1" value="10:00"></div><div><label>Saída</label><input type="time" id="escS1" value="18:00"></div></div>
        <div class="linha" style="margin-top:6px"><div><label>Entrada 2 (opcional)</label><input type="time" id="escE2" value=""></div><div><label>Saída 2 (opcional)</label><input type="time" id="escS2" value=""></div></div>
        <div class="campo" style="margin-top:6px"><label>☕ Tempo de intervalo (horas:minutos)</label><input type="time" id="escInt" value="01:00" style="max-width:160px"></div>
        <div class="barra-acoes" style="margin-bottom:0">
          <button class="btn" data-esc-marcar="semana">Marcar seg a sáb</button>
          <button class="btn" data-esc-marcar="todos">Marcar todos</button>
          <button class="btn perigo" data-esc-marcar="nenhum">Desmarcar todos</button>
        </div>
      </div>
      <p class="dica" id="escResumoDias"></p>
      <div id="escCalendario"></div>
      <div class="barra-acoes">
        <button class="btn principal" id="escSalvar">💾 Salvar escala</button>
        <button class="btn whats" id="escWhats">📲 Enviar escala no WhatsApp</button>
      </div>
      <h3 class="secao-titulo">📊 Escala × batidas (atrasos, faltas e extras)</h3>
      <div id="escComparativo"></div>
    </div>
  </section>`);
})();

document.addEventListener("change", e => { if (e.target && (e.target.id === "escFunc" || e.target.id === "escMes")) carregarEscala(); });
document.addEventListener("click", e => {
  const id = e.target && e.target.id;
  if (id === "escSalvar") salvarEscalaAdmin();
  if (id === "escWhats") enviarEscalaAdmin();
  const m = e.target && e.target.closest ? e.target.closest("[data-esc-marcar]") : null;
  if (m) {
    const tipo = m.dataset.escMarcar;
    if (tipo === "nenhum") { escDias = {}; desenharCalendario(); }
    else marcarDias(tipo === "semana" ? (dow => dow >= 1 && dow <= 6) : (() => true));
  }
});
