/**
 * PONTO FRANGOLOVE — banco de dados no Google Planilhas
 *
 * Como instalar / atualizar:
 *  1. Na planilha: Extensões > Apps Script. Apague tudo e cole este arquivo inteiro. Salve.
 *  2. Implantar > Gerenciar implantações > lápis > Versão: "Nova versão" > Implantar.
 *     (Na primeira vez: Implantar > Nova implantação > App da Web, Executar como: Eu,
 *      Quem pode acessar: Qualquer pessoa.)
 *  3. Se o Google pedir autorização de novo (para salvar as fotos no Drive), autorize.
 *
 * Abas criadas automaticamente:
 *  - Funcionarios: ID, Nome, Matrícula, Cargo, PIN, Ativo, Criado em, Celular
 *  - Registros:    ID, Funcionário ID, Funcionário, Tipo, Data, Hora, Ajustado, Momento (ms),
 *                  Latitude, Longitude, Precisão (m), Foto, Observação
 *  - Historico:    toda inclusão, correção e exclusão feita pelo administrador, com o motivo
 *  - Fotos:        miniatura de cada foto (usada no site e nos PDFs) — não edite
 *  - Config:       PIN do administrador, nome da empresa e opções
 *
 * As fotos em tamanho normal ficam na pasta "Ponto FRANGOLOVE - Fotos" do seu Google Drive.
 * Não mude a ordem das colunas nem o nome das abas.
 */

// Aumente este número a cada atualização: abrindo o link /exec dá para conferir qual versão está publicada.
const VERSAO_CODIGO = 6; // 6 = comprovante de ponto (código de autenticação) + celular do funcionário

const ABA_FUNC = 'Funcionarios';
const ABA_REG = 'Registros';
const ABA_FOTOS = 'Fotos';
const ABA_HIST = 'Historico';
const ABA_CFG = 'Config';

const CABECALHOS = {
  Funcionarios: ['ID', 'Nome', 'Matrícula', 'Cargo', 'PIN', 'Ativo', 'Criado em', 'Celular'],
  Registros: ['ID', 'Funcionário ID', 'Funcionário', 'Tipo', 'Data', 'Hora', 'Ajustado', 'Momento (ms)',
    'Latitude', 'Longitude', 'Precisão (m)', 'Foto', 'Observação'],
  Historico: ['Quando', 'Ação', 'Registro ID', 'Funcionário', 'Batida (data e hora)', 'Tipo', 'Motivo', 'Antes da alteração'],
  Fotos: ['Registro ID', 'Miniatura'],
  Config: ['Chave', 'Valor'],
};

const ADMIN_PIN_PADRAO = '1234';
const NOME_PADRAO = 'Frango Love';
const NOME_PASTA_FOTOS = 'Ponto FRANGOLOVE - Fotos';
const JANELA_SAIDA_MS = 16 * 60 * 60 * 1000; // até 16 h depois da entrada, a batida é SAÍDA
const INTERVALO_MINIMO_MS = 60 * 1000;      // evita batida duplicada
const MAX_FALHAS_ADMIN = 10;                 // em 10 minutos
const MAX_FALHAS_PONTO = 30;                 // em 10 minutos
const MAX_MINIATURA = 45000;                 // caracteres (limite de célula: 50.000)

// ------------------------------------------------------------------ Entrada do App da Web

function doGet() {
  return responder({ ok: true, app: 'Ponto FRANGOLOVE', versao: VERSAO_CODIGO, mensagem: 'Backend funcionando' });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return responder({ ok: false, erro: 'Requisição inválida' });
  }
  try {
    const acao = ACOES[req.acao];
    if (!acao) throw new Error('Ação desconhecida: ' + req.acao);
    if (acao.admin) verificarAdmin(req.admin);
    return responder(Object.assign({ ok: true }, acao.fn(req)));
  } catch (err) {
    return responder({ ok: false, erro: err.message });
  }
}

const ACOES = {
  info: { fn: info },
  baterPonto: { fn: baterPonto },
  meuPonto: { fn: meuPonto },
  login: { admin: true, fn: () => ({ adminPadrao: lerConfig('admin_pin', ADMIN_PIN_PADRAO) === ADMIN_PIN_PADRAO }) },
  funcionarios: { admin: true, fn: () => ({ funcionarios: listarFuncionarios() }) },
  salvarFuncionario: { admin: true, fn: salvarFuncionario },
  registros: { admin: true, fn: listarRegistros },
  miniaturas: { admin: true, fn: miniaturas },
  salvarRegistro: { admin: true, fn: salvarRegistro },
  excluirRegistro: { admin: true, fn: excluirRegistro },
  alterarAdmin: { admin: true, fn: alterarAdmin },
  salvarNomeEmpresa: { admin: true, fn: salvarNomeEmpresa },
  salvarOpcoes: { admin: true, fn: salvarOpcoes },
};

function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Opcional: rode pelo editor para criar as abas, a pasta de fotos e autorizar o script. */
function configurar() {
  [ABA_FUNC, ABA_REG, ABA_HIST, ABA_FOTOS, ABA_CFG].forEach(aba);
  lerConfig('admin_pin', ADMIN_PIN_PADRAO);
  pastaFotos();
}

function info() {
  return {
    nomeEmpresa: lerConfig('nome_empresa', NOME_PADRAO),
    exigirFoto: lerConfig('exigir_foto', 'Sim') === 'Sim',
    exigirGps: lerConfig('exigir_gps', 'Sim') === 'Sim',
  };
}

// ------------------------------------------------------------------ Planilha

const abasConferidas = {};

function aba(nome) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cab = CABECALHOS[nome];
  let sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
    sh.setFrozenRows(1);
    // Colunas de texto (PIN com zero à esquerda, data e hora legíveis)
    if (nome === ABA_FUNC) sh.getRange('E:E').setNumberFormat('@');
    if (nome === ABA_REG) sh.getRange('E:F').setNumberFormat('@');
    if (nome === ABA_HIST) sh.getRange('A:H').setNumberFormat('@');
    if (nome === ABA_CFG) {
      sh.getRange('B:B').setNumberFormat('@');
      sh.appendRow(['admin_pin', ADMIN_PIN_PADRAO]);
    }
  } else if (!abasConferidas[nome]) {
    // Atualiza o cabeçalho de planilhas criadas por versões anteriores (ex.: novas colunas de GPS)
    const atual = sh.getRange(1, 1, 1, cab.length).getValues()[0];
    if (atual.some((v, i) => String(v) !== cab[i])) {
      sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
    }
  }
  abasConferidas[nome] = true;
  return sh;
}

function linhas(nome) {
  const sh = aba(nome);
  const n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, CABECALHOS[nome].length).getValues();
}

function proximoId(nome) {
  let max = 0;
  linhas(nome).forEach(l => { max = Math.max(max, Number(l[0]) || 0); });
  return max + 1;
}

/** Número da linha (na planilha) com esse ID na 1ª coluna, ou -1. */
function linhaDoId(nome, id) {
  const dados = linhas(nome);
  for (let i = 0; i < dados.length; i++) {
    if (Number(dados[i][0]) === Number(id)) return i + 2;
  }
  return -1;
}

function formatar(ms, padrao) {
  return Utilities.formatDate(new Date(ms), Session.getScriptTimeZone(), padrao);
}

function comTrava(fn) {
  const trava = LockService.getScriptLock();
  trava.waitLock(20000);
  try {
    return fn();
  } finally {
    trava.releaseLock();
  }
}

// ------------------------------------------------------------------ Configurações e segurança

function lerConfig(chave, padrao) {
  const dados = linhas(ABA_CFG);
  for (let i = 0; i < dados.length; i++) {
    if (String(dados[i][0]) === chave) return String(dados[i][1]);
  }
  return padrao;
}

function gravarConfig(chave, valor) {
  const sh = aba(ABA_CFG);
  const dados = linhas(ABA_CFG);
  for (let i = 0; i < dados.length; i++) {
    if (String(dados[i][0]) === chave) {
      sh.getRange(i + 2, 2).setValue(String(valor));
      return;
    }
  }
  sh.appendRow([chave, String(valor)]);
}

function contarFalha(chave, limite) {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get(chave) || 0) + 1;
  cache.put(chave, String(n), 600);
  return n >= limite;
}

function bloqueado(chave, limite) {
  return Number(CacheService.getScriptCache().get(chave) || 0) >= limite;
}

function verificarAdmin(pin) {
  if (bloqueado('falhas_admin', MAX_FALHAS_ADMIN)) {
    throw new Error('Muitas tentativas erradas. Aguarde 10 minutos.');
  }
  if (String(pin || '') !== lerConfig('admin_pin', ADMIN_PIN_PADRAO)) {
    contarFalha('falhas_admin', MAX_FALHAS_ADMIN);
    throw new Error('PIN do administrador incorreto');
  }
}

function alterarAdmin(req) {
  const novo = String(req.novo || '');
  if (!/^\d{4,11}$/.test(novo)) throw new Error('O PIN deve ter de 4 a 11 números');
  gravarConfig('admin_pin', novo);
  return {};
}

function salvarNomeEmpresa(req) {
  const nome = String(req.nome || '').trim();
  if (!nome) throw new Error('Informe o nome');
  gravarConfig('nome_empresa', nome);
  return {};
}

function salvarOpcoes(req) {
  gravarConfig('exigir_foto', req.exigirFoto ? 'Sim' : 'Não');
  gravarConfig('exigir_gps', req.exigirGps ? 'Sim' : 'Não');
  return info();
}

// ------------------------------------------------------------------ Funcionários

function lerFuncionario(l) {
  return {
    id: Number(l[0]),
    nome: String(l[1]),
    matricula: String(l[2]),
    cargo: String(l[3]),
    pin: String(l[4]),
    ativo: l[5] === true || String(l[5]).toLowerCase() === 'sim' || String(l[5]).toUpperCase() === 'TRUE',
    celular: String(l[7] || '').replace(/\D/g, ''),
  };
}

function listarFuncionarios() {
  return linhas(ABA_FUNC)
    .filter(l => l[0] !== '' && l[1] !== '')
    .map(lerFuncionario)
    .sort((a, b) => (b.ativo - a.ativo) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

function salvarFuncionario(req) {
  const f = req.funcionario || {};
  const nome = String(f.nome || '').trim();
  const pin = String(f.pin || '').trim();
  if (!nome) throw new Error('Informe o nome');
  if (!/^\d{4,11}$/.test(pin)) throw new Error('O PIN deve ter de 4 a 11 números');

  return comTrava(() => {
    const todos = listarFuncionarios();
    const id = Number(f.id) || 0;
    if (todos.some(x => x.pin === pin && x.id !== id)) {
      throw new Error('Este PIN já pertence a outro funcionário');
    }
    const sh = aba(ABA_FUNC);
    const ativo = f.ativo === false ? 'Não' : 'Sim';
    const matricula = String(f.matricula || '').trim();
    const cargo = String(f.cargo || '').trim();
    const celular = String(f.celular || '').replace(/\D/g, '');
    if (celular && (celular.length < 10 || celular.length > 13)) {
      throw new Error('Celular inválido. Use DDD + número, ex.: 92991234567');
    }
    if (id) {
      const linha = linhaDoId(ABA_FUNC, id);
      if (linha < 0) throw new Error('Funcionário não encontrado');
      sh.getRange(linha, 2, 1, 5).setValues([[nome, matricula, cargo, pin, ativo]]);
      sh.getRange(linha, 8).setValue(celular);
      return { id: id };
    }
    const novoId = proximoId(ABA_FUNC);
    sh.appendRow([novoId, nome, matricula, cargo, pin, ativo, formatar(Date.now(), 'dd/MM/yyyy HH:mm'), celular]);
    return { id: novoId };
  });
}

// ------------------------------------------------------------------ Fotos (Google Drive)

function pastaFotos() {
  const id = lerConfig('pasta_fotos', '');
  if (id) {
    try {
      return DriveApp.getFolderById(id);
    } catch (e) {
      // pasta apagada: cria outra
    }
  }
  const pasta = DriveApp.createFolder(NOME_PASTA_FOTOS);
  gravarConfig('pasta_fotos', pasta.getId());
  return pasta;
}

function base64DeDataUrl(dataUrl) {
  const s = String(dataUrl || '');
  const i = s.indexOf(',');
  return i >= 0 ? s.slice(i + 1) : s;
}

function salvarFotoNoDrive(dataUrl, nomeArquivo) {
  const bytes = Utilities.base64Decode(base64DeDataUrl(dataUrl));
  const blob = Utilities.newBlob(bytes, 'image/jpeg', nomeArquivo);
  return pastaFotos().createFile(blob).getUrl();
}

function idDoArquivo(url) {
  const m = String(url || '').match(/\/d\/([\w-]+)/) || String(url || '').match(/[?&]id=([\w-]+)/);
  return m ? m[1] : '';
}

function miniaturas(req) {
  const ids = {};
  (req.ids || []).forEach(id => { ids[Number(id)] = true; });
  const resultado = {};
  linhas(ABA_FOTOS).forEach(l => {
    if (ids[Number(l[0])] && l[1]) resultado[Number(l[0])] = String(l[1]);
  });
  return { miniaturas: resultado };
}

// ------------------------------------------------------------------ Registros de ponto

function numeroOuVazio(v) {
  return v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v);
}

function lerRegistro(l) {
  return {
    id: Number(l[0]),
    funcionarioId: Number(l[1]),
    nome: String(l[2]),
    tipo: String(l[3]),
    editado: String(l[6]).toLowerCase() === 'sim',
    momento: Number(l[7]),
    lat: numeroOuVazio(l[8]),
    lng: numeroOuVazio(l[9]),
    precisao: numeroOuVazio(l[10]),
    foto: String(l[11] || ''),
    obs: String(l[12] || ''),
  };
}

function todosRegistros() {
  return linhas(ABA_REG).filter(l => l[0] !== '' && l[7] !== '').map(lerRegistro);
}

function inserirRegistro(f, tipo, momento, editado, extra) {
  const x = extra || {};
  const id = proximoId(ABA_REG);
  aba(ABA_REG).appendRow([
    id, f.id, f.nome, tipo,
    formatar(momento, 'dd/MM/yyyy'), formatar(momento, 'HH:mm:ss'),
    editado ? 'Sim' : 'Não', momento,
    x.lat == null ? '' : x.lat,
    x.lng == null ? '' : x.lng,
    x.precisao == null ? '' : Math.round(x.precisao),
    x.foto || '',
    x.obs || '',
  ]);
  return id;
}

function baterPonto(req) {
  const pin = String(req.pin || '');
  if (bloqueado('falhas_ponto', MAX_FALHAS_PONTO)) {
    throw new Error('Muitas tentativas erradas. Aguarde alguns minutos.');
  }
  const f = listarFuncionarios().find(x => x.ativo && x.pin === pin);
  if (!f) {
    contarFalha('falhas_ponto', MAX_FALHAS_PONTO);
    throw new Error('PIN não encontrado');
  }

  const opcoes = info();
  const lat = numeroOuVazio(req.lat);
  const lng = numeroOuVazio(req.lng);
  const temGps = lat !== null && lng !== null;
  if (opcoes.exigirGps && !temGps) {
    throw new Error('Localização (GPS) não disponível. Ative a localização do aparelho e tente de novo.');
  }
  if (opcoes.exigirFoto && !req.foto) {
    throw new Error('Foto não capturada. Libere a câmera e tente de novo.');
  }

  return comTrava(() => {
    const agora = Date.now(); // hora do servidor do Google (não depende do relógio do aparelho)
    let ultimo = null;
    todosRegistros().forEach(r => {
      if (r.funcionarioId === f.id && (!ultimo || r.momento > ultimo.momento)) ultimo = r;
    });
    if (ultimo && agora - ultimo.momento < INTERVALO_MINIMO_MS) {
      return Object.assign({ duplicado: true }, dadosComprovante(ultimo, f, opcoes));
    }
    const saida = ultimo && ultimo.tipo === 'ENTRADA' && agora - ultimo.momento < JANELA_SAIDA_MS;
    const tipo = saida ? 'SAIDA' : 'ENTRADA';

    let urlFoto = '';
    if (req.foto) {
      try {
        urlFoto = salvarFotoNoDrive(req.foto,
          formatar(agora, 'yyyy-MM-dd_HH-mm-ss') + '_' + f.nome + '_' + tipo + '.jpg');
      } catch (e) {
        if (opcoes.exigirFoto) throw new Error('Não foi possível salvar a foto: ' + e.message);
      }
    }

    const id = inserirRegistro(f, tipo, agora, false, {
      lat: lat, lng: lng, precisao: numeroOuVazio(req.precisao), foto: urlFoto,
    });
    const mini = String(req.miniatura || '');
    if (mini && mini.length <= MAX_MINIATURA) {
      aba(ABA_FOTOS).appendRow([id, mini]);
    }
    const reg = { id: id, funcionarioId: f.id, tipo: tipo, momento: agora, lat: lat, lng: lng,
      precisao: numeroOuVazio(req.precisao), foto: urlFoto };
    return Object.assign({ gps: temGps }, dadosComprovante(reg, f, opcoes));
  });
}

/**
 * Consulta do próprio funcionário (somente leitura): entra com o código de entrada (PIN)
 * e recebe apenas as próprias batidas. Não permite alterar nada.
 */
function meuPonto(req) {
  const pin = String(req.pin || '');
  if (bloqueado('falhas_ponto', MAX_FALHAS_PONTO)) {
    throw new Error('Muitas tentativas erradas. Aguarde alguns minutos.');
  }
  const f = listarFuncionarios().find(x => x.ativo && x.pin === pin);
  if (!f) {
    contarFalha('falhas_ponto', MAX_FALHAS_PONTO);
    throw new Error('Código de entrada não encontrado');
  }
  const segredo = segredoComprovante();
  const registros = todosRegistros()
    .filter(r => r.funcionarioId === f.id)
    .map(r => ({ id: r.id, tipo: r.tipo, momento: r.momento, editado: r.editado, obs: r.obs,
      lat: r.lat, lng: r.lng, precisao: r.precisao, temFoto: !!r.foto, autenticacao: codigoAutenticacao(r, segredo) }))
    .sort((a, b) => a.momento - b.momento);
  return { nome: f.nome, matricula: f.matricula, cargo: f.cargo, celular: f.celular,
    empresa: lerConfig('nome_empresa', NOME_PADRAO), registros: registros };
}

// ------------------------------------------------------------------ Comprovante de ponto

/** Chave secreta (gerada uma vez e guardada na aba Config) usada no código de autenticação. */
function segredoComprovante() {
  let segredo = lerConfig('segredo_comprovante', '');
  if (!segredo) {
    segredo = Utilities.getUuid();
    gravarConfig('segredo_comprovante', segredo);
  }
  return segredo;
}

/** Código que comprova que o registro saiu desta planilha (ex.: 3F9A-C21B-77D0). */
function codigoAutenticacao(r, segredo) {
  const bytes = Utilities.computeHmacSha256Signature([r.id, r.funcionarioId, r.momento, r.tipo].join('|'), segredo);
  const hex = bytes.map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('').toUpperCase();
  return hex.slice(0, 4) + '-' + hex.slice(4, 8) + '-' + hex.slice(8, 12);
}

function dadosComprovante(r, f, opcoes) {
  return {
    id: r.id, nome: f.nome, matricula: f.matricula, celular: f.celular,
    empresa: (opcoes && opcoes.nomeEmpresa) || lerConfig('nome_empresa', NOME_PADRAO),
    tipo: r.tipo, momento: r.momento, lat: r.lat, lng: r.lng, precisao: r.precisao,
    foto: !!r.foto, autenticacao: codigoAutenticacao(r, segredoComprovante()),
  };
}

// ------------------------------------------------------------------ Histórico de alterações

function validarMotivo(motivo) {
  const m = String(motivo || '').trim();
  if (m.length < 5) throw new Error('Informe o motivo (observação) da alteração');
  return m.slice(0, 500);
}

function descreverBatida(r) {
  if (!r) return '';
  return (r.tipo === 'SAIDA' ? 'Saída' : 'Entrada') + ' em ' + formatar(r.momento, 'dd/MM/yyyy HH:mm:ss') +
    (r.obs ? ' (obs.: ' + r.obs + ')' : '') +
    (r.lat !== null && r.lng !== null ? ' GPS ' + r.lat + ',' + r.lng : '') +
    (r.foto ? ' Foto: ' + r.foto : '');
}

function registrarHistorico(acao, id, nome, momento, tipo, motivo, antes) {
  aba(ABA_HIST).appendRow([
    formatar(Date.now(), 'dd/MM/yyyy HH:mm:ss'), acao, String(id), nome,
    formatar(momento, 'dd/MM/yyyy HH:mm:ss'), tipo === 'SAIDA' ? 'Saída' : 'Entrada', motivo, antes || '',
  ]);
}

function listarRegistros(req) {
  const inicio = Number(req.inicio) || 0;
  const fim = Number(req.fim) || Date.now();
  const fid = Number(req.funcionarioId) || 0;
  const nomes = {};
  listarFuncionarios().forEach(f => { nomes[f.id] = f.nome; });
  const lista = todosRegistros()
    .filter(r => r.momento >= inicio && r.momento <= fim && (!fid || r.funcionarioId === fid))
    .map(r => { r.nome = nomes[r.funcionarioId] || r.nome; return r; })
    .sort((a, b) => a.momento - b.momento);
  return { registros: lista };
}

function salvarRegistro(req) {
  const r = req.registro || {};
  const tipo = r.tipo === 'SAIDA' ? 'SAIDA' : 'ENTRADA';
  const momento = Number(r.momento);
  if (!momento) throw new Error('Data/hora inválida');
  const f = listarFuncionarios().find(x => x.id === Number(r.funcionarioId));
  if (!f) throw new Error('Funcionário não encontrado');
  const motivo = validarMotivo(r.motivo);

  return comTrava(() => {
    if (r.id) {
      const linha = linhaDoId(ABA_REG, r.id);
      if (linha < 0) throw new Error('Registro não encontrado');
      const antes = lerRegistro(aba(ABA_REG).getRange(linha, 1, 1, CABECALHOS[ABA_REG].length).getValues()[0]);
      // Mantém localização e foto originais
      aba(ABA_REG).getRange(linha, 2, 1, 7).setValues([[
        f.id, f.nome, tipo, formatar(momento, 'dd/MM/yyyy'), formatar(momento, 'HH:mm:ss'), 'Sim', momento,
      ]]);
      aba(ABA_REG).getRange(linha, 13).setValue(motivo);
      registrarHistorico('Correção', Number(r.id), f.nome, momento, tipo, motivo, descreverBatida(antes));
      return { id: Number(r.id) };
    }
    const id = inserirRegistro(f, tipo, momento, true, { obs: motivo });
    registrarHistorico('Inclusão manual', id, f.nome, momento, tipo, motivo, '');
    return { id: id };
  });
}

function excluirRegistro(req) {
  const motivo = validarMotivo(req.motivo);
  return comTrava(() => {
    const linha = linhaDoId(ABA_REG, req.id);
    if (linha < 0) throw new Error('Registro não encontrado');
    const reg = lerRegistro(aba(ABA_REG).getRange(linha, 1, 1, CABECALHOS[ABA_REG].length).getValues()[0]);
    registrarHistorico('Exclusão', reg.id, reg.nome, reg.momento, reg.tipo, motivo, descreverBatida(reg));
    aba(ABA_REG).deleteRow(linha);
    const linhaFoto = linhaDoId(ABA_FOTOS, req.id);
    if (linhaFoto > 0) aba(ABA_FOTOS).deleteRow(linhaFoto);
    const idArquivo = idDoArquivo(reg.foto);
    if (idArquivo) {
      try { DriveApp.getFileById(idArquivo).setTrashed(true); } catch (e) { /* já removida */ }
    }
    return {};
  });
}
