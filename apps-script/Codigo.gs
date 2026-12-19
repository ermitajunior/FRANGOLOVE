/**
 * PONTO EMPRESA — banco de dados no Google Planilhas
 *
 * Como instalar (detalhes no README):
 *  1. Crie uma planilha nova no Google Planilhas.
 *  2. Menu Extensões > Apps Script. Apague o conteúdo e cole este arquivo inteiro.
 *  3. Em "Configurações do projeto" (engrenagem), ajuste o fuso horário (ex.: America/Manaus).
 *  4. Selecione a função "configurar" e clique em Executar (autorize o acesso).
 *  5. Implantar > Nova implantação > Tipo: App da Web
 *       Executar como: Eu  |  Quem pode acessar: Qualquer pessoa
 *  6. Copie o endereço que termina em /exec e cole no arquivo docs/config.js do site.
 *
 * Abas criadas automaticamente:
 *  - Funcionarios: ID, Nome, Matrícula, Cargo, PIN, Ativo, Criado em
 *  - Registros:    ID, Funcionário ID, Funcionário, Tipo, Data, Hora, Ajustado, Momento (ms)
 *  - Config:       PIN do administrador e nome da empresa
 *
 * Importante: não mude a ordem das colunas. Pode ordenar, filtrar e copiar os dados à vontade
 * em OUTRAS abas (ex.: crie uma aba "Relatório" com fórmulas que leem a aba Registros).
 */

const ABA_FUNC = 'Funcionarios';
const ABA_REG = 'Registros';
const ABA_CFG = 'Config';

const CABECALHOS = {
  Funcionarios: ['ID', 'Nome', 'Matrícula', 'Cargo', 'PIN', 'Ativo', 'Criado em'],
  Registros: ['ID', 'Funcionário ID', 'Funcionário', 'Tipo', 'Data', 'Hora', 'Ajustado', 'Momento (ms)'],
  Config: ['Chave', 'Valor'],
};

const ADMIN_PIN_PADRAO = '1234';
const JANELA_SAIDA_MS = 16 * 60 * 60 * 1000; // até 16 h depois da entrada, a batida é SAÍDA
const INTERVALO_MINIMO_MS = 60 * 1000;      // evita batida duplicada
const MAX_FALHAS_ADMIN = 10;                 // em 10 minutos
const MAX_FALHAS_PONTO = 30;                 // em 10 minutos

// ------------------------------------------------------------------ Entrada do App da Web

function doGet() {
  return responder({ ok: true, app: 'Ponto Empresa', mensagem: 'Backend funcionando. Use este endereço no config.js do site.' });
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
  info: { fn: () => ({ nomeEmpresa: lerConfig('nome_empresa', 'FRANGOLOVE') }) },
  baterPonto: { fn: baterPonto },
  login: { admin: true, fn: () => ({ adminPadrao: lerConfig('admin_pin', ADMIN_PIN_PADRAO) === ADMIN_PIN_PADRAO }) },
  funcionarios: { admin: true, fn: () => ({ funcionarios: listarFuncionarios() }) },
  salvarFuncionario: { admin: true, fn: salvarFuncionario },
  registros: { admin: true, fn: listarRegistros },
  salvarRegistro: { admin: true, fn: salvarRegistro },
  excluirRegistro: { admin: true, fn: excluirRegistro },
  alterarAdmin: { admin: true, fn: alterarAdmin },
  salvarNomeEmpresa: { admin: true, fn: salvarNomeEmpresa },
};

function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Rode uma vez pelo editor para criar as abas e autorizar o script. */
function configurar() {
  [ABA_FUNC, ABA_REG, ABA_CFG].forEach(aba);
  lerConfig('admin_pin', ADMIN_PIN_PADRAO);
}

// ------------------------------------------------------------------ Planilha

function aba(nome) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    const cab = CABECALHOS[nome];
    sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
    sh.setFrozenRows(1);
    // Colunas de texto (PIN com zero à esquerda, data e hora legíveis)
    if (nome === ABA_FUNC) sh.getRange('E:E').setNumberFormat('@');
    if (nome === ABA_REG) sh.getRange('E:F').setNumberFormat('@');
    if (nome === ABA_CFG) {
      sh.getRange('B:B').setNumberFormat('@');
      sh.appendRow(['admin_pin', ADMIN_PIN_PADRAO]);
    }
  }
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

/** Número da linha (na planilha) do registro com esse ID, ou -1. */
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
  if (!/^\d{4,8}$/.test(novo)) throw new Error('O PIN deve ter de 4 a 8 números');
  gravarConfig('admin_pin', novo);
  return {};
}

function salvarNomeEmpresa(req) {
  const nome = String(req.nome || '').trim();
  if (!nome) throw new Error('Informe o nome');
  gravarConfig('nome_empresa', nome);
  return {};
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
  if (!/^\d{4,6}$/.test(pin)) throw new Error('O PIN deve ter de 4 a 6 números');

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
    if (id) {
      const linha = linhaDoId(ABA_FUNC, id);
      if (linha < 0) throw new Error('Funcionário não encontrado');
      sh.getRange(linha, 2, 1, 5).setValues([[nome, matricula, cargo, pin, ativo]]);
      return { id: id };
    }
    const novoId = proximoId(ABA_FUNC);
    sh.appendRow([novoId, nome, matricula, cargo, pin, ativo, formatar(Date.now(), 'dd/MM/yyyy HH:mm')]);
    return { id: novoId };
  });
}

// ------------------------------------------------------------------ Registros de ponto

function lerRegistro(l) {
  return {
    id: Number(l[0]),
    funcionarioId: Number(l[1]),
    nome: String(l[2]),
    tipo: String(l[3]),
    editado: String(l[6]).toLowerCase() === 'sim',
    momento: Number(l[7]),
  };
}

function todosRegistros() {
  return linhas(ABA_REG).filter(l => l[0] !== '' && l[7] !== '').map(lerRegistro);
}

function inserirRegistro(f, tipo, momento, editado) {
  const id = proximoId(ABA_REG);
  aba(ABA_REG).appendRow([
    id, f.id, f.nome, tipo,
    formatar(momento, 'dd/MM/yyyy'), formatar(momento, 'HH:mm:ss'),
    editado ? 'Sim' : 'Não', momento,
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

  return comTrava(() => {
    const agora = Date.now(); // hora do servidor do Google (não depende do relógio do aparelho)
    let ultimo = null;
    todosRegistros().forEach(r => {
      if (r.funcionarioId === f.id && (!ultimo || r.momento > ultimo.momento)) ultimo = r;
    });
    if (ultimo && agora - ultimo.momento < INTERVALO_MINIMO_MS) {
      return { duplicado: true, nome: f.nome, tipo: ultimo.tipo, momento: ultimo.momento };
    }
    const saida = ultimo && ultimo.tipo === 'ENTRADA' && agora - ultimo.momento < JANELA_SAIDA_MS;
    const tipo = saida ? 'SAIDA' : 'ENTRADA';
    inserirRegistro(f, tipo, agora, false);
    return { nome: f.nome, tipo: tipo, momento: agora };
  });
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

  return comTrava(() => {
    if (r.id) {
      const linha = linhaDoId(ABA_REG, r.id);
      if (linha < 0) throw new Error('Registro não encontrado');
      aba(ABA_REG).getRange(linha, 2, 1, 7).setValues([[
        f.id, f.nome, tipo, formatar(momento, 'dd/MM/yyyy'), formatar(momento, 'HH:mm:ss'), 'Sim', momento,
      ]]);
      return { id: Number(r.id) };
    }
    return { id: inserirRegistro(f, tipo, momento, true) };
  });
}

function excluirRegistro(req) {
  return comTrava(() => {
    const linha = linhaDoId(ABA_REG, req.id);
    if (linha < 0) throw new Error('Registro não encontrado');
    aba(ABA_REG).deleteRow(linha);
    return {};
  });
}
