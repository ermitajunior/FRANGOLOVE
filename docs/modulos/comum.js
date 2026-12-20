"use strict";
// Funções compartilhadas pelos módulos (usam as funções do index.html: api, modal, aviso, esc, $...)

// ---------------------------------------------------------------- Funcionários (vínculo com o Ponto)
let funcionariosPublicoCache = null;
async function listaFuncionariosPublico(forcar) {
  if (!funcionariosPublicoCache || forcar) funcionariosPublicoCache = (await api("funcionariosPublico")).funcionarios;
  return funcionariosPublicoCache;
}
async function preencherSelectFuncionarios(idSelect, textoVazio) {
  const sel = $(idSelect);
  const lista = await listaFuncionariosPublico(true);
  sel.innerHTML = '<option value="">' + esc(textoVazio || "Escolha o funcionário") + "</option>" +
    lista.map(f => '<option value="' + f.id + '">' + esc(f.nome) + "</option>").join("");
  return lista;
}

/** Pede o código de entrada (PIN do Ponto) e devolve { id, nome, pin } ou null se cancelar. */
function identificarPorPin(titulo, explicacao) {
  return new Promise(resolve => {
    // A resposta só é entregue depois que a janela fecha (assim a próxima janela pode abrir sem conflito)
    let valor = null;
    aoFecharModal = () => setTimeout(() => resolve(valor), 0);
    modal(titulo || "Identifique-se",
      '<p class="dica">' + esc(explicacao || "Digite o seu código de entrada (o mesmo do Ponto).") + "</p>" +
      '<div class="campo"><input id="mPinId" type="password" inputmode="numeric" maxlength="11" autocomplete="off" placeholder="Código de entrada"></div>',
      [{ texto: "Cancelar" },
       { texto: "Confirmar", classe: "principal", acao: async () => {
          const pin = $("mPinId").value.trim();
          if (!/^\d{4,11}$/.test(pin)) throw new Error("Digite o código de entrada (4 a 11 números)");
          const r = await api("identificar", { pin: pin });
          valor = { id: r.id, nome: r.nome, pin: pin };
       } }]);
  });
}

/** Confirmação dentro do sistema (funciona também no app Android). Devolve true/false. */
function confirmar(titulo, texto, textoOk, perigo) {
  return new Promise(resolve => {
    let valor = false;
    modal(titulo, "<p>" + esc(texto) + "</p>", [
      { texto: "Cancelar" },
      { texto: textoOk || "Confirmar", classe: perigo ? "perigo" : "principal", acao: () => { valor = true; } },
    ]);
    aoFecharModal = () => setTimeout(() => resolve(valor), 0);
  });
}

// ---------------------------------------------------------------- Valores
const moeda = v => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** Aceita "1.234,56", "1234,56" ou "1234.56". Vazio = NaN. */
function lerMoeda(txt) {
  let s = String(txt || "").trim().replace(/[R$\s]/g, "");
  if (!s) return NaN;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  return Number(s);
}
/** Número digitado (aceita vírgula). Vazio = null. */
function lerNumero(txt) {
  const s = String(txt == null ? "" : txt).trim();
  if (!s) return null;
  const n = Number(s.replace(",", "."));
  return isNaN(n) ? NaN : n;
}
const numBR = n => (n === null || n === undefined || n === "") ? "" : String(n).replace(".", ",");
const hojeChave = () => diaChave(Date.now());

// ---------------------------------------------------------------- WhatsApp
/** Abre o WhatsApp com o texto. Sem número: o próprio WhatsApp pede para escolher o contato. */
function enviarWhatsApp(texto, numero) {
  const n = soDigitos(numero || "");
  abrirLinkExterno(n ? linkWhatsApp(n, texto) : "https://wa.me/?text=" + encodeURIComponent(texto));
}
/** Compartilha uma imagem junto com o texto (no app Android, compartilha a imagem; o texto vai pelo botão de WhatsApp). */
async function compartilharImagemComTexto(dataUrl, nome, texto) {
  const blob = await (await fetch(dataUrl)).blob();
  const arquivo = new File([blob], nome, { type: "image/jpeg" });
  if (!window.AndroidPonto && navigator.canShare && navigator.canShare({ files: [arquivo], text: texto })) {
    try { await navigator.share({ files: [arquivo], text: texto }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  await compartilharArquivo({ blob: blob, nome: nome, tipo: "image/jpeg" });
}

// ---------------------------------------------------------------- Câmera traseira (fotos de equipamentos)
/** Abre a câmera traseira e devolve a foto (dataURL JPEG) ou null se cancelar. */
function tirarFotoTraseira() {
  return new Promise(async resolve => {
    let fluxo = null, resolvido = false, foto = null;
    const desligar = () => { if (fluxo) { fluxo.getTracks().forEach(t => t.stop()); fluxo = null; } };
    const fim = v => { desligar(); if (!resolvido) { resolvido = true; setTimeout(() => resolve(v), 0); } };
    modal("Tirar foto", '<video id="camTraseira" class="camera-traseira" autoplay playsinline muted></video><p class="dica" id="camAviso">Abrindo a câmera…</p>',
      [{ texto: "Cancelar" },
       { texto: "📷 Tirar foto", classe: "principal", acao: () => {
          const v = $("camTraseira");
          if (!v || !v.videoWidth) throw new Error("A câmera ainda não está pronta");
          const larg = Math.min(1024, v.videoWidth), c = document.createElement("canvas");
          c.width = larg; c.height = Math.round(larg * v.videoHeight / v.videoWidth);
          c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
          foto = c.toDataURL("image/jpeg", 0.75);
       } }]);
    aoFecharModal = () => fim(foto);
    try {
      fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
      if (resolvido) { desligar(); return; }
      $("camTraseira").srcObject = fluxo;
      $("camAviso").textContent = "Enquadre o equipamento e toque em Tirar foto.";
    } catch (e) {
      const aviso = $("camAviso");
      if (aviso) aviso.textContent = "Não foi possível abrir a câmera. Permita o acesso à câmera nas configurações.";
    }
  });
}

// ---------------------------------------------------------------- Período (dois campos de data)
function iniciarPeriodoModulo(idDe, idAte, diasAtras) {
  if ($(idDe).value) return;
  const hoje = new Date();
  $(idAte).value = valorInput(hoje);
  $(idDe).value = valorInput(diasAtras === "mes" ? new Date(hoje.getFullYear(), hoje.getMonth(), 1) : new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - (diasAtras || 0)));
}
