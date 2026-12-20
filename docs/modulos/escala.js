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

// ---------------------------------------------------------------- Escala desenhada (JPEG / PDF)
async function imagemEscala(nome, mes, dias) {
  const L = 1080, M = 36, fonte = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const porDia = {}; dias.forEach(d => { porDia[d.dia] = d; });
  const n = diasDoMes(mes), primeiro = inputParaData(mes + "-01").getDay(), linhas = Math.ceil((primeiro + n) / 7);
  const ALT = 290, INFO = 150, CAB = 46, CEL = 150, cw = (L - 2 * M) / 7;
  const H = ALT + INFO + CAB + linhas * CEL + 170;
  const cv = document.createElement("canvas"); cv.width = L; cv.height = H;
  const g = cv.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, L, H);
  // topo no estilo da fachada (igual ao comprovante)
  const grad = g.createRadialGradient(L / 2, ALT / 2, 20, L / 2, ALT / 2, L / 1.6);
  grad.addColorStop(0, "#D32F2F"); grad.addColorStop(0.6, "#B71C1C"); grad.addColorStop(1, "#9E1B22");
  g.fillStyle = grad; g.fillRect(0, 0, L, ALT);
  const textura = await carregarImagem("textura_comprovante.png");
  if (textura) { g.fillStyle = g.createPattern(textura, "repeat"); g.fillRect(0, 0, L, ALT); }
  const logo = await carregarImagem("logo_contorno.png");
  if (logo) {
    const e = Math.min(380 / logo.width, 200 / logo.height), lw = logo.width * e, lh = logo.height * e;
    g.save(); g.shadowColor = "rgba(60,0,0,.35)"; g.shadowBlur = 8; g.shadowOffsetY = 3;
    g.drawImage(logo, (L - lw) / 2, 16, lw, lh); g.restore();
  }
  g.textAlign = "center"; g.fillStyle = "#fff"; g.font = "bold 34px " + fonte;
  g.save(); g.shadowColor = "rgba(0,0,0,.3)"; g.shadowBlur = 3; g.fillText("ESCALA DE TRABALHO", L / 2, ALT - 24); g.restore();
  // funcionário e mês
  g.fillStyle = "#222"; g.font = "bold 44px " + fonte; g.fillText(nome, L / 2, ALT + 64);
  g.fillStyle = "#AD1457"; g.font = "bold 34px " + fonte; g.fillText(nomeMesAno(mes).replace("/", " de "), L / 2, ALT + 114);
  // cabeçalho dos dias da semana
  let y = ALT + INFO;
  DIAS_CURTOS.forEach((d, i) => {
    g.fillStyle = i === 0 ? "#B71C1C" : "#555"; g.font = "bold 26px " + fonte;
    g.fillText(d, M + cw * i + cw / 2, y + 32);
  });
  y += CAB;
  const caixa = (x, yy, w, h, r) => { g.beginPath(); g.moveTo(x + r, yy); g.arcTo(x + w, yy, x + w, yy + h, r); g.arcTo(x + w, yy + h, x, yy + h, r); g.arcTo(x, yy + h, x, yy, r); g.arcTo(x, yy, x + w, yy, r); g.closePath(); };
  for (let i = 1; i <= n; i++) {
    const pos = primeiro + i - 1, col = pos % 7, lin = Math.floor(pos / 7);
    const x = M + col * cw + 4, yy = y + lin * CEL + 4, w = cw - 8, h = CEL - 8;
    const d = porDia[mes + "-" + dois(i)];
    caixa(x, yy, w, h, 14); g.fillStyle = d ? "#FCE4EC" : "#F3F4F3"; g.fill();
    g.lineWidth = 2; g.strokeStyle = d ? "#AD1457" : "#DADDDA"; g.stroke();
    g.textAlign = "left"; g.fillStyle = d ? "#880E4F" : "#888"; g.font = "bold 30px " + fonte; g.fillText(String(i), x + 12, yy + 36);
    g.textAlign = "center";
    if (d) {
      const lin2 = [d.e1 + "–" + d.s1]; if (d.e2) lin2.push(d.e2 + "–" + d.s2); if (Number(d.int)) lin2.push("☕ " + textoIntervalo(Number(d.int)));
      g.fillStyle = "#4A0A2A"; g.font = "bold 21px " + fonte;
      lin2.forEach((t, k) => { if (k === lin2.length - 1 && Number(d.int)) { g.font = "19px " + fonte; g.fillStyle = "#6D4C41"; } g.fillText(t, x + w / 2, yy + 72 + k * 26); });
    } else { g.fillStyle = "#999"; g.font = "italic 22px " + fonte; g.fillText("Folga", x + w / 2, yy + 84); }
  }
  // rodapé com totais
  y += linhas * CEL + 30;
  const totalMin = dias.reduce((t, d) => t + minutosPrevistos(d), 0);
  g.fillStyle = "#222"; g.font = "bold 30px " + fonte; g.textAlign = "center";
  g.fillText(dias.length + " dia(s) de trabalho  •  " + (n - dias.length) + " folga(s)  •  " + duracao(totalMin * 60000) + " previstas", L / 2, y + 30);
  g.fillStyle = "#777"; g.font = "22px " + fonte;
  g.fillText($("nomeEmpresa").textContent + "  •  emitida em " + fmtData(Date.now()) + " às " + fmtHoraCurta(Date.now()), L / 2, y + 80);
  return cv;
}
function nomeArquivoEscala(nome, mes, ext) {
  return ("Escala " + nome + " " + nomeMesAno(mes).replace("/", " ")).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 _-]/g, "").trim().replace(/\s+/g, "_") + "." + ext;
}
async function enviarEscala(nome, celular, mes, dias, comp) {
  if (!dias.length) { aviso("A escala deste mês está vazia"); return; }
  modal("Enviar escala", '<p>Como você quer enviar a escala de <strong>' + esc(nome) + "</strong> (" + nomeMesAno(mes) + ")?</p>" +
    '<p class="dica">Imagem e PDF abrem o compartilhamento do celular: escolha o WhatsApp e o contato.</p>', [
    { texto: "💬 Texto", acao: () => enviarWhatsApp(textoEscalaWhats(nome, mes, dias, comp), celular) },
    { texto: "🖼 Imagem (JPEG)", classe: "principal", acao: async () => {
        const cv = await imagemEscala(nome, mes, dias);
        await compartilharImagemComTexto(cv.toDataURL("image/jpeg", 0.92), nomeArquivoEscala(nome, mes, "jpg"), "📅 Escala de " + nome + " — " + nomeMesAno(mes));
    } },
    { texto: "📄 PDF", classe: "principal", acao: async () => {
        const cv = await imagemEscala(nome, mes, dias);
        const doc = await novoPdf();
        const w = 190, h = Math.min(277, w * cv.height / cv.width), wa = h * cv.width / cv.height;
        doc.addImage(cv.toDataURL("image/jpeg", 0.92), "JPEG", (210 - wa) / 2, 10, wa, h);
        await compartilharArquivo({ blob: doc.output("blob"), nome: nomeArquivoEscala(nome, mes, "pdf"), tipo: "application/pdf" });
    } },
  ]);
}

// ---------------------------------------------------------------- Escala de todos num único arquivo
function topoFachada(g, L, ALT, logo, textura, titulo, fonte) {
  const grad = g.createRadialGradient(L / 2, ALT / 2, 20, L / 2, ALT / 2, Math.max(L, 600) / 1.6);
  grad.addColorStop(0, "#D32F2F"); grad.addColorStop(0.6, "#B71C1C"); grad.addColorStop(1, "#9E1B22");
  g.fillStyle = grad; g.fillRect(0, 0, L, ALT);
  if (textura) { g.fillStyle = g.createPattern(textura, "repeat"); g.fillRect(0, 0, L, ALT); }
  if (logo) {
    const e = Math.min(380 / logo.width, 200 / logo.height), lw = logo.width * e, lh = logo.height * e;
    g.save(); g.shadowColor = "rgba(60,0,0,.35)"; g.shadowBlur = 8; g.shadowOffsetY = 3; g.drawImage(logo, (L - lw) / 2, 16, lw, lh); g.restore();
  }
  g.textAlign = "center"; g.fillStyle = "#fff"; g.font = "bold 34px " + fonte;
  g.save(); g.shadowColor = "rgba(0,0,0,.3)"; g.shadowBlur = 3; g.fillText(titulo, L / 2, ALT - 24); g.restore();
}
/** Tabela única: uma linha por funcionário, uma coluna por dia do mês. */
async function imagemEscalaTodos(mes, lista) {
  const fonte = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const n = diasDoMes(mes), M = 30, NOME = 270, COL = 116, TOT = 150, CABD = 70, LIN = 104, ALT = 290, INFO = 90, ESP = 40;
  const blocos = [[1, 16], [17, n]], larg = 16;
  const L = M * 2 + NOME + larg * COL + TOT, alturaBloco = CABD + lista.length * LIN;
  const H = ALT + INFO + blocos.length * alturaBloco + (blocos.length - 1) * ESP + 120;
  const cv = document.createElement("canvas"); cv.width = L; cv.height = H;
  const g = cv.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, L, H);
  topoFachada(g, L, ALT, await carregarImagem("logo_contorno.png"), await carregarImagem("textura_comprovante.png"), "ESCALA DE TRABALHO — TODOS OS FUNCIONÁRIOS", fonte);
  g.fillStyle = "#AD1457"; g.font = "bold 40px " + fonte; g.fillText(nomeMesAno(mes).replace("/", " de "), L / 2, ALT + 60);
  let y = ALT + INFO;
  blocos.forEach(([d1, d2], bi) => {
    const ultimo = bi === blocos.length - 1;
    g.fillStyle = "#333"; g.font = "bold 24px " + fonte; g.textAlign = "left"; g.fillText("Funcionário", M + 10, y + 44);
    for (let i = d1; i <= d2; i++) {
      const x = M + NOME + (i - d1) * COL, dow = inputParaData(mes + "-" + dois(i)).getDay();
      g.fillStyle = dow === 0 ? "#FDECEA" : "#F3F4F3"; g.fillRect(x, y, COL, CABD);
      g.textAlign = "center"; g.fillStyle = dow === 0 ? "#B71C1C" : "#333";
      g.font = "bold 28px " + fonte; g.fillText(String(i), x + COL / 2, y + 32);
      g.font = "18px " + fonte; g.fillText(DIAS_CURTOS[dow], x + COL / 2, y + 58);
    }
    if (ultimo) { g.fillStyle = "#333"; g.font = "bold 22px " + fonte; g.textAlign = "center"; g.fillText("Total do mês", L - M - TOT / 2, y + 44); }
    const yb = y + CABD;
    lista.forEach((f, idx) => {
      const yy = yb + idx * LIN, porDia = {}; f.dias.forEach(d => { porDia[d.dia] = d; });
      if (idx % 2) { g.fillStyle = "#FAFAFA"; g.fillRect(M, yy, L - 2 * M, LIN); }
      g.textAlign = "left"; g.fillStyle = "#222"; g.font = "bold 26px " + fonte;
      let nm = f.nome; while (g.measureText(nm + "…").width > NOME - 20 && nm.length > 3) nm = nm.slice(0, -1);
      g.fillText(nm === f.nome ? nm : nm.trim() + "…", M + 10, yy + LIN / 2 + 9);
      for (let i = d1; i <= d2; i++) {
        const x = M + NOME + (i - d1) * COL, d = porDia[mes + "-" + dois(i)];
        g.fillStyle = d ? "#FCE4EC" : "#fff"; g.fillRect(x + 3, yy + 4, COL - 6, LIN - 8);
        g.textAlign = "center";
        if (d) {
          const ls = [d.e1 + "–" + d.s1]; if (d.e2) ls.push(d.e2 + "–" + d.s2); if (Number(d.int)) ls.push("☕" + textoIntervalo(Number(d.int)));
          const y0 = yy + LIN / 2 - (ls.length - 1) * 12 + 6;
          ls.forEach((t, k) => { g.fillStyle = t[0] === "☕" ? "#6D4C41" : "#4A0A2A"; g.font = (t[0] === "☕" ? "" : "bold ") + "17px " + fonte; g.fillText(t, x + COL / 2, y0 + k * 24); });
        } else { g.fillStyle = "#AAA"; g.font = "italic 18px " + fonte; g.fillText("Folga", x + COL / 2, yy + LIN / 2 + 6); }
      }
      if (ultimo) {
        const tot = f.dias.reduce((t, d) => t + minutosPrevistos(d), 0);
        g.fillStyle = "#222"; g.font = "bold 24px " + fonte; g.fillText(duracao(tot * 60000), L - M - TOT / 2, yy + LIN / 2 - 2);
        g.fillStyle = "#777"; g.font = "18px " + fonte; g.fillText(f.dias.length + " dias", L - M - TOT / 2, yy + LIN / 2 + 24);
      }
      g.strokeStyle = "#E0E0E0"; g.lineWidth = 1; g.beginPath(); g.moveTo(M, yy + LIN); g.lineTo(L - M, yy + LIN); g.stroke();
    });
    y += alturaBloco + ESP;
  });
  g.fillStyle = "#777"; g.font = "22px " + fonte; g.textAlign = "center";
  g.fillText($("nomeEmpresa").textContent + "  •  " + lista.length + " funcionário(s)  •  emitida em " + fmtData(Date.now()) + " às " + fmtHoraCurta(Date.now()), L / 2, H - 45);
  return cv;
}
async function enviarEscalaTodos() {
  const mes = $("escMes").value;
  if (!mes) return;
  const b = $("escTodos"); b.disabled = true; aviso("Montando a escala de todos…");
  let lista = [];
  try {
    if (!escFuncs.length) escFuncs = (await api("funcionarios")).funcionarios.filter(f => f.ativo);
    for (const f of escFuncs) lista.push({ nome: f.nome, dias: (await api("escalaMes", { funcionarioId: f.id, mes: mes })).dias });
  } catch (e) { aviso(e.message); b.disabled = false; return; }
  b.disabled = false;
  lista = lista.filter(f => f.dias.length).sort((a, c) => a.nome.localeCompare(c.nome));
  if (!lista.length) { aviso("Nenhum funcionário tem escala lançada em " + nomeMesAno(mes)); return; }
  const nomeArq = ext => ("Escala_todos_" + nomeMesAno(mes).replace("/", "_")).normalize("NFD").replace(/[\u0300-\u036f]/g, "") + "." + ext;
  modal("Escala de todos — " + nomeMesAno(mes), "<p>" + lista.length + " funcionário(s) com escala: " + esc(lista.map(f => f.nome).join(", ")) + ".</p>" +
    '<p class="dica">A imagem traz uma tabela com todos. O PDF traz a mesma tabela na 1ª página e o calendário de cada funcionário nas páginas seguintes.</p>', [
    { texto: "Cancelar" },
    { texto: "🖼 Imagem (JPEG)", classe: "principal", acao: async () => {
        const cv = await imagemEscalaTodos(mes, lista);
        await compartilharImagemComTexto(cv.toDataURL("image/jpeg", 0.9), nomeArq("jpg"), "📅 Escala de todos — " + nomeMesAno(mes));
    } },
    { texto: "📄 PDF", classe: "principal", acao: async () => {
        const doc = await novoPdf();
        const cv = await imagemEscalaTodos(mes, lista);
        doc.deletePage(1); doc.addPage("a4", "landscape");
        let w = 277, h = w * cv.height / cv.width; if (h > 190) { h = 190; w = h * cv.width / cv.height; }
        doc.addImage(cv.toDataURL("image/jpeg", 0.9), "JPEG", (297 - w) / 2, 10, w, h);
        for (const f of lista) {
          const c2 = await imagemEscala(f.nome, mes, f.dias);
          doc.addPage("a4", "portrait");
          const h2 = Math.min(277, 190 * c2.height / c2.width), w2 = h2 * c2.width / c2.height;
          doc.addImage(c2.toDataURL("image/jpeg", 0.9), "JPEG", (210 - w2) / 2, 10, w2, h2);
        }
        await compartilharArquivo({ blob: doc.output("blob"), nome: nomeArq("pdf"), tipo: "application/pdf" });
    } },
  ]);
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
  enviarEscala(f ? f.nome : "", f && f.celular, mes, dias, escComp);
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
      '<button class="btn whats largo" id="mpEscWhats" style="margin-top:6px">📲 Enviar minha escala (texto, imagem ou PDF)</button>'
      : '<p class="vazio">A escala de ' + nomeMesAno(mpEscMes) + " ainda não foi lançada.</p>");
  div.querySelectorAll("[data-mp-mes]").forEach(b => b.onclick = () => { mpEscMes = b.dataset.mpMes; escalaNoMeuPonto(r); });
  const bw = $("mpEscWhats"); if (bw) bw.onclick = () => enviarEscala(r.nome, r.celular, mpEscMes, dias, comp);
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
    </div>
    <button class="btn whats largo" id="escTodos" style="margin-top:10px">📤 Enviar escala de TODOS (JPEG ou PDF)</button></div>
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
        <button class="btn whats" id="escWhats">📲 Enviar escala (texto, imagem ou PDF)</button>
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
  if (id === "escTodos") enviarEscalaTodos();
  const m = e.target && e.target.closest ? e.target.closest("[data-esc-marcar]") : null;
  if (m) {
    const tipo = m.dataset.escMarcar;
    if (tipo === "nenhum") { escDias = {}; desenharCalendario(); }
    else marcarDias(tipo === "semana" ? (dow => dow >= 1 && dow <= 6) : (() => true));
  }
});
