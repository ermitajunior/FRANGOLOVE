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
 *  - Escalas:      escala mensal de cada funcionário (um dia por linha, 1 ou 2 períodos)
 *  - Fotos:        miniatura de cada foto (usada no site e nos PDFs) — não edite
 *  - Config:       PIN do administrador, nome da empresa e opções
 *  - Rotinas / RotinasFeitas:          tarefas do dia e quem fez
 *  - AfazeresPeriodicos:               formulários de Afazer Semanal e Mensal (uma linha por item/parte)
 *  - Compras:                          lista de compras
 *  - EstoqueItens / EstoqueChecklists: itens com política (máximo, normal, risco) e cada check list
 *  - Caixa:                            abertura e fechamento de caixa por funcionário
 *  - CaixaGastos:                      gastos informados no fechamento (com foto do comprovante no Drive)
 *  - Equipamentos / Manutencoes:       equipamentos e problemas informados (fotos no Drive)
 *
 * As fotos em tamanho normal ficam na pasta "Ponto FRANGOLOVE - Fotos" do seu Google Drive.
 * Não mude a ordem das colunas nem o nome das abas.
 */

// Aumente este número a cada atualização: abrindo o link /exec dá para conferir qual versão está publicada.
const VERSAO_CODIGO = 61; // 61 = bloqueio de tentativas erradas por aparelho // 57 = nº do pedido com 3 dígitos nos textos // 56 = numeração de pedido contínua de 1 a 999 (depois volta ao 1) // 55 = data/hora lidas pelo momento (a planilha converte "16:47" em hora de 1899) // 54 = motoboys recentes (últimos 7 dias) para os botões // 52 = aviso de pedidos pendentes no início do administrador // 51 = pedidos pendentes (entregue / cancelado com forma de devolução) // 50 = acerto com motoboys só com caixa aberto (funcionário) // 49 = histórico de corridas (funcionário: as suas do dia; admin: todos) // 48 = motoboy digitado com telefone obrigatório // 47 = entrega paga na hora ou a pagar; pendências para o admin e no fechamento // 45 = acerto com motoboys (entregas do dia, pagar → gasto Taxa de motoboy no caixa) // 43 = excluir venda individual com justificativa (cópia em VendasExcluidas) // 41 = validade do cupom com data e hora // 40 = cupons de desconto (% ou valor, validade, limite de usos) // 39 = aviso ao funcionário: fechamento conforme ou com divergência (sem mostrar valores do PDV) // 38 = gastos lançados na hora + fechamento em uma tela + funcionário informa as vendas sem ver o PDV (só o admin compara) // 36 = venda só com caixa aberto + fechamento ligado às vendas do PDV (ajuste com justificativa)
const FUSO = 'America/Porto_Velho';   // Rondônia: UTC−4, sem horário de verão

const ABA_FUNC = 'Funcionarios';
const ABA_REG = 'Registros';
const ABA_FOTOS = 'Fotos';
const ABA_HIST = 'Historico';
const ABA_CFG = 'Config';

const CABECALHOS = {
  Funcionarios: ['ID', 'Nome', 'Matrícula', 'Cargo', 'PIN', 'Ativo', 'Criado em', 'Celular', 'Administrador'],
  Registros: ['ID', 'Funcionário ID', 'Funcionário', 'Tipo', 'Data', 'Hora', 'Ajustado', 'Momento (ms)',
    'Latitude', 'Longitude', 'Precisão (m)', 'Foto', 'Observação'],
  Historico: ['Quando', 'Ação', 'Registro ID', 'Funcionário', 'Batida (data e hora)', 'Tipo', 'Motivo', 'Antes da alteração'],
  Fotos: ['Registro ID', 'Miniatura'],
  Escalas: ['Funcionário ID', 'Funcionário', 'Data', 'Entrada 1', 'Saída 1', 'Entrada 2', 'Saída 2', 'Intervalo (min)'],
  Config: ['Chave', 'Valor'],
  Rotinas: ['ID', 'Tarefa', 'Período', 'Ativa', 'Criada em'],
  RotinasFeitas: ['ID', 'Dia', 'Rotina ID', 'Tarefa', 'Funcionário', 'Hora', 'Momento (ms)'],
  AfazeresPeriodicos: ['Formulário ID', 'Tipo', 'Data e hora', 'Funcionário', 'Item', 'Parte', 'Situação', 'Momento (ms)'],
  Compras: ['ID', 'Item', 'Quantidade', 'Observação', 'Status', 'Incluído por', 'Criado em', 'Comprado em'],
  EstoqueItens: ['ID', 'Item', 'Unidade', 'Categoria', 'Máximo', 'Normal', 'Risco', 'Ativo'],
  EstoqueChecklists: ['Check List ID', 'Data e hora', 'Funcionário', 'Item ID', 'Item', 'Quantidade', 'Situação', 'Momento (ms)'],
  Caixa: ['ID', 'Funcionário ID', 'Funcionário', 'Abertura', 'Valor abertura', 'Obs. abertura', 'Fechamento',
    'Valor fechamento', 'Justificativa / Obs.', 'Status', 'Abertura (ms)', 'Fechamento (ms)',
    'Conferido', 'Valor conferido', 'Conferido em', 'Obs. conferência', 'Correções',
    'Vendas maquininha', 'Vendas dinheiro', 'Total gastos', 'Gastos em dinheiro', 'Gastos no cartão',
    'Recebido Pix', 'Recebido débito', 'Recebido crédito', 'Vendas PDV (total)', 'PDV dinheiro', 'PDV Pix', 'PDV débito', 'PDV crédito', 'Justificativa ajuste recebimentos'],
  GastosLancados: ['ID', 'Caixa ID', 'Funcionário ID', 'Funcionário', 'Data', 'Momento (ms)', 'Categoria', 'Valor', 'Forma de pagamento', 'Descrição', 'Comprovante', 'Status'],
  CaixaGastos: ['Caixa ID', 'Data', 'Funcionário', 'Categoria', 'Gasto', 'Valor', 'Descrição', 'Comprovante', 'Forma de pagamento'],
  CaixaExcluidos: ['Excluído em', 'Caixa ID', 'Funcionário', 'Abertura', 'Fechamento', 'Motivo', 'Dados completos (para recuperar)'],
  Atividades: ['Data e hora', 'Quem', 'Área', 'Ação', 'Detalhes', 'Momento (ms)'],
  Produtos: ['ID', 'Produto', 'Categoria', 'Preço', 'Ativo', 'Ordem', 'Criado em'],
  Vendas: ['ID', 'Pedido nº', 'Data', 'Hora', 'Momento (ms)', 'Funcionário ID', 'Funcionário', 'Caixa ID', 'Tipo', 'Bairro', 'Itens',
    'Subtotal', 'Desconto', 'Taxa entrega', 'Total', 'Dinheiro', 'Pix', 'Débito', 'Crédito', 'Recebido em dinheiro', 'Troco',
    'Status', 'Cancelamento', 'ID do aparelho', 'Itens (dados)', 'Observação', 'Cupom',
    'Situação do pedido', 'Entregue em', 'Entregue por', 'Devolução'],
  VendasExcluidas: ['Excluída em', 'Excluída por', 'Motivo', 'ID', 'Pedido nº', 'Data', 'Hora', 'Momento (ms)', 'Funcionário ID', 'Funcionário', 'Caixa ID', 'Tipo', 'Bairro', 'Itens',
    'Subtotal', 'Desconto', 'Taxa entrega', 'Total', 'Dinheiro', 'Pix', 'Débito', 'Crédito', 'Recebido em dinheiro', 'Troco', 'Status', 'Cancelamento', 'ID do aparelho', 'Itens (dados)', 'Observação', 'Cupom'],
  Entregas: ['ID', 'Data', 'Hora', 'Momento (ms)', 'Motoboy', 'Bairro', 'Taxa', 'Pedido nº', 'Venda ID', 'Origem', 'Lançado por', 'Status', 'Pago em', 'Pago por', 'Forma', 'Gasto ID', 'Observação', 'Telefone do motoboy'],
  Cupons: ['ID', 'Código', 'Tipo', 'Valor', 'Válido até', 'Limite de usos', 'Usos', 'Ativo', 'Criado em', 'Observação'],
  Equipamentos: ['ID', 'Equipamento', 'Setor', 'Ativo', 'Criado em'],
  Manutencoes: ['ID', 'Data e hora', 'Equipamento ID', 'Equipamento', 'Problema', 'Foto', 'Informado por', 'Momento (ms)'],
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
  renovarCodigo_();
  return responder({ ok: true, app: 'Ponto FRANGOLOVE', versao: VERSAO_CODIGO, mensagem: 'Backend funcionando' });
}

function doPost(e) {
  renovarCodigo_();
  let req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return responder({ ok: false, erro: 'Requisição inválida' });
  }
  APARELHO_ = String(req.aparelho || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 24);
  try {
    const acao = ACOES[req.acao];
    if (!acao) throw new Error('Ação desconhecida: ' + req.acao);
    if (acao.admin) verificarAdmin(req.admin);
    const contexto = antesDaAtividade_(req);
    const resultado = acao.fn(req);
    registrarAtividade_(req, resultado || {}, contexto);
    if (resultado) Object.keys(resultado).forEach(k => { if (k.charAt(0) === '_') delete resultado[k]; });   // dados internos (ex.: PDV) não vão ao funcionário
    return responder(Object.assign({ ok: true }, resultado));
  } catch (err) {
    return responder({ ok: false, erro: err.message });
  }
}

const ACOES = {
  info: { fn: info },
  hora: { fn: () => ({ agora: Date.now(), fuso: FUSO }) },
  inicio: { fn: resumoInicio },
  baterPonto: { fn: baterPonto },
  meuPonto: { fn: meuPonto },
  entrar: { fn: entrar },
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
  modoPdv: { admin: true, fn: req => { gravarConfig('pdv_operacao', req.operacao ? 'Sim' : ''); return { pdvOperacao: pdvEmOperacao_() }; } },
  salvarDadosRecibo: { admin: true, fn: req => { const d = req.recibo || {};
    [['recibo_razao', 'razao', 80], ['recibo_cnpj', 'cnpj', 30], ['recibo_endereco', 'endereco', 150], ['recibo_telefone', 'telefone', 30], ['recibo_rodape', 'rodape', 120]]
      .forEach(([k, c, n]) => gravarConfig(k, texto_(d[c], n)));
    return info(); } },
  atualizarCodigo: { admin: true, fn: () => atualizarDoGithub() },
  statusAtualizacao: { admin: true, fn: () => statusAtualizacao_() },
  escalaMes: { admin: true, fn: escalaMes },
  salvarEscala: { admin: true, fn: salvarEscala },
  // Funcionários (sem dados sensíveis) e identificação pelo PIN
  funcionariosPublico: { fn: () => ({ funcionarios: listarFuncionarios().filter(f => f.ativo).map(f => ({ id: f.id, nome: f.nome })) }) },
  identificar: { fn: req => { const f = funcionarioPorPin(req.pin); return { id: f.id, nome: f.nome }; } },
  // Rotinas de afazeres
  rotinasDia: { fn: rotinasDia },
  marcarRotina: { fn: marcarRotina },
  rotinasTodas: { admin: true, fn: () => ({ rotinas: listarRotinas(false) }) },
  salvarRotina: { admin: true, fn: salvarRotina },
  salvarAfazer: { fn: salvarAfazer },
  ultimoAfazer: { fn: ultimoAfazer },
  afazeresHistorico: { admin: true, fn: afazeresHistorico },
  // Lista de compras
  compras: { fn: listarCompras },
  salvarCompras: { fn: salvarCompras },
  marcarCompra: { fn: marcarCompra },
  excluirCompra: { fn: excluirCompra },
  limparComprados: { fn: limparComprados },
  // Estoque
  estoqueItens: { fn: () => ({ itens: listarEstoqueItens(true) }) },
  estoqueItensTodos: { admin: true, fn: () => ({ itens: listarEstoqueItens(false) }) },
  salvarEstoqueItem: { admin: true, fn: salvarEstoqueItem },
  salvarChecklist: { fn: salvarChecklist },
  ultimoChecklist: { fn: ultimoChecklist },
  checklists: { admin: true, fn: listarChecklists },
  checklistDetalhe: { admin: true, fn: checklistDetalhe },
  // Caixa
  caixaAbrir: { fn: caixaAbrir },
  caixaAberto: { fn: caixaAberto },
  caixaFechar: { fn: caixaFechar },
  caixaGastoLancar: { fn: caixaGastoLancar },
  caixaGastoExcluir: { fn: caixaGastoExcluir },
  caixaHistorico: { admin: true, fn: caixaHistorico },
  caixaCorrigir: { admin: true, fn: caixaCorrigir },
  caixaConferir: { admin: true, fn: caixaConferir },
  caixaFecharAdmin: { admin: true, fn: caixaFecharAdmin },
  caixaExcluir: { admin: true, fn: caixaExcluir },
  atividades: { admin: true, fn: listarAtividades },
  // PDV
  produtos: { fn: () => ({ produtos: listarProdutos_(true) }) },
  cupons: { admin: true, fn: () => ({ cupons: linhas('Cupons').filter(l => l[0] !== '').map(lerCupom_).sort((a, b) => b.id - a.id), hoje: formatar(Date.now(), 'yyyy-MM-dd HH:mm') }) },
  salvarCupom: { admin: true, fn: salvarCupom_ },
  excluirCupom: { admin: true, fn: req => comTrava(() => {
    const linha = linhaDoId('Cupons', req.id); if (linha < 0) throw new Error('Cupom não encontrado');
    const c = lerCupom_(aba('Cupons').getRange(linha, 1, 1, CABECALHOS.Cupons.length).getValues()[0]);
    aba('Cupons').deleteRow(linha); return { cupom: c };
  }) },
  validarCupom: { fn: req => { vendedor_(req); return { cupom: conferirCupom_(req.codigo, Date.now()) }; } },
  produtosTodos: { admin: true, fn: () => ({ produtos: listarProdutos_(false) }) },
  salvarProduto: { admin: true, fn: salvarProduto },
  excluirProduto: { admin: true, fn: req => comTrava(() => {
    const n = linhaDoId('Produtos', req.id); if (n < 0) throw new Error('Produto não encontrado');
    const l = aba('Produtos').getRange(n, 1, 1, CABECALHOS.Produtos.length).getValues()[0];
    const nome = String(l[1]), preco = Number(l[3]) || 0;
    aba('Produtos').deleteRow(n);
    return { id: Number(req.id), produto: nome, preco: preco };
  }) },
  registrarVenda: { fn: registrarVenda },
  meuCaixa: { fn: meuCaixa_ },
  vendasDia: { fn: vendasDia },
  vendasPeriodo: { admin: true, fn: vendasPeriodo },
  cancelarVenda: { admin: true, fn: cancelarVenda },
  proximoPedido: { fn: req => { vendedor_(req); return { pedido: proximoPedido_() }; } },
  pedidosPendentes: { fn: req => { vendedor_(req); return { pedidos: pedidosPendentes_() }; } },
  pedidoEntregue: { fn: pedidoEntregue_ },
  pedidoCancelar: { fn: pedidoCancelar_ },
  motoboys: { fn: req => { vendedor_(req); return { motoboys: motoboys_(), recentes: motoboysRecentes_() }; } },
  salvarMotoboys: { admin: true, fn: req => { const l = (Array.isArray(req.motoboys) ? req.motoboys : []).map(m => ({ nome: texto_(m.nome, 40), telefone: String(m.telefone || '').replace(/\D/g, '').slice(0, 15) })).filter(m => m.nome);
    gravarConfig('motoboys', JSON.stringify(l)); return { motoboys: l }; } },
  entregasDia: { fn: entregasDia_ },
  salvarEntrega: { fn: salvarEntrega_ },
  atribuirEntrega: { fn: atribuirEntrega_ },
  excluirEntrega: { fn: excluirEntrega_ },
  pagarMotoboy: { fn: pagarMotoboy_ },
  corridasDia: { fn: req => { const q = vendedor_(req); return corridas_(dia_(Date.now()), q.id ? q.nome : ''); } },
  corridasTodas: { admin: true, fn: req => corridas_(/^\d{4}-\d{2}-\d{2}$/.test(String(req.dia || '')) ? String(req.dia) : dia_(Date.now()), '') },
  excluirVendasDia: { admin: true, fn: excluirVendasDia_ },
  painelVendas: { admin: true, fn: painelVendas_ },
  excluirVenda: { admin: true, fn: req => excluirVendasDia_({ motivo: req.motivo, ids: [Number(req.id)] }) },
  // Manutenção
  equipamentos: { fn: () => ({ equipamentos: listarEquipamentos(true) }) },
  equipamentosTodos: { admin: true, fn: () => ({ equipamentos: listarEquipamentos(false) }) },
  salvarEquipamento: { admin: true, fn: salvarEquipamento },
  informarProblema: { fn: informarProblema },
  manutencaoHistorico: { admin: true, fn: manutencaoHistorico },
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

/** Cabeçalho do comprovante pedido pelo dono (aplicado uma única vez; depois pode mudar em Configurações). */
function ajustarRecibo_() {
  if (lerConfig('recibo_ajuste_2', '')) return;
  gravarConfig('recibo_razao', 'Frango Love Ltda');
  gravarConfig('recibo_cnpj', '46.437.593/0001-59');
  gravarConfig('recibo_endereco', 'Cacoal Shopping — Praça de Alimentação — Cacoal/RO');
  gravarConfig('recibo_telefone', '(69) 98160-6871');
  gravarConfig('recibo_ajuste_2', 'Sim');
}
function info() {
  try { ajustarRecibo_(); } catch (e) { /* segue */ }
  return {
    nomeEmpresa: lerConfig('nome_empresa', NOME_PADRAO),
    exigirFoto: lerConfig('exigir_foto', 'Sim') === 'Sim',
    exigirGps: lerConfig('exigir_gps', 'Sim') === 'Sim',
    tolerancia: Number(lerConfig('tolerancia_min', '10')) || 0,
    pdvOperacao: pdvEmOperacao_(),
    recibo: { razao: lerConfig('recibo_razao', ''), cnpj: lerConfig('recibo_cnpj', ''), endereco: lerConfig('recibo_endereco', ''), telefone: lerConfig('recibo_telefone', ''), rodape: lerConfig('recibo_rodape', 'Obrigado pela preferência!') },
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
    if (nome === 'Escalas') sh.getRange('C:G').setNumberFormat('@');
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
  return Utilities.formatDate(new Date(ms), FUSO, padrao);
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

/** Nova venda em operação (grava na planilha e exige caixa aberto) ou em teste (nada é gravado). */
function pdvEmOperacao_() { return lerConfig('pdv_operacao', '') === 'Sim'; }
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

// Tentativas erradas contam POR APARELHO: quem erra muito bloqueia só o próprio aparelho.
// Um limite geral bem maior (5×) continua valendo como proteção contra ataque de vários aparelhos.
let APARELHO_ = '';
function chaveAparelho_(chave) { return chave + ':' + (APARELHO_ || 'sem-id'); }
function contarFalha(chave, limite) {
  const cache = CacheService.getScriptCache();
  const k = chaveAparelho_(chave), n = Number(cache.get(k) || 0) + 1;
  cache.put(k, String(n), 600);
  cache.put(chave + ':geral', String(Number(cache.get(chave + ':geral') || 0) + 1), 600);
  return n >= limite;
}
function bloqueado(chave, limite) {
  const cache = CacheService.getScriptCache();
  return Number(cache.get(chaveAparelho_(chave)) || 0) >= limite || Number(cache.get(chave + ':geral') || 0) >= limite * 5;
}
function limparFalhas_(chave) { CacheService.getScriptCache().remove(chaveAparelho_(chave)); }

function verificarAdmin(pin) {
  if (bloqueado('falhas_admin', MAX_FALHAS_ADMIN)) {
    throw new Error('Muitas tentativas erradas. Aguarde 10 minutos.');
  }
  const atual = lerConfig('admin_pin', ADMIN_PIN_PADRAO);
  if (tokenValido_(pin, 'A', 0, atual)) return;
  if (adminFuncionario_(pin)) return;
  if (String(pin || '') !== atual) {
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
  if (req.tolerancia !== undefined && req.tolerancia !== null && req.tolerancia !== '') {
    const t = Math.round(Number(req.tolerancia));
    if (isNaN(t) || t < 0 || t > 60) throw new Error('Tolerância deve ser de 0 a 60 minutos');
    gravarConfig('tolerancia_min', String(t));
  }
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
    admin: simNao(l[8]),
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
      sh.getRange(linha, 8, 1, 2).setValues([[celular, f.admin ? 'Sim' : 'Não']]);
      return { id: id };
    }
    const novoId = proximoId(ABA_FUNC);
    sh.appendRow([novoId, nome, matricula, cargo, pin, ativo, formatar(Date.now(), 'dd/MM/yyyy HH:mm'), celular, f.admin ? 'Sim' : 'Não']);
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
  const pin = pinReal_(req.pin);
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
  const pin = pinReal_(req.pin);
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
  const hoje = new Date(), ini = dia_(new Date(hoje.getFullYear(), hoje.getMonth() - 3, 1).getTime()),
    fimE = dia_(new Date(hoje.getFullYear(), hoje.getMonth() + 3, 0).getTime());
  const escala = lerEscalas_(f.id).filter(d => d.dia >= ini && d.dia <= fimE);
  return { nome: f.nome, matricula: f.matricula, cargo: f.cargo, celular: f.celular,
    empresa: lerConfig('nome_empresa', NOME_PADRAO), registros: registros, escala: escala,
    tolerancia: Number(lerConfig('tolerancia_min', '10')) || 0 };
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

// ================================================================== MÓDULOS (v7)

const dia_ = ms => formatar(ms, 'yyyy-MM-dd');
const simNao = v => v === true || String(v).toLowerCase() === 'sim' || String(v).toUpperCase() === 'TRUE';
const texto_ = (v, max) => String(v == null ? '' : v).trim().slice(0, max || 300);

/** Funcionário ativo pelo PIN (com limite de tentativas). */
function funcionarioPorPin(pin) {
  if (bloqueado('falhas_ponto', MAX_FALHAS_PONTO)) throw new Error('Muitas tentativas erradas. Aguarde alguns minutos.');
  const real = pinReal_(pin);
  const f = listarFuncionarios().find(x => x.ativo && x.pin === real);
  if (!f) {
    contarFalha('falhas_ponto', MAX_FALHAS_PONTO);
    throw new Error('Código de entrada (PIN) não encontrado');
  }
  return f;
}

/** Atualiza colunas de uma linha pelo ID (1ª coluna). valores: { númeroDaColuna: valor } */
function atualizarLinha(nome, id, valores) {
  const linha = linhaDoId(nome, id);
  if (linha < 0) throw new Error('Registro não encontrado');
  const sh = aba(nome);
  Object.keys(valores).forEach(c => sh.getRange(linha, Number(c)).setValue(valores[c]));
}

// ------------------------------------------------------------------ Rotinas de afazeres

function listarRotinas(apenasAtivas) {
  return linhas('Rotinas').filter(l => l[0] !== '' && l[1] !== '')
    .map(l => ({ id: Number(l[0]), tarefa: String(l[1]), periodo: String(l[2] || 'Durante o dia'), ativa: simNao(l[3]) }))
    .filter(r => !apenasAtivas || r.ativa);
}

function rotinasDia(req) {
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(String(req.dia || '')) ? String(req.dia) : dia_(Date.now());
  const feitas = linhas('RotinasFeitas').filter(l => String(l[1]) === dia)
    .map(l => ({ id: Number(l[0]), rotinaId: Number(l[2]), tarefa: String(l[3]), funcionario: String(l[4]), hora: txtMs_(l[5], 0, 'HH:mm') }));
  return { dia: dia, hoje: dia_(Date.now()), tarefas: listarRotinas(true), feitas: feitas };
}

function marcarRotina(req) {
  const f = funcionarioPorPin(req.pin);
  const rotina = listarRotinas(true).find(r => r.id === Number(req.rotinaId));
  if (!rotina) throw new Error('Tarefa não encontrada');
  const agora = Date.now(), dia = dia_(agora);
  return comTrava(() => {
    const dados = linhas('RotinasFeitas');
    for (let i = 0; i < dados.length; i++) {
      if (String(dados[i][1]) === dia && Number(dados[i][2]) === rotina.id) {
        if (req.desfazer) { aba('RotinasFeitas').deleteRow(i + 2); return { desfeita: true }; }
        return { jaFeita: true };
      }
    }
    if (req.desfazer) return { desfeita: true };
    aba('RotinasFeitas').appendRow([proximoId('RotinasFeitas'), dia, rotina.id, rotina.tarefa, f.nome, formatar(agora, 'HH:mm'), agora]);
    return { feita: true, funcionario: f.nome };
  });
}

function salvarRotina(req) {
  const r = req.rotina || {};
  const tarefa = texto_(r.tarefa, 200);
  if (!tarefa) throw new Error('Informe a tarefa');
  const periodo = ['Abertura', 'Durante o dia', 'Fechamento'].indexOf(r.periodo) >= 0 ? r.periodo : 'Durante o dia';
  return comTrava(() => {
    if (r.id) {
      atualizarLinha('Rotinas', r.id, { 2: tarefa, 3: periodo, 4: r.ativa === false ? 'Não' : 'Sim' });
      return { id: Number(r.id) };
    }
    const id = proximoId('Rotinas');
    aba('Rotinas').appendRow([id, tarefa, periodo, 'Sim', formatar(Date.now(), 'dd/MM/yyyy HH:mm')]);
    return { id: id };
  });
}

// ------------------------------------------------------------------ Afazer Semanal / Mensal

function salvarAfazer(req) {
  const f = funcionarioPorPin(req.pin);
  const tipo = req.tipo === 'Mensal' ? 'Mensal' : 'Semanal';
  const respostas = (req.respostas || []).slice(0, 200);
  if (!respostas.length) throw new Error('Formulário vazio');
  const situacoes = ['Conferido', 'Não conferido', 'Não marcado'];
  const agora = Date.now();
  return comTrava(() => {
    let id = 0;
    linhas('AfazeresPeriodicos').forEach(l => { id = Math.max(id, Number(l[0]) || 0); });
    id++;
    const quando = formatar(agora, 'dd/MM/yyyy HH:mm');
    const novas = respostas.map(r => [id, tipo, quando, f.nome, texto_(r.item, 200), texto_(r.parte, 100),
      situacoes.indexOf(r.situacao) >= 0 ? r.situacao : 'Não marcado', agora]);
    const sh = aba('AfazeresPeriodicos');
    sh.getRange(sh.getLastRow() + 1, 1, novas.length, novas[0].length).setValues(novas);
    return { id: id, tipo: tipo, funcionario: f.nome, momento: agora };
  });
}

/** Histórico dos formulários (agrupados), para o Controle. */
function afazeresHistorico(req) {
  const inicio = Number(req.inicio) || 0, fim = Number(req.fim) || Date.now();
  const grupos = {};
  linhas('AfazeresPeriodicos').forEach(l => {
    const id = Number(l[0]), momento = Number(l[7]);
    if (!id || momento < inicio || momento > fim) return;
    if (!grupos[id]) grupos[id] = { id: id, tipo: String(l[1]), quando: txtMs_(l[2], momento, 'dd/MM/yyyy HH:mm'), funcionario: String(l[3]), momento: momento, itens: [] };
    grupos[id].itens.push({ item: String(l[4]), parte: String(l[5] || ''), situacao: String(l[6]) });
  });
  return { formularios: Object.keys(grupos).map(k => grupos[k]).sort((a, b) => b.momento - a.momento) };
}

function ultimoAfazer(req) {
  const tipo = req.tipo === 'Mensal' ? 'Mensal' : 'Semanal';
  let ultimo = null;
  linhas('AfazeresPeriodicos').forEach(l => {
    if (String(l[1]) === tipo && (!ultimo || Number(l[7]) > ultimo.momento)) {
      ultimo = { id: Number(l[0]), quando: txtMs_(l[2], l[7], 'dd/MM/yyyy HH:mm'), funcionario: String(l[3]), momento: Number(l[7]) };
    }
  });
  return { ultimo: ultimo };
}

// ------------------------------------------------------------------ Lista de compras

function listarCompras() {
  const limite = Date.now() - 7 * 24 * 3600 * 1000;
  const itens = linhas('Compras').filter(l => l[0] !== '' && l[1] !== '').map(l => ({
    id: Number(l[0]), item: String(l[1]), quantidade: String(l[2]), observacao: String(l[3]),
    comprado: String(l[4]) === 'Comprado', quem: String(l[5]), criado: txtMs_(l[6], 0, 'dd/MM/yyyy HH:mm'), compradoEm: txtMs_(l[7], 0, 'dd/MM/yyyy HH:mm'),
  }));
  return { itens: itens.filter(i => !i.comprado || !i.compradoEm || parseData_(i.compradoEm) >= limite) };
}

function parseData_(s) {
  const m = String(s).match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime() : 0;
}

function salvarCompras(req) {
  const lista = (req.itens || []).slice(0, 200);
  const quem = texto_(req.quem, 80);
  return comTrava(() => {
    const ids = [];
    lista.forEach(c => {
      const item = texto_(c.item, 120);
      if (!item) return;
      if (c.id) {
        atualizarLinha('Compras', c.id, { 2: item, 3: texto_(c.quantidade, 40), 4: texto_(c.observacao, 200) });
        ids.push(Number(c.id));
      } else {
        const id = proximoId('Compras');
        aba('Compras').appendRow([id, item, texto_(c.quantidade, 40), texto_(c.observacao, 200), 'Pendente', quem,
          formatar(Date.now(), 'dd/MM/yyyy HH:mm'), '']);
        ids.push(id);
      }
    });
    if (!ids.length) throw new Error('Informe o item');
    return { ids: ids };
  });
}

function marcarCompra(req) {
  return comTrava(() => {
    atualizarLinha('Compras', req.id, req.comprado
      ? { 5: 'Comprado', 8: formatar(Date.now(), 'dd/MM/yyyy HH:mm') } : { 5: 'Pendente', 8: '' });
    return {};
  });
}

function excluirCompra(req) {
  return comTrava(() => {
    const linha = linhaDoId('Compras', req.id);
    if (linha > 0) aba('Compras').deleteRow(linha);
    return {};
  });
}

function limparComprados() {
  return comTrava(() => {
    const dados = linhas('Compras');
    let n = 0;
    for (let i = dados.length - 1; i >= 0; i--) {
      if (String(dados[i][4]) === 'Comprado') { aba('Compras').deleteRow(i + 2); n++; }
    }
    return { removidos: n };
  });
}

// ------------------------------------------------------------------ Estoque e Check List

function listarEstoqueItens(apenasAtivos) {
  return linhas('EstoqueItens').filter(l => l[0] !== '' && l[1] !== '').map(l => ({
    id: Number(l[0]), item: String(l[1]), unidade: String(l[2] || 'un'), categoria: String(l[3] || ''),
    maximo: numeroOuVazio(l[4]), normal: numeroOuVazio(l[5]), risco: numeroOuVazio(l[6]), ativo: simNao(l[7]),
  })).filter(i => !apenasAtivos || i.ativo)
    .sort((a, b) => a.categoria.localeCompare(b.categoria, 'pt-BR') || a.item.localeCompare(b.item, 'pt-BR'));
}

function salvarEstoqueItem(req) {
  const i = req.item || {};
  const nome = texto_(i.item, 120);
  if (!nome) throw new Error('Informe o nome do item');
  const maximo = numeroOuVazio(i.maximo), normal = numeroOuVazio(i.normal), risco = numeroOuVazio(i.risco);
  if (maximo === null || normal === null || risco === null) throw new Error('Informe máximo, normal e risco');
  if (!(risco <= normal && normal <= maximo)) throw new Error('A política deve seguir: risco ≤ normal ≤ máximo');
  const linha = [nome, texto_(i.unidade, 20) || 'un', texto_(i.categoria, 60), maximo, normal, risco, i.ativo === false ? 'Não' : 'Sim'];
  return comTrava(() => {
    if (i.id) {
      const n = linhaDoId('EstoqueItens', i.id);
      if (n < 0) throw new Error('Item não encontrado');
      aba('EstoqueItens').getRange(n, 2, 1, 7).setValues([linha]);
      return { id: Number(i.id) };
    }
    const id = proximoId('EstoqueItens');
    aba('EstoqueItens').appendRow([id].concat(linha));
    return { id: id };
  });
}

/** Máximo (verde) | Normal (branco) | Risco (vermelho) | Falta | Não verificado */
function situacaoEstoque(item, quantidade, falta) {
  if (falta) return 'Falta';
  if (quantidade === null) return 'Não verificado';
  if (item.maximo !== null && quantidade >= item.maximo) return 'Máximo';
  if (item.risco !== null && quantidade <= item.risco) return 'Risco';
  return 'Normal';
}

function salvarChecklist(req) {
  const f = funcionarioPorPin(req.pin);
  const respostas = {};
  (req.itens || []).forEach(r => { respostas[Number(r.id)] = r; });
  const itens = listarEstoqueItens(true);
  if (!itens.length) throw new Error('Nenhum item cadastrado no estoque');
  const agora = Date.now();
  return comTrava(() => {
    let cid = 0;
    linhas('EstoqueChecklists').forEach(l => { cid = Math.max(cid, Number(l[0]) || 0); });
    cid++;
    const quando = formatar(agora, 'dd/MM/yyyy HH:mm');
    const resultado = itens.map(item => {
      const r = respostas[item.id] || {};
      const falta = !!r.falta;
      const qtd = falta ? 0 : numeroOuVazio(r.quantidade);
      return { id: item.id, item: item.item, unidade: item.unidade, categoria: item.categoria,
        maximo: item.maximo, normal: item.normal, risco: item.risco,
        quantidade: falta ? 0 : qtd, situacao: situacaoEstoque(item, qtd, falta) };
    });
    const sh = aba('EstoqueChecklists');
    const novas = resultado.map(x => [cid, quando, f.nome, x.id, x.item, x.quantidade === null ? '' : x.quantidade, x.situacao, agora]);
    sh.getRange(sh.getLastRow() + 1, 1, novas.length, novas[0].length).setValues(novas);
    const compras = comprasDoChecklist_(resultado, f.nome, agora);
    return { checklistId: cid, funcionario: f.nome, momento: agora, resultado: resultado, compras: compras };
  });
}

function checklistsAgrupados_() {
  const grupos = {};
  linhas('EstoqueChecklists').forEach(l => {
    const id = Number(l[0]);
    if (!id) return;
    if (!grupos[id]) grupos[id] = { id: id, quando: txtMs_(l[1], l[7], 'dd/MM/yyyy HH:mm'), funcionario: String(l[2]), momento: Number(l[7]), itens: [] };
    grupos[id].itens.push({ itemId: Number(l[3]), item: String(l[4]), quantidade: numeroOuVazio(l[5]), situacao: String(l[6]) });
  });
  return Object.keys(grupos).map(k => grupos[k]).sort((a, b) => b.momento - a.momento);
}

function ultimoChecklist() {
  const lista = checklistsAgrupados_();
  return { checklist: lista.length ? lista[0] : null };
}

function listarChecklists(req) {
  const inicio = Number(req.inicio) || 0, fim = Number(req.fim) || Date.now();
  return { checklists: checklistsAgrupados_().filter(c => c.momento >= inicio && c.momento <= fim).map(c => {
    const cont = {};
    c.itens.forEach(i => { cont[i.situacao] = (cont[i.situacao] || 0) + 1; });
    return { id: c.id, quando: c.quando, funcionario: c.funcionario, momento: c.momento, contagem: cont };
  }) };
}

function checklistDetalhe(req) {
  const c = checklistsAgrupados_().find(x => x.id === Number(req.id));
  if (!c) throw new Error('Check list não encontrado');
  return { checklist: c };
}

// ------------------------------------------------------------------ Caixa

function valorDinheiro_(v) {
  const n = Number(v);
  if (isNaN(n) || n < 0) throw new Error('Valor inválido');
  return Math.round(n * 100) / 100;
}

/**
 * Data/hora para mostrar. A planilha converte textos como "16:47" ou "28/12/2026 20:30" em data/hora
 * (e "16:47" vira 30/12/1899); por isso usamos o momento gravado em ms quando existe, sempre no fuso de Rondônia.
 */
function txtMs_(valor, ms, fmt) {
  ms = Number(ms) || 0;
  if (ms > 0) return formatar(ms, fmt);
  if (valor instanceof Date) return Utilities.formatDate(valor, fusoPlanilha_(), fmt);
  return String(valor === null || valor === undefined ? '' : valor);
}
let _fusoPlanilha = null;
/** Fuso da planilha (é nele que ela converteu o texto em data/hora). */
function fusoPlanilha_() {
  if (_fusoPlanilha) return _fusoPlanilha;
  try { _fusoPlanilha = SpreadsheetApp.getActive().getSpreadsheetTimeZone() || FUSO; } catch (e) { _fusoPlanilha = FUSO; }
  return _fusoPlanilha;
}
function lerCaixa_(l) {
  return {
    id: Number(l[0]), funcionarioId: Number(l[1]), funcionario: String(l[2]),
    abertura: txtMs_(l[3], l[10], 'dd/MM/yyyy HH:mm'), valorAbertura: numeroOuVazio(l[4]), obsAbertura: String(l[5] || ''),
    fechamento: txtMs_(l[6] || '', l[11], 'dd/MM/yyyy HH:mm'), valorFechamento: numeroOuVazio(l[7]), obsFechamento: String(l[8] || ''),
    status: String(l[9]), aberturaMs: Number(l[10]) || 0, fechamentoMs: Number(l[11]) || 0,
    conferido: simNao(l[12]), valorConferido: numeroOuVazio(l[13]), conferidoEm: txtMs_(l[14] || '', 0, 'dd/MM/yyyy HH:mm'),
    obsConferencia: String(l[15] || ''), correcoes: String(l[16] || ''),
    vendasMaquininha: numeroOuVazio(l[17]), vendasDinheiro: numeroOuVazio(l[18]), totalGastos: numeroOuVazio(l[19]),
    gastosDinheiro: numeroOuVazio(l[20]), gastosCartao: numeroOuVazio(l[21]),
    recebidoPix: numeroOuVazio(l[22]), recebidoDebito: numeroOuVazio(l[23]), recebidoCredito: numeroOuVazio(l[24]),
    vendasPdv: numeroOuVazio(l[25]), pdvDinheiro: numeroOuVazio(l[26]), pdvPix: numeroOuVazio(l[27]), pdvDebito: numeroOuVazio(l[28]), pdvCredito: numeroOuVazio(l[29]),
    justificativaRecebimentos: String(l[30] || ''),
  };
}

function caixaDoFuncionario_(funcionarioId, pin) {
  const f = funcionarioPorPin(pin);
  if (f.id !== Number(funcionarioId)) {
    contarFalha('falhas_ponto', MAX_FALHAS_PONTO);
    throw new Error('A senha não confere com o funcionário escolhido');
  }
  const aberto = linhas('Caixa').map(lerCaixa_).filter(c => c.funcionarioId === f.id && c.status === 'Aberto')
    .sort((a, b) => b.aberturaMs - a.aberturaMs)[0] || null;
  return { f: f, aberto: aberto };
}

function caixaAbrir(req) {
  const valor = valorDinheiro_(req.valor);
  return comTrava(() => {
    const x = caixaDoFuncionario_(req.funcionarioId, req.pin);
    if (x.aberto) throw new Error('Este funcionário já tem um caixa aberto desde ' + x.aberto.abertura + '. Feche-o antes.');
    const agora = Date.now(), id = proximoId('Caixa');
    aba('Caixa').appendRow([id, x.f.id, x.f.nome, formatar(agora, 'dd/MM/yyyy HH:mm'), valor, texto_(req.obs, 300),
      '', '', '', 'Aberto', agora, '']);
    return { id: id, funcionario: x.f.nome, valor: valor, momento: agora };
  });
}

function caixaAberto(req) {
  const x = caixaDoFuncionario_(req.funcionarioId, req.pin);
  return { funcionario: x.f.nome, caixa: x.aberto, pdvOperacao: pdvEmOperacao_(), pdv: null,
    gastosLancados: x.aberto ? gastosLancados_(x.aberto.id) : [], categorias: CATEGORIAS_GASTO, entregas: resumoEntregas_(dia_(Date.now())), pendentesMotoboys: pendentesMotoboys_(),
    devolucoesDinheiro: x.aberto ? devolucoesDinheiroCaixa_(x.aberto.id) : 0 };
}

const CATEGORIAS_GASTO = ['Compras mercado', 'Compras polpas', 'Compras limpeza', 'Compras descartáveis',
  'Compras refrigerantes', 'Taxa de motoboy'];

function pastaComprovantes_() {
  const id = lerConfig('pasta_comprovantes', '');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* recria */ } }
  const pasta = DriveApp.createFolder('FRANGOLOVE - Comprovantes do caixa');
  gravarConfig('pasta_comprovantes', pasta.getId());
  return pasta;
}

/** Valida os gastos do fechamento: cada categoria precisa de "gasto" ou "não gasto"; gasto exige valor. */
function validarGastos_(lista) {
  const porCat = {};
  (lista || []).forEach(g => { porCat[String(g.categoria)] = g; });
  const saida = [];
  const fotosDo = g => (Array.isArray(g.fotos) ? g.fotos : (g.foto ? [g.foto] : [])).filter(Boolean).slice(0, 5);
  CATEGORIAS_GASTO.forEach(cat => {
    const g = porCat[cat];
    if (!g || (g.gasto !== true && g.gasto !== false)) throw new Error('Marque "Gasto" ou "Não gasto" em: ' + cat);
    if (g.gasto) {
      const v = Number(g.valor);
      if (!(v > 0)) throw new Error('Informe o valor gasto em: ' + cat);
      if (g.forma !== 'Dinheiro' && g.forma !== 'Cartão') throw new Error('Marque se foi pago em DINHEIRO ou CARTÃO em: ' + cat);
      saida.push({ categoria: cat, gasto: true, valor: Math.round(v * 100) / 100, descricao: '', fotos: fotosDo(g), forma: g.forma });
    } else {
      saida.push({ categoria: cat, gasto: false, valor: 0, descricao: '', fotos: [], forma: '' });
    }
  });
  const outro = porCat['Outro'];
  if (outro && (outro.descricao || outro.valor || fotosDo(outro).length)) {
    const v = Number(outro.valor);
    if (!texto_(outro.descricao, 200)) throw new Error('Descreva o outro gasto');
    if (!(v > 0)) throw new Error('Informe o valor do outro gasto');
    if (outro.forma !== 'Dinheiro' && outro.forma !== 'Cartão') throw new Error('Marque se o outro gasto foi pago em DINHEIRO ou CARTÃO');
    saida.push({ categoria: 'Outro', gasto: true, valor: Math.round(v * 100) / 100, descricao: texto_(outro.descricao, 200), fotos: fotosDo(outro), forma: outro.forma });
  }
  return saida;
}

// ---------------------------------------------------------------- Gastos lançados na hora (antes do fechamento)
function lerLancado_(l) {
  return { id: Number(l[0]), caixaId: Number(l[1]), funcionarioId: Number(l[2]), funcionario: String(l[3]), data: txtMs_(l[4], l[5], 'dd/MM/yyyy HH:mm'), momento: Number(l[5]) || 0,
    categoria: String(l[6]), valor: Number(l[7]) || 0, forma: String(l[8]), descricao: String(l[9] || ''), comprovante: String(l[10] || ''), status: String(l[11] || '') };
}
function gastosLancados_(caixaId) {
  return linhas('GastosLancados').map(lerLancado_).filter(g => g.caixaId === Number(caixaId) && g.status === 'Lançado').sort((a, b) => a.momento - b.momento);
}
function caixaGastoLancar(req) {
  const cats = CATEGORIAS_GASTO.concat(['Outro']), cat = String(req.categoria || '');
  if (cats.indexOf(cat) < 0) throw new Error('Escolha a categoria do gasto');
  const valor = valorDinheiro_(req.valor);
  if (!(valor > 0)) throw new Error('Informe o valor do gasto');
  if (req.forma !== 'Dinheiro' && req.forma !== 'Cartão') throw new Error('Marque se foi pago em DINHEIRO ou CARTÃO');
  const desc = texto_(req.descricao, 200);
  if (cat === 'Outro' && !desc) throw new Error('Descreva o outro gasto (ex.: gás, conserto)');
  const x0 = caixaDoFuncionario_(req.funcionarioId, req.pin);
  if (!x0.aberto) throw new Error('Abra o seu caixa antes de lançar gastos.');
  const fotos = (Array.isArray(req.fotos) ? req.fotos : []).filter(Boolean).slice(0, 5);
  const agora = Date.now();
  const urls = fotos.map((foto, i) => pastaComprovantes_().createFile(Utilities.newBlob(Utilities.base64Decode(base64DeDataUrl(foto)), 'image/jpeg',
    formatar(agora, 'yyyy-MM-dd_HH-mm') + '_' + x0.f.nome + '_' + cat + (fotos.length > 1 ? '_' + (i + 1) : '') + '.jpg')).getUrl());
  return comTrava(() => {
    const x = caixaDoFuncionario_(req.funcionarioId, req.pin);
    if (!x.aberto) throw new Error('Abra o seu caixa antes de lançar gastos.');
    const id = proximoId('GastosLancados');
    aba('GastosLancados').appendRow([id, x.aberto.id, x.f.id, x.f.nome, formatar(agora, 'dd/MM/yyyy HH:mm'), agora, cat, valor, req.forma, desc, urls.join('\n'), 'Lançado']);
    return { gasto: { id: id, categoria: cat, valor: valor, forma: req.forma, descricao: desc, comprovante: urls.join('\n'), data: formatar(agora, 'dd/MM/yyyy HH:mm'), momento: agora, fotos: urls.length } };
  });
}
function caixaGastoExcluir(req) {
  return comTrava(() => {
    const x = caixaDoFuncionario_(req.funcionarioId, req.pin);
    if (!x.aberto) throw new Error('Não há caixa aberto');
    const linha = linhaDoId('GastosLancados', req.id);
    if (linha < 0) throw new Error('Gasto não encontrado');
    const sh = aba('GastosLancados'), g = lerLancado_(sh.getRange(linha, 1, 1, CABECALHOS.GastosLancados.length).getValues()[0]);
    if (g.caixaId !== x.aberto.id || g.status !== 'Lançado') throw new Error('Este gasto não pertence ao seu caixa aberto');
    sh.getRange(linha, 12).setValue('Excluído ' + formatar(Date.now(), 'dd/MM/yyyy HH:mm'));
    return { gasto: g };
  });
}
/** Resumo do caixa aberto (para a barra do PDV e o fechamento). */
function resumoCaixaAberto_(c) {
  const g = gastosLancados_(c.id), op = pdvEmOperacao_(), pdv = op ? (totaisPdvDoCaixa_(c.id) || { qtd: 0, total: 0, dinheiro: 0 }) : null;
  const gDin = moedaNum_(g.filter(x => x.forma === 'Dinheiro').reduce((s, x) => s + x.valor, 0));
  return { vendasQtd: null, vendasTotal: null, gastosQtd: g.length, gastosTotal: moedaNum_(g.reduce((s, x) => s + x.valor, 0)),
    gastosDinheiro: gDin };
}

function caixaFechar(req) {
  const valor = valorDinheiro_(req.valor);
  const usarLancados = req.usarLancados === true;
  const gastos = usarLancados ? [] : validarGastos_(req.gastos);
  if (req.vendasMaquininha === undefined || req.vendasMaquininha === null || req.vendasMaquininha === '') throw new Error('Informe o valor recebido na maquininha');
  if (req.vendasDinheiro === undefined || req.vendasDinheiro === null || req.vendasDinheiro === '') throw new Error('Informe o valor recebido em dinheiro');
  const temSeparado = ['recebidoPix', 'recebidoDebito', 'recebidoCredito'].some(k => req[k] !== undefined && req[k] !== null && req[k] !== '');
  const pix = temSeparado ? valorDinheiro_(req.recebidoPix || 0) : 0, deb = temSeparado ? valorDinheiro_(req.recebidoDebito || 0) : 0, cred = temSeparado ? valorDinheiro_(req.recebidoCredito || 0) : 0;
  const maquininha = temSeparado ? moedaNum_(pix + deb + cred) : valorDinheiro_(req.vendasMaquininha), dinheiro = valorDinheiro_(req.vendasDinheiro);
  const x0 = caixaDoFuncionario_(req.funcionarioId, req.pin);
  if (!x0.aberto) throw new Error('Não há caixa aberto para este funcionário');
  // Recebimentos vêm das vendas do PDV; se forem alterados, a justificativa é obrigatória
  const pdv = totaisPdvDoCaixa_(x0.aberto.id) || { total: 0, dinheiro: 0, pix: 0, debito: 0, credito: 0 };
  const justRec = texto_(req.justificativaRecebimentos, 500);
  const dif_ = (a, b) => Math.abs(moedaNum_(a) - moedaNum_(b)) > 0.009;
  const alterado = temSeparado ? (dif_(pix, pdv.pix) || dif_(deb, pdv.debito) || dif_(cred, pdv.credito) || dif_(dinheiro, pdv.dinheiro))
    : (dif_(maquininha, pdv.pix + pdv.debito + pdv.credito) || dif_(dinheiro, pdv.dinheiro));
  // o funcionário informa as vendas sem ver o PDV; a comparação aparece só para o administrador
  const obs = texto_(req.obs, 500);
  if (!usarLancados && valor < x0.aberto.valorAbertura && obs.length < 5) {
    throw new Error('O valor de fechamento é menor que o de abertura. Escreva a justificativa.');
  }
  if (usarLancados) {
    // gastos já lançados (fotos já estão no Drive) + categorias marcadas como "não gastei"
    const lanc = gastosLancados_(x0.aberto.id), nao = (Array.isArray(req.naoGasto) ? req.naoGasto : []).map(String);
    CATEGORIAS_GASTO.forEach(cat => {
      if (!lanc.some(g => g.categoria === cat) && nao.indexOf(cat) < 0) throw new Error('Lance o gasto ou marque "Não gastei" em: ' + cat);
    });
    lanc.forEach(g => gastos.push({ categoria: g.categoria, gasto: true, valor: g.valor, descricao: g.descricao, forma: g.forma, url: g.comprovante, fotos: [], lancadoId: g.id }));
    CATEGORIAS_GASTO.forEach(cat => { if (!lanc.some(g => g.categoria === cat)) gastos.push({ categoria: cat, gasto: false, valor: 0, descricao: '', fotos: [], forma: '' }); });
  }
  // Fotos dos comprovantes vão para o Drive antes de travar a planilha
  const agora = Date.now();
  gastos.forEach(g => {
    if (g.url !== undefined) return;
    const urls = (g.fotos || []).map((foto, i) => {
      const bytes = Utilities.base64Decode(base64DeDataUrl(foto));
      return pastaComprovantes_().createFile(Utilities.newBlob(bytes, 'image/jpeg',
        formatar(agora, 'yyyy-MM-dd_HH-mm') + '_' + x0.f.nome + '_' + g.categoria + (g.fotos.length > 1 ? '_' + (i + 1) : '') + '.jpg')).getUrl();
    });
    g.url = urls.join('\n');   // várias fotos: um link por linha na célula
  });
  const total = Math.round(gastos.reduce((s, g) => s + g.valor, 0) * 100) / 100;
  const emDinheiro = Math.round(gastos.filter(g => g.forma === 'Dinheiro').reduce((s, g) => s + g.valor, 0) * 100) / 100;
  const noCartao = Math.round(gastos.filter(g => g.forma === 'Cartão').reduce((s, g) => s + g.valor, 0) * 100) / 100;
  const devDin = devolucoesDinheiroCaixa_(x0.aberto.id);
  if (usarLancados && valor < moedaNum_(x0.aberto.valorAbertura + dinheiro - emDinheiro - devDin) - 0.004 && obs.length < 5) {
    throw new Error('Está faltando dinheiro na gaveta em relação ao esperado. Escreva a justificativa.');
  }
  return comTrava(() => {
    const x = caixaDoFuncionario_(req.funcionarioId, req.pin);
    if (!x.aberto) throw new Error('Não há caixa aberto para este funcionário');
    atualizarLinha('Caixa', x.aberto.id, { 7: formatar(agora, 'dd/MM/yyyy HH:mm'), 8: valor, 9: obs, 10: 'Fechado', 12: agora,
      18: maquininha, 19: dinheiro, 20: total, 21: emDinheiro, 22: noCartao,
      23: temSeparado ? pix : '', 24: temSeparado ? deb : '', 25: temSeparado ? cred : '',
      26: pdv.total, 27: pdv.dinheiro, 28: pdv.pix, 29: pdv.debito, 30: pdv.credito, 31: justRec });
    const quando = formatar(agora, 'dd/MM/yyyy HH:mm');
    const linhasGastos = gastos.map(g => [x.aberto.id, quando, x.f.nome, g.categoria, g.gasto ? 'Gasto' : 'Não gasto',
      g.gasto ? g.valor : '', g.descricao, g.url || '', g.forma || '']);
    const sh = aba('CaixaGastos');
    sh.getRange(sh.getLastRow() + 1, 1, linhasGastos.length, linhasGastos[0].length).setValues(linhasGastos);
    marcarLancadosFechados_(x.aberto.id);
    return { entregas: resumoEntregas_(dia_(agora)), pendentesMotoboys: pendentesMotoboys_(), id: x.aberto.id, gastos: gastos.map(g => ({ categoria: g.categoria, gasto: g.gasto, valor: g.valor, forma: g.forma, descricao: g.descricao })), abertura: x.aberto.abertura, funcionario: x.f.nome, valorAbertura: x.aberto.valorAbertura, valorFechamento: valor,
      diferenca: Math.round((valor - x.aberto.valorAbertura) * 100) / 100, momento: agora,
      totalGastos: total, gastosDinheiro: emDinheiro, gastosCartao: noCartao, vendasMaquininha: maquininha, vendasDinheiro: dinheiro,
      recebidoPix: pix, recebidoDebito: deb, recebidoCredito: cred, _pdv: pdv, _alterado: alterado,
      // só diz ao funcionário SE bateu e onde (sem valores do PDV)
      divergencias: (pdvEmOperacao_() && alterado ? [{ tipo: 'vendas', valor: moedaNum_(maquininha + dinheiro - pdv.total) }] : [])
        .concat(usarLancados && Math.abs(valor - moedaNum_(x.aberto.valorAbertura + dinheiro - emDinheiro - devDin)) > 0.004 ? [{ tipo: 'gaveta', valor: moedaNum_(valor - (x.aberto.valorAbertura + dinheiro - emDinheiro - devDin)) }] : []),
      devolucoesDinheiro: devDin };
  });
}

function marcarLancadosFechados_(caixaId) {
  const sh = aba('GastosLancados'), dados = linhas('GastosLancados');
  dados.forEach((l, i) => { if (Number(l[1]) === Number(caixaId) && String(l[11]) === 'Lançado') sh.getRange(i + 2, 12).setValue('No fechamento'); });
}

/** Administrador corrige os valores de abertura e/ou fechamento (motivo obrigatório, tudo fica registrado). */
function caixaCorrigir(req) {
  const motivo = validarMotivo(req.motivo);
  return comTrava(() => {
    const linha = linhaDoId('Caixa', req.id);
    if (linha < 0) throw new Error('Caixa não encontrado');
    const sh = aba('Caixa');
    const c = lerCaixa_(sh.getRange(linha, 1, 1, CABECALHOS.Caixa.length).getValues()[0]);
    const mudancas = [];
    if (req.valorAbertura !== undefined && req.valorAbertura !== null && req.valorAbertura !== '') {
      const v = valorDinheiro_(req.valorAbertura);
      if (v !== c.valorAbertura) { sh.getRange(linha, 5).setValue(v); mudancas.push('abertura ' + moedaTxt_(c.valorAbertura) + ' → ' + moedaTxt_(v)); }
    }
    if (req.valorFechamento !== undefined && req.valorFechamento !== null && req.valorFechamento !== '') {
      if (c.status !== 'Fechado') throw new Error('Este caixa ainda está aberto: só o valor de abertura pode ser corrigido');
      const v = valorDinheiro_(req.valorFechamento);
      if (v !== c.valorFechamento) { sh.getRange(linha, 8).setValue(v); mudancas.push('fechamento ' + moedaTxt_(c.valorFechamento) + ' → ' + moedaTxt_(v)); }
    }
    if (!mudancas.length) throw new Error('Nenhum valor foi alterado');
    const registro = formatar(Date.now(), 'dd/MM/yyyy HH:mm') + ': ' + mudancas.join('; ') + ' (motivo: ' + motivo + ')';
    sh.getRange(linha, 17).setValue(c.correcoes ? c.correcoes + '\n' + registro : registro);
    aba(ABA_HIST).appendRow([formatar(Date.now(), 'dd/MM/yyyy HH:mm:ss'), 'Correção de caixa', 'Caixa ' + c.id, c.funcionario,
      c.abertura, '', motivo, mudancas.join('; ')]);
    return {};
  });
}

/** Administrador confere (faz o check) do caixa fechado, informando o valor contado. */
function caixaConferir(req) {
  const valor = valorDinheiro_(req.valorConferido);
  return comTrava(() => {
    const linha = linhaDoId('Caixa', req.id);
    if (linha < 0) throw new Error('Caixa não encontrado');
    const sh = aba('Caixa');
    const c = lerCaixa_(sh.getRange(linha, 1, 1, CABECALHOS.Caixa.length).getValues()[0]);
    if (c.status !== 'Fechado') throw new Error('Só é possível conferir um caixa já fechado');
    const obs = texto_(req.obs, 500);
    if (valor !== c.valorFechamento && obs.length < 5) {
      throw new Error('O valor conferido é diferente do fechamento. Escreva uma observação.');
    }
    sh.getRange(linha, 13, 1, 4).setValues([['Sim', valor, formatar(Date.now(), 'dd/MM/yyyy HH:mm'), obs]]);
    return { diferenca: Math.round((valor - c.valorFechamento) * 100) / 100 };
  });
}

/** Administrador fecha um caixa que ficou aberto. */
function caixaFecharAdmin(req) {
  const valor = valorDinheiro_(req.valor);
  return comTrava(() => {
    const linha = linhaDoId('Caixa', req.id);
    if (linha < 0) throw new Error('Caixa não encontrado');
    const sh = aba('Caixa');
    const c = lerCaixa_(sh.getRange(linha, 1, 1, CABECALHOS.Caixa.length).getValues()[0]);
    if (c.status !== 'Aberto') throw new Error('Este caixa já está fechado');
    const obs = texto_(req.obs, 450);
    if (valor < c.valorAbertura && obs.length < 5) {
      throw new Error('O valor de fechamento é menor que o de abertura. Escreva a justificativa.');
    }
    const agora = Date.now();
    const texto = '[Fechado pelo administrador]' + (obs ? ' ' + obs : '');
    sh.getRange(linha, 7, 1, 6).setValues([[formatar(agora, 'dd/MM/yyyy HH:mm'), valor, texto, 'Fechado', c.aberturaMs, agora]]);
    const lanc = gastosLancados_(c.id);
    if (lanc.length) {
      const quando = formatar(agora, 'dd/MM/yyyy HH:mm'), shG = aba('CaixaGastos');
      const rows = lanc.map(g => [c.id, quando, c.funcionario, g.categoria, 'Gasto', g.valor, g.descricao, g.comprovante, g.forma]);
      shG.getRange(shG.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
      const tot = moedaNum_(lanc.reduce((s2, g) => s2 + g.valor, 0)), din = moedaNum_(lanc.filter(g => g.forma === 'Dinheiro').reduce((s2, g) => s2 + g.valor, 0));
      sh.getRange(linha, 20, 1, 3).setValues([[tot, din, moedaNum_(tot - din)]]);
      marcarLancadosFechados_(c.id);
    }
    aba(ABA_HIST).appendRow([formatar(agora, 'dd/MM/yyyy HH:mm:ss'), 'Fechamento de caixa pelo administrador', 'Caixa ' + c.id,
      c.funcionario, c.abertura, '', obs || '(sem observação)', 'Abertura ' + moedaTxt_(c.valorAbertura) + ' → fechamento ' + moedaTxt_(valor)]);
    return { diferenca: Math.round((valor - c.valorAbertura) * 100) / 100 };
  });
}

/** Administrador exclui um caixa (motivo obrigatório). Os dados completos ficam guardados na aba CaixaExcluidos. */
function caixaExcluir(req) {
  const motivo = validarMotivo(req.motivo);
  return comTrava(() => {
    const linha = linhaDoId('Caixa', req.id);
    if (linha < 0) throw new Error('Caixa não encontrado');
    const sh = aba('Caixa');
    const bruto = sh.getRange(linha, 1, 1, CABECALHOS.Caixa.length).getValues()[0];
    const c = lerCaixa_(bruto);
    const shG = aba('CaixaGastos'), gastos = linhas('CaixaGastos');
    const linhasGastos = [];
    gastos.forEach((l, i) => { if (Number(l[0]) === c.id) linhasGastos.push({ n: i + 2, dados: l }); });
    const agora = Date.now();
    const copia = JSON.stringify({ caixa: bruto, gastos: linhasGastos.map(g => g.dados) });
    aba('CaixaExcluidos').appendRow([formatar(agora, 'dd/MM/yyyy HH:mm:ss'), c.id, c.funcionario, c.abertura + ' — ' + moedaTxt_(c.valorAbertura),
      c.fechamento ? c.fechamento + ' — ' + moedaTxt_(c.valorFechamento) : '(aberto)', motivo, copia.slice(0, 49000)]);
    aba(ABA_HIST).appendRow([formatar(agora, 'dd/MM/yyyy HH:mm:ss'), 'Exclusão de caixa', 'Caixa ' + c.id, c.funcionario, c.abertura, '', motivo,
      'Abertura ' + moedaTxt_(c.valorAbertura) + (c.fechamento ? ' • fechamento ' + c.fechamento + ' ' + moedaTxt_(c.valorFechamento) : ' • estava aberto') + ' • ' + linhasGastos.length + ' linha(s) de gastos']);
    for (let i = linhasGastos.length - 1; i >= 0; i--) shG.deleteRow(linhasGastos[i].n);
    sh.deleteRow(linha);
    return { id: c.id };
  });
}

function moedaTxt_(v) { return 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ','); }

function caixaHistorico(req) {
  const inicio = Number(req.inicio) || 0, fim = Number(req.fim) || Date.now(), fid = Number(req.funcionarioId) || 0;
  const gastosPorCaixa = {};
  linhas('CaixaGastos').forEach(l => {
    const id = Number(l[0]);
    if (!id) return;
    (gastosPorCaixa[id] = gastosPorCaixa[id] || []).push({ categoria: String(l[3]), gasto: String(l[4]) === 'Gasto',
      valor: numeroOuVazio(l[5]), descricao: String(l[6] || ''), comprovante: String(l[7] || ''), forma: String(l[8] || '') });
  });
  return { caixas: linhas('Caixa').filter(l => l[0] !== '').map(lerCaixa_)
    .filter(c => c.aberturaMs >= inicio && c.aberturaMs <= fim && (!fid || c.funcionarioId === fid))
    .map(c => { c.gastos = gastosPorCaixa[c.id] || (c.status === 'Aberto' ? gastosLancados_(c.id).map(g => ({ categoria: g.categoria, gasto: true, valor: g.valor, descricao: g.descricao, comprovante: g.comprovante, forma: g.forma })) : []); return c; })
    .sort((a, b) => b.aberturaMs - a.aberturaMs) };
}

// ------------------------------------------------------------------ Equipamentos e manutenção

function listarEquipamentos(apenasAtivos) {
  return linhas('Equipamentos').filter(l => l[0] !== '' && l[1] !== '')
    .map(l => ({ id: Number(l[0]), equipamento: String(l[1]), setor: String(l[2] || ''), ativo: simNao(l[3]) }))
    .filter(e => !apenasAtivos || e.ativo)
    .sort((a, b) => a.equipamento.localeCompare(b.equipamento, 'pt-BR'));
}

function salvarEquipamento(req) {
  const e = req.equipamento || {};
  const nome = texto_(e.equipamento, 120);
  if (!nome) throw new Error('Informe o nome do equipamento');
  return comTrava(() => {
    if (e.id) {
      atualizarLinha('Equipamentos', e.id, { 2: nome, 3: texto_(e.setor, 60), 4: e.ativo === false ? 'Não' : 'Sim' });
      return { id: Number(e.id) };
    }
    const id = proximoId('Equipamentos');
    aba('Equipamentos').appendRow([id, nome, texto_(e.setor, 60), 'Sim', formatar(Date.now(), 'dd/MM/yyyy HH:mm')]);
    return { id: id };
  });
}

function pastaManutencao_() {
  const id = lerConfig('pasta_manutencao', '');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* recria */ } }
  const pasta = DriveApp.createFolder('FRANGOLOVE - Manutenção');
  gravarConfig('pasta_manutencao', pasta.getId());
  return pasta;
}

function informarProblema(req) {
  const eq = listarEquipamentos(true).find(e => e.id === Number(req.equipamentoId));
  if (!eq) throw new Error('Escolha o equipamento');
  const problema = texto_(req.problema, 1000);
  if (problema.length < 3) throw new Error('Descreva o problema');
  const agora = Date.now();
  let url = '';
  if (req.foto) {
    const bytes = Utilities.base64Decode(base64DeDataUrl(req.foto));
    url = pastaManutencao_().createFile(Utilities.newBlob(bytes, 'image/jpeg',
      formatar(agora, 'yyyy-MM-dd_HH-mm') + '_' + eq.equipamento + '.jpg')).getUrl();
  }
  return comTrava(() => {
    const id = proximoId('Manutencoes');
    aba('Manutencoes').appendRow([id, formatar(agora, 'dd/MM/yyyy HH:mm'), eq.id, eq.equipamento, problema, url,
      texto_(req.informadoPor, 80), agora]);
    return { id: id, equipamento: eq.equipamento, setor: eq.setor, problema: problema, foto: url, momento: agora };
  });
}

function manutencaoHistorico(req) {
  const eid = Number(req.equipamentoId) || 0;
  return { ocorrencias: linhas('Manutencoes').filter(l => l[0] !== '').map(l => ({
    id: Number(l[0]), quando: txtMs_(l[1], l[7], 'dd/MM/yyyy HH:mm'), equipamentoId: Number(l[2]), equipamento: String(l[3]),
    problema: String(l[4]), foto: String(l[5] || ''), informadoPor: String(l[6] || ''), momento: Number(l[7]) || 0,
  })).filter(o => !eid || o.equipamentoId === eid).sort((a, b) => b.momento - a.momento) };
}

// ------------------------------------------------------------------ Escala mensal

function hora_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, fusoPlanilha_(), 'HH:mm');
  const s = String(v || '').trim();
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '';
}
function diaTexto_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, FUSO, 'yyyy-MM-dd');
  return String(v || '').slice(0, 10);
}

function lerEscalas_(funcionarioId) {
  return linhas('Escalas').filter(l => Number(l[0]) === Number(funcionarioId)).map(l => ({
    dia: diaTexto_(l[2]), e1: hora_(l[3]), s1: hora_(l[4]), e2: hora_(l[5]), s2: hora_(l[6]), int: Number(l[7]) || 0,
  })).sort((a, b) => a.dia.localeCompare(b.dia));
}

function escalaMes(req) {
  const mes = String(req.mes || '');
  if (!/^\d{4}-\d{2}$/.test(mes)) throw new Error('Mês inválido');
  return { dias: lerEscalas_(req.funcionarioId).filter(d => d.dia.slice(0, 7) === mes) };
}

/** Substitui a escala do funcionário no mês informado. */
function salvarEscala(req) {
  const mes = String(req.mes || '');
  if (!/^\d{4}-\d{2}$/.test(mes)) throw new Error('Mês inválido');
  const f = listarFuncionarios().find(x => x.id === Number(req.funcionarioId));
  if (!f) throw new Error('Funcionário não encontrado');
  const horaOk = h => !h || /^\d{2}:\d{2}$/.test(h);
  const dias = (req.dias || []).map(d => ({ dia: String(d.dia), e1: hora_(d.e1), s1: hora_(d.s1), e2: hora_(d.e2), s2: hora_(d.s2), int: Math.round(Number(d.int) || 0) }));
  dias.forEach(d => {
    if (d.dia.slice(0, 7) !== mes) throw new Error('Dia fora do mês: ' + d.dia);
    if (!d.e1 || !d.s1) throw new Error('Informe entrada e saída do dia ' + d.dia.slice(8) + '/' + d.dia.slice(5, 7));
    if ((d.e2 && !d.s2) || (!d.e2 && d.s2)) throw new Error('Complete o 2º período do dia ' + d.dia.slice(8) + '/' + d.dia.slice(5, 7));
    if (![d.e1, d.s1, d.e2, d.s2].every(horaOk)) throw new Error('Horário inválido no dia ' + d.dia);
    if (d.int < 0 || d.int > 600) throw new Error('Intervalo inválido no dia ' + d.dia);
  });
  return comTrava(() => {
    const sh = aba('Escalas');
    const dados = linhas('Escalas');
    for (let i = dados.length - 1; i >= 0; i--) {
      if (Number(dados[i][0]) === f.id && diaTexto_(dados[i][2]).slice(0, 7) === mes) sh.deleteRow(i + 2);
    }
    if (dias.length) {
      const novas = dias.map(d => [f.id, f.nome, d.dia, d.e1, d.s1, d.e2, d.s2, d.int || 0]);
      sh.getRange(sh.getLastRow() + 1, 1, novas.length, 8).setValues(novas);
    }
    return { dias: dias.length };
  });
}

// ------------------------------------------------------------------ Login do app

/**
 * Token de sessão: "T1.<tipo>.<id>.<assinatura>". A assinatura usa o PIN atual,
 * então trocar o PIN (ou a senha do administrador) desconecta quem estava logado.
 */
function assinarToken_(tipo, id, pin) {
  const bytes = Utilities.computeHmacSha256Signature('login:' + tipo + ':' + id + ':' + pin, segredoComprovante());
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '').slice(0, 32);
}
function tokenPara_(tipo, id, pin) { return 'T1.' + tipo + '.' + id + '.' + assinarToken_(tipo, id, pin); }
function tokenValido_(token, tipo, id, pin) {
  const t = String(token || '');
  return t.indexOf('T1.') === 0 && t === tokenPara_(tipo, id, pin);
}
/** Aceita o PIN digitado ou o token do funcionário logado; devolve o PIN real. */
function pinReal_(v) {
  const t = String(v || '');
  const m = t.match(/^T1\.([FG])\.(\d+)\./);
  if (!m) return t;
  const f = listarFuncionarios().find(x => x.ativo && x.id === Number(m[2]) && (m[1] === 'F' || x.admin));
  if (!f || !tokenValido_(t, m[1], f.id, f.pin)) throw new Error('Sessão expirada. Saia e entre novamente com seu código.');
  return f.pin;
}

/** Entrada no app: senha do administrador ou código (PIN) do funcionário. */
function entrar(req) {
  const pin = String(req.pin || '').trim();
  if (req.token) {   // confere se a sessão salva ainda vale
    const t = String(req.token);
    if (/^T1\.A\./.test(t)) {
      if (!tokenValido_(t, 'A', 0, lerConfig('admin_pin', ADMIN_PIN_PADRAO))) throw new Error('Sessão expirada');
      return { papel: 'admin', nome: 'Administrador', id: 0, token: t };
    }
    const real = pinReal_(t), f = listarFuncionarios().find(x => x.ativo && x.pin === real);
    if (/^T1\.F\./.test(t) && f.admin) throw new Error('Sessão expirada');   // virou administrador: entra de novo
    if (/^T1\.G\./.test(t)) return { papel: 'admin', id: f.id, nome: f.nome, cargo: f.cargo, token: t };
    return { papel: 'funcionario', id: f.id, nome: f.nome, cargo: f.cargo, token: t };
  }
  if (!/^\d{1,11}$/.test(pin)) throw new Error('Digite o código de entrada');
  if (bloqueado('falhas_login', MAX_FALHAS_ADMIN)) throw new Error('Muitas tentativas erradas neste aparelho. Aguarde 10 minutos.');
  const admin = lerConfig('admin_pin', ADMIN_PIN_PADRAO);
  if (pin === admin) { limparFalhas_('falhas_login'); return { papel: 'admin', nome: 'Administrador', id: 0, token: tokenPara_('A', 0, admin), adminPadrao: admin === ADMIN_PIN_PADRAO }; }
  const f = listarFuncionarios().find(x => x.ativo && x.pin === pin);
  if (!f) { contarFalha('falhas_login', MAX_FALHAS_ADMIN); throw new Error('Código de entrada não encontrado'); }
  limparFalhas_('falhas_login');
  if (f.admin) return { papel: 'admin', id: f.id, nome: f.nome, cargo: f.cargo, token: tokenPara_('G', f.id, f.pin) };
  return { papel: 'funcionario', id: f.id, nome: f.nome, cargo: f.cargo, token: tokenPara_('F', f.id, f.pin) };
}

/** Funcionário ativo marcado como administrador: aceita o token dele (ou o próprio código). */
function adminFuncionario_(v) {
  const t = String(v || '');
  if (!t) return null;
  const m = t.match(/^T1\.G\.(\d+)\./);
  const lista = listarFuncionarios().filter(x => x.ativo && x.admin);
  if (m) { const f = lista.find(x => x.id === Number(m[1])); return f && tokenValido_(t, 'G', f.id, f.pin) ? f : null; }
  return lista.find(x => x.pin === t) || null;
}

// ------------------------------------------------------------------ Atualização automática
// Na planilha fica só o "carregador" (Carregador.gs). Ele busca ESTE arquivo no GitHub,
// guarda uma cópia e roda. Assim, toda mudança publicada no GitHub chega sozinha em poucos minutos.
const INFO_CARREGADOR = (typeof CARREGADOR !== 'undefined' && CARREGADOR) || null;
/** Com uso contínuo a cópia em cache não vencia: a cada 5 minutos pede ao carregador para buscar de novo. */
function renovarCodigo_() {
  if (!INFO_CARREGADOR) return;
  try {
    const c = CacheService.getScriptCache(), agora = Date.now(), visto = Number(c.get('cod_renovado') || 0);
    if (!visto) { c.put('cod_renovado', String(agora), 21600); return; }
    if (agora - visto > 5 * 60 * 1000) { INFO_CARREGADOR.limpar(); c.put('cod_renovado', String(agora), 21600); }
  } catch (e) { /* segue com a cópia atual */ }
}
function atualizarDoGithub() {
  if (!INFO_CARREGADOR) throw new Error('A planilha ainda não usa o carregador automático (Carregador.gs).');
  INFO_CARREGADOR.limpar();
  return { atualizado: true, mensagem: 'Pronto! Na próxima ação o app já usa o código mais novo do GitHub.' };
}
function statusAtualizacao_() {
  return { ligada: !!INFO_CARREGADOR, versao: VERSAO_CODIGO,
    verificada: INFO_CARREGADOR ? INFO_CARREGADOR.carregadoEm : '', ultima: INFO_CARREGADOR ? INFO_CARREGADOR.origem : '',
    erro: INFO_CARREGADOR ? INFO_CARREGADOR.erro || '' : 'Cole o Carregador.gs no Apps Script para ligar.' };
}

// ------------------------------------------------------------------ Estoque → Lista de compras
const numTxt_ = n => String(Math.round(n * 100) / 100).replace('.', ',');
/**
 * Itens em RISCO ou FALTA vão sozinhos para a Lista de Compras, com a quantidade sugerida
 * para voltar ao estoque NORMAL (normal − quantidade contada). Se o item já está pendente na
 * lista, só atualiza a quantidade sugerida (não duplica).
 */
function comprasDoChecklist_(resultado, quem, agora) {
  const precisam = resultado.filter(x => x.situacao === 'Risco' || x.situacao === 'Falta');
  if (!precisam.length) return [];
  const sh = aba('Compras');
  const pendentes = {};
  linhas('Compras').forEach((l, i) => { if (String(l[4]) !== 'Comprado' && l[1] !== '') pendentes[String(l[1]).trim().toLowerCase()] = { linha: i + 2, obs: String(l[3] || '') }; });
  let proximo = proximoId('Compras');
  const quando = formatar(agora, 'dd/MM/yyyy HH:mm');
  return precisam.map(x => {
    const tem = x.situacao === 'Falta' ? 0 : (Number(x.quantidade) || 0);
    const alvo = x.normal !== null && x.normal !== undefined ? Number(x.normal) : (x.maximo || 0);
    const sugerido = Math.max(alvo - tem, 0) || 1;
    const qtd = numTxt_(sugerido) + ' ' + (x.unidade || 'un');
    const obs = 'Estoque: ' + (x.situacao === 'Falta' ? 'FALTA' : 'risco (tem ' + numTxt_(tem) + ' ' + (x.unidade || 'un') + ')') +
      ' • normal ' + numTxt_(alvo) + ' • check list ' + quando;
    const existente = pendentes[String(x.item).trim().toLowerCase()];
    if (existente) {
      sh.getRange(existente.linha, 3, 1, 2).setValues([[qtd, obs]]);
      return { item: x.item, quantidade: qtd, situacao: x.situacao, atualizado: true };
    }
    sh.appendRow([proximo++, x.item, qtd, obs, 'Pendente', 'Check list (' + quem + ')', quando, '']);
    return { item: x.item, quantidade: qtd, situacao: x.situacao, atualizado: false };
  });
}

// ------------------------------------------------------------------ Histórico geral (quem fez o quê e quando)

/** Descobre quem está fazendo a ação: sessão do app (token), senha do administrador ou código do funcionário. */
function quemFez_(req) {
  const tentar = v => {
    const t = String(v || '');
    if (!t) return '';
    if (/^T1\.A\./.test(t)) return 'Administrador';
    if (/^T1\.[FG]\./.test(t)) {
      try { const real = pinReal_(t); const f = listarFuncionarios().find(x => x.pin === real); return f ? f.nome : ''; } catch (e) { return ''; }
    }
    if (!/^\d{1,11}$/.test(t)) return '';
    if (t === lerConfig('admin_pin', ADMIN_PIN_PADRAO)) return 'Administrador';
    const f = listarFuncionarios().find(x => x.ativo && x.pin === t);
    return f ? f.nome : '';
  };
  return tentar(req.pin) || tentar(req.sessao) || tentar(req.admin) || texto_(req.quem || req.informadoPor, 80) || 'Não identificado';
}
const nomeFunc_ = id => { const f = listarFuncionarios().find(x => x.id === Number(id)); return f ? f.nome : 'funcionário ' + id; };
function caixaPorId_(id) {
  const l = linhaDoId('Caixa', id);
  return l < 0 ? null : lerCaixa_(aba('Caixa').getRange(l, 1, 1, CABECALHOS.Caixa.length).getValues()[0]);
}
/** Algumas ações apagam ou mudam o dado: guarda antes o que for preciso para descrever. */
function antesDaAtividade_(req) {
  try {
    switch (req.acao) {
      case 'caixaCorrigir': case 'caixaConferir': case 'caixaFecharAdmin': case 'caixaExcluir': return { caixa: caixaPorId_(req.id) };
      case 'excluirRegistro': {
        const l = linhaDoId(ABA_REG, req.id);
        return l < 0 ? {} : { reg: lerRegistro(aba(ABA_REG).getRange(l, 1, 1, CABECALHOS[ABA_REG].length).getValues()[0]) };
      }
      case 'marcarCompra': case 'excluirCompra': {
        const l = linhaDoId('Compras', req.id);
        return l < 0 ? {} : { item: String(aba('Compras').getRange(l, 1, 1, 2).getValues()[0][1]) };
      }
      default: return {};
    }
  } catch (e) { return {}; }
}
const ACOES_LOG_ = {
  entrar: (q, r) => q.token ? null : ['Acesso', 'Entrou no app', r.papel === 'admin' ? 'como administrador' : 'como funcionário'],
  baterPonto: (q, r) => r.duplicado ? null : ['Ponto', r.tipo === 'SAIDA' ? 'Bateu ponto de SAÍDA' : 'Bateu ponto de ENTRADA', r.gps ? 'com GPS' : 'sem GPS'],
  salvarFuncionario: q => ['Funcionários', (q.funcionario || {}).id ? 'Alterou o cadastro do funcionário' : 'Cadastrou funcionário',
    (q.funcionario || {}).nome + ((q.funcionario || {}).admin ? ' (administrador)' : '') + ((q.funcionario || {}).ativo === false ? ' (inativo)' : '')],
  salvarRegistro: q => ['Ponto', (q.registro || {}).id ? 'Corrigiu batida de ponto' : 'Incluiu batida de ponto manualmente',
    nomeFunc_((q.registro || {}).funcionarioId) + ' — ' + ((q.registro || {}).tipo === 'SAIDA' ? 'Saída' : 'Entrada') + ' ' + formatar(Number((q.registro || {}).momento) || Date.now(), 'dd/MM/yyyy HH:mm') + ' — motivo: ' + (q.registro || {}).motivo],
  excluirRegistro: (q, r, c) => ['Ponto', 'Excluiu batida de ponto', (c.reg ? c.reg.nome + ' — ' + descreverBatida(c.reg) + ' — ' : '') + 'motivo: ' + q.motivo],
  alterarAdmin: () => ['Configurações', 'Alterou a senha do administrador', ''],
  salvarNomeEmpresa: q => ['Configurações', 'Alterou o nome da empresa', q.nome],
  modoPdv: q => ['Vendas (PDV)', q.operacao ? 'Colocou a Nova venda EM OPERAÇÃO' : 'Colocou a Nova venda em MODO TESTE', ''],
  salvarDadosRecibo: () => ['Configurações', 'Alterou os dados do comprovante', ''],
  salvarOpcoes: q => ['Configurações', 'Alterou as opções do ponto', 'foto ' + (q.exigirFoto ? 'obrigatória' : 'opcional') + ', GPS ' + (q.exigirGps ? 'obrigatório' : 'opcional') + (q.tolerancia !== undefined ? ', tolerância ' + q.tolerancia + ' min' : '')],
  salvarEscala: (q, r) => ['Escala', 'Lançou a escala', nomeFunc_(q.funcionarioId) + ' — ' + q.mes.slice(5, 7) + '/' + q.mes.slice(0, 4) + ' — ' + r.dias + ' dia(s)'],
  marcarRotina: (q, r) => ['Tarefas', r.desfeita ? 'Desmarcou tarefa' : 'Marcou tarefa como feita', 'tarefa nº ' + q.rotinaId],
  salvarRotina: q => ['Tarefas', 'Salvou tarefa', (q.rotina || {}).tarefa],
  salvarAfazer: (q, r) => ['Tarefas', 'Finalizou o Afazer ' + r.tipo, 'formulário nº ' + r.id + ' — ' + (q.respostas || []).length + ' item(ns)'],
  salvarCompras: q => ['Lista de Compras', 'Adicionou à lista de compras', (q.itens || []).map(i => i.item + (i.quantidade ? ' (' + i.quantidade + ')' : '')).join(', ')],
  marcarCompra: (q, r, c) => ['Lista de Compras', q.comprado ? 'Marcou como comprado' : 'Desmarcou comprado', c.item || 'item nº ' + q.id],
  excluirCompra: (q, r, c) => ['Lista de Compras', 'Excluiu item da lista de compras', c.item || 'item nº ' + q.id],
  limparComprados: (q, r) => ['Lista de Compras', 'Limpou os itens comprados', r.removidos + ' item(ns)'],
  salvarEstoqueItem: q => ['Estoque', (q.item || {}).id ? 'Alterou item do estoque' : 'Cadastrou item do estoque', (q.item || {}).item],
  salvarChecklist: (q, r) => {
    const n = s => (r.resultado || []).filter(x => x.situacao === s).length;
    return ['Estoque', 'Fez o check list do estoque', 'nº ' + r.checklistId + ' — ' + n('Risco') + ' em risco, ' + n('Falta') + ' em falta' + ((r.compras || []).length ? ' — ' + r.compras.length + ' item(ns) enviados para a lista de compras' : '')];
  },
  caixaAbrir: (q, r) => ['Caixa', 'Abriu o caixa', 'valor de abertura ' + moedaTxt_(r.valor)],
  caixaGastoLancar: (q, r) => ['Caixa', 'Lançou gasto', r.gasto.categoria + (r.gasto.descricao ? ' (' + r.gasto.descricao + ')' : '') + ' — ' + moedaTxt_(r.gasto.valor) + ' no ' + r.gasto.forma.toLowerCase() + ' — ' + r.gasto.fotos + ' foto(s)'],
  caixaGastoExcluir: (q, r) => ['Caixa', 'Excluiu gasto lançado', r.gasto.categoria + ' — ' + moedaTxt_(r.gasto.valor)],
  caixaFechar: (q, r) => ['Caixa', 'Fechou o caixa', 'abertura ' + moedaTxt_(r.valorAbertura) + ' → fechamento ' + moedaTxt_(r.valorFechamento) + ' — gastos ' + moedaTxt_(r.totalGastos) +
    (r._alterado ? ' — ⚠ vendas informadas ' + moedaTxt_(r.vendasMaquininha + r.vendasDinheiro) + ' ≠ PDV ' + moedaTxt_(r._pdv.total) : (r._pdv && r._pdv.qtd ? ' — vendas conferem com o PDV' : ''))],
  caixaCorrigir: (q, r, c) => ['Caixa', 'Corrigiu valores do caixa', (c.caixa ? 'caixa de ' + c.caixa.funcionario + ' (' + c.caixa.abertura + ')' : 'caixa nº ' + q.id) + ' — motivo: ' + q.motivo],
  caixaConferir: (q, r, c) => ['Caixa', 'Conferiu o caixa (check)', (c.caixa ? 'caixa de ' + c.caixa.funcionario + ' (' + c.caixa.abertura + ')' : 'caixa nº ' + q.id) + ' — contado ' + moedaTxt_(q.valorConferido)],
  caixaFecharAdmin: (q, r, c) => ['Caixa', 'Fechou o caixa pelo administrador', (c.caixa ? 'caixa de ' + c.caixa.funcionario + ' (' + c.caixa.abertura + ')' : 'caixa nº ' + q.id) + ' — ' + moedaTxt_(q.valor)],
  caixaExcluir: (q, r, c) => ['Caixa', 'Excluiu lançamento de caixa', (c.caixa ? 'caixa de ' + c.caixa.funcionario + ' (' + c.caixa.abertura + ', ' + moedaTxt_(c.caixa.valorAbertura) + ')' : 'caixa nº ' + q.id) + ' — motivo: ' + q.motivo],
  salvarEquipamento: q => ['Manutenção', (q.equipamento || {}).id ? 'Alterou equipamento' : 'Cadastrou equipamento', (q.equipamento || {}).equipamento],
  informarProblema: (q, r) => ['Manutenção', 'Informou problema em equipamento', r.equipamento + ' — ' + r.problema],
  atualizarCodigo: () => ['Configurações', 'Atualizou a planilha pelo botão', ''],
  salvarProduto: q => ['Vendas (PDV)', (q.produto || {}).id ? 'Alterou produto' : 'Cadastrou produto', (q.produto || {}).produto + ' — ' + moedaTxt_(Number((q.produto || {}).preco) || 0)],
  excluirProduto: (q, r) => ['Vendas (PDV)', 'Excluiu produto', r.produto + ' — ' + moedaTxt_(r.preco)],
  salvarCupom: (q, r) => ['Vendas (PDV)', r.novo ? 'Criou cupom' : 'Alterou cupom', descreverCupom_(r.cupom)],
  excluirCupom: (q, r) => ['Vendas (PDV)', 'Excluiu cupom', descreverCupom_(r.cupom)],
  excluirVenda: (q, r) => ['Vendas (PDV)', 'Excluiu venda', 'pedido nº ' + r.pedidos.map(numPed_).join(', ') + ' de ' + r.dia.split('-').reverse().join('/') + ' — ' + moedaTxt_(r.total) + ' — motivo: ' + q.motivo + ' (cópia na aba VendasExcluidas)'],
  excluirVendasDia: (q, r) => ['Vendas (PDV)', 'Excluiu as vendas do dia', r.dia.split('-').reverse().join('/') + ' — ' + r.qtd + ' venda(s), ' + moedaTxt_(r.total) + ' — motivo: ' + q.motivo + ' (cópia na aba VendasExcluidas)'],
  salvarMotoboys: (q, r) => ['Delivery', 'Alterou a lista de motoboys', r.motoboys.map(m => m.nome).join(', ')],
  salvarEntrega: (q, r) => ['Delivery', 'Lançou entrega', (r.entrega.motoboy || 'sem motoboy') + ' — ' + r.entrega.bairro + ' — ' + moedaTxt_(r.entrega.taxa) + (r.entrega.status === 'Pago' ? ' — paga na hora' : ' — a pagar')],
  atribuirEntrega: (q, r) => ['Delivery', 'Definiu motoboy da entrega', (r.entrega.pedido ? 'pedido nº ' + numPed_(r.entrega.pedido) + ' — ' : '') + r.entrega.bairro + ' → ' + r.entrega.motoboy],
  excluirEntrega: (q, r) => ['Delivery', 'Excluiu entrega', r.entrega.motoboy + ' — ' + r.entrega.bairro + ' — ' + moedaTxt_(r.entrega.taxa) + ' — motivo: ' + q.motivo],
  pagarMotoboy: (q, r) => ['Delivery', 'Pagou motoboy', r.motoboy + ' — ' + r.qtd + ' entrega(s) — ' + moedaTxt_(r.total) + ' — ' + r.forma + (r.gastoId ? ' (lançado no caixa)' : ' (fora do caixa)')],
  pedidoEntregue: (q, r) => ['Vendas (PDV)', 'Entregou pedido', 'nº ' + numPed_(r.pedido) + ' — ' + r.itens],
  pedidoCancelar: (q, r) => ['Vendas (PDV)', 'Cancelou pedido pendente', 'nº ' + numPed_(r.pedido) + ' — ' + moedaTxt_(r.total) + ' — devolvido: ' + r.devolucao + ' — motivo: ' + q.motivo],
  cancelarVenda: (q, r) => ['Vendas (PDV)', 'Cancelou venda', 'pedido nº ' + numPed_(r.pedido) + ' — ' + moedaTxt_(r.total) + ' — motivo: ' + q.motivo],
};
function registrarAtividade_(req, res, contexto) {
  const desc = ACOES_LOG_[req.acao];
  if (!desc) return;
  try {
    const d = desc(req, res, contexto || {});
    if (!d) return;
    let quem = quemFez_(req);
    // ações do funcionário que dizem para quem foi (ex.: caixa) usam o nome que veio na resposta
    if (quem === 'Não identificado' && (res.funcionario || res.nome)) quem = res.funcionario || res.nome;
    const agora = Date.now();
    aba('Atividades').appendRow([formatar(agora, 'dd/MM/yyyy HH:mm'), quem, d[0], d[1], texto_(d[2], 1000), agora]);
  } catch (e) { /* o histórico nunca impede a ação */ }
}
function listarAtividades(req) {
  const inicio = Number(req.inicio) || 0, fim = Number(req.fim) || Date.now();
  const quem = String(req.quem || ''), area = String(req.area || '');
  const lista = linhas('Atividades').filter(l => l[5] !== '').map(l => ({
    data: txtMs_(l[0], l[5], 'dd/MM/yyyy HH:mm'), quem: String(l[1]), area: String(l[2]), acao: String(l[3]), detalhes: String(l[4] || ''), momento: Number(l[5]) || 0,
  })).filter(a => a.momento >= inicio && a.momento <= fim && (!quem || a.quem === quem) && (!area || a.area === area))
    .sort((a, b) => b.momento - a.momento);
  return { atividades: lista.slice(0, 1000), total: lista.length };
}

// ------------------------------------------------------------------ Resumo do dia (tela inicial)
/** Cartão "Hoje" do funcionário logado e, para o administrador, o resumo da loja + pendências. */
function resumoInicio(req) {
  const t = String(req.sessao || '');
  if (!/^T1\./.test(t)) throw new Error('Entre no app para ver o resumo');
  const agora = Date.now(), hoje = dia_(agora);
  const funcs = listarFuncionarios().filter(f => f.ativo);
  let admin = false, eu = null;
  if (/^T1\.A\./.test(t)) {
    if (!tokenValido_(t, 'A', 0, lerConfig('admin_pin', ADMIN_PIN_PADRAO))) throw new Error('Sessão expirada');
    admin = true;
  } else {
    const real = pinReal_(t);
    eu = funcs.find(f => f.pin === real) || null;
    if (!eu) throw new Error('Sessão expirada');
    admin = /^T1\.G\./.test(t) && eu.admin;
  }
  const regsHoje = todosRegistros().filter(r => dia_(r.momento) === hoje).sort((a, b) => a.momento - b.momento);
  const caixas = linhas('Caixa').map(lerCaixa_);
  const ultimoCk = checklistsAgrupados_()[0] || null;
  const riscoCk = ultimoCk ? ultimoCk.itens.filter(i => i.situacao === 'Risco' || i.situacao === 'Falta').length : 0;
  const ckHoje = !!(ultimoCk && dia_(ultimoCk.momento) === hoje);
  const saida = { hoje: hoje, agora: agora, risco: riscoCk, checklistHoje: ckHoje, ultimoChecklist: ultimoCk ? ultimoCk.quando : '' };
  try {
    const feitasHoje = new Set(linhas('RotinasFeitas').filter(l => String(l[1]) === hoje).map(l => Number(l[2])));
    saida.tarefasAbertas = listarRotinas(true).filter(t => !feitasHoje.has(t.id)).length;
  } catch (e) { saida.tarefasAbertas = 0; }
  if (eu) {
    const esc = lerEscalas_(eu.id).find(d => d.dia === hoje) || null;
    const aberto = caixas.filter(c => c.funcionarioId === eu.id && c.status === 'Aberto').sort((a, b) => b.aberturaMs - a.aberturaMs)[0];
    saida.eu = { nome: eu.nome, escala: esc,
      batidas: regsHoje.filter(r => r.funcionarioId === eu.id).map(r => ({ tipo: r.tipo, hora: formatar(r.momento, 'HH:mm') })),
      caixaAberto: aberto ? aberto.abertura : '', pedidosPendentes: pedidosPendentes_().length };
  }
  if (admin) {
    const tol = Number(lerConfig('tolerancia_min', '10')) || 0;
    const agoraMin = Number(formatar(agora, 'HH')) * 60 + Number(formatar(agora, 'mm'));
    const trabalhando = [], semPonto = [];
    funcs.forEach(f => {
      const meus = regsHoje.filter(r => r.funcionarioId === f.id);
      const ult = meus[meus.length - 1];
      if (ult && ult.tipo === 'ENTRADA') trabalhando.push({ nome: f.nome, desde: formatar(ult.momento, 'HH:mm') });
      const esc = lerEscalas_(f.id).find(d => d.dia === hoje);
      if (esc && esc.e1 && !meus.length) {
        const [h, m] = esc.e1.split(':').map(Number);
        if (agoraMin > h * 60 + m + tol) semPonto.push({ nome: f.nome, entrada: esc.e1 });
      }
    });
    const limiteManut = agora - 48 * 3600 * 1000;
    saida.loja = {
      trabalhando: trabalhando, semPonto: semPonto,
      caixasAbertos: caixas.filter(c => c.status === 'Aberto').map(c => ({ funcionario: c.funcionario, abertura: c.abertura })),
      caixasSemConferir: caixas.filter(c => c.status === 'Fechado' && !c.conferido).length,
      problemas: linhas('Manutencoes').filter(l => Number(l[7]) >= limiteManut).length,
      compras: linhas('Compras').filter(l => l[1] !== '' && String(l[4]) !== 'Comprado').length,
      pedidosPendentes: pedidosPendentes_().length,
      motoboysPendente: (() => { const p = pendentesMotoboys_(); return { qtd: p.qtd, total: p.total }; })(),
    };
  }
  return saida;
}

// ------------------------------------------------------------------ PDV (ponto de venda)
// Pedido não fiscal: a nota fiscal continua no sistema de nota da loja. Aqui ficam pedidos, pagamentos e troco.
const FORMAS_PDV = ['Dinheiro', 'Pix', 'Débito', 'Crédito'];
// Cardápio Frango Love (transcrito das artes "Pratos executivos" e "Balde de frango / Barcas / Molhos / Porções").
// Entra uma única vez, quando a aba Produtos ainda está vazia. Depois, edite pelo app (Admin → Vendas (PDV) → Produtos).
const CARDAPIO_INICIAL = [
  ['Pratos executivos', [['Kids Love (prato infantil)', 29.90], ['Almôndegas', 35.90], ['Arroz à moda da casa', 35.00], ['Espaguete com almôndegas', 35.90],
    ['Love Fitness', 35.90], ['Strogonoff', 35.90], ['Panqueca', 35.90], ['Espaguete com strogonoff', 35.90], ['Filé surpresa', 35.90], ['Parmegiana', 40.00],
    ['Especial da casa', 35.90], ['Parmegiana com espaguete', 40.00], ['Filé ao molho mostarda', 35.90], ['Frango Love', 40.00]]],
  ['Baldes de frango', [['Tiras de peito individual (200g)', 30.00], ['Coxinha da asa individual (200g)', 30.00], ['Pelinha de frango (balde grande)', 35.00],
    ['Coxinha da asa — pequeno', 49.90], ['Coxinha da asa — médio', 69.90], ['Coxinha da asa — grande', 99.90],
    ['Tiras de peito — pequeno', 49.90], ['Tiras de peito — médio', 69.90], ['Tiras de peito — grande', 99.90]]],
  ['Barcas', [['Batata rústica recheada', 40.00], ['Batata com tiras', 65.00], ['Batata frita simples — pequena (200g)', 19.90], ['Batata frita simples — grande (800g)', 45.00],
    ['Batata frita c/ bacon e cheddar — pequena (200g)', 29.90], ['Batata frita c/ bacon e cheddar — grande (800g)', 55.00]]],
  ['Aperitivo', [['Frango a passarinho', 40.00]]],
  ['Molhos Love (100 ml)', [['Molho verde', 7.00], ['Molho barbecue', 7.00], ['Molho Pimentalove', 7.00], ['Molho rose', 7.00]]],
  ['Porções extras', [['Arroz branco', 8.00], ['Purê de batata', 8.00], ['Salada de tomate e alface', 7.00]]],
];
function semearCardapio_() {
  if (lerConfig('produtos_semeados', '')) return;
  comTrava(() => {
    if (lerConfig('produtos_semeados', '') || linhas('Produtos').some(l => l[0] !== '')) { gravarConfig('produtos_semeados', 'Sim'); return; }
    const quando = formatar(Date.now(), 'dd/MM/yyyy HH:mm');
    let id = 0, ordem = 0;
    const novas = [];
    CARDAPIO_INICIAL.forEach(([cat, itens], k) => { ordem = (k + 1) * 100; itens.forEach(([nome, preco]) => novas.push([++id, nome, cat, preco, 'Sim', ++ordem, quando])); });
    const sh = aba('Produtos');
    sh.getRange(sh.getLastRow() + 1, 1, novas.length, 7).setValues(novas);
    gravarConfig('produtos_semeados', 'Sim');
  });
}
function listarProdutos_(apenasAtivos) {
  semearCardapio_();
  const lista = linhas('Produtos').filter(l => l[0] !== '' && l[1] !== '').map(l => ({
    id: Number(l[0]), produto: String(l[1]), categoria: String(l[2] || 'Outros'), preco: Number(l[3]) || 0, ativo: simNao(l[4]), ordem: Number(l[5]) || 0,
  }));
  // categorias na ordem do cardápio (menor "ordem" de cada categoria), produtos pela ordem
  const ordemCat = {};
  lista.forEach(p => { ordemCat[p.categoria] = Math.min(ordemCat[p.categoria] === undefined ? Infinity : ordemCat[p.categoria], p.ordem || 99999); });
  return lista.filter(p => !apenasAtivos || p.ativo)
    .sort((a, b) => (ordemCat[a.categoria] - ordemCat[b.categoria]) || a.categoria.localeCompare(b.categoria, 'pt-BR') || a.ordem - b.ordem || a.produto.localeCompare(b.produto, 'pt-BR'));
}
function salvarProduto(req) {
  const p = req.produto || {};
  const nome = texto_(p.produto, 80), cat = texto_(p.categoria, 40) || 'Outros', preco = Math.round(Number(p.preco) * 100) / 100;
  if (!nome) throw new Error('Informe o nome do produto');
  if (!(preco >= 0)) throw new Error('Preço inválido');
  return comTrava(() => {
    const linha = [nome, cat, preco, p.ativo === false ? 'Não' : 'Sim', Number(p.ordem) || 0];
    if (p.id) {
      const n = linhaDoId('Produtos', p.id); if (n < 0) throw new Error('Produto não encontrado');
      aba('Produtos').getRange(n, 2, 1, 5).setValues([linha]); return { id: Number(p.id) };
    }
    const id = proximoId('Produtos');
    aba('Produtos').appendRow([id].concat(linha).concat([formatar(Date.now(), 'dd/MM/yyyy HH:mm')]));
    return { id: id };
  });
}
/** Quem está vendendo: funcionário logado (token/PIN) ou o administrador. */
function vendedor_(req) {
  const t = String(req.pin || req.sessao || '');
  if (/^T1\.A\./.test(t)) { verificarAdmin(t); return { id: 0, nome: 'Administrador' }; }
  const f = funcionarioPorPin(t);
  return { id: f.id, nome: f.nome };
}
const moedaNum_ = v => Math.round((Number(v) || 0) * 100) / 100;
function lerVenda_(l) {
  let itens = [];
  try { itens = JSON.parse(String(l[24] || '[]')); } catch (e) { itens = []; }
  return { id: Number(l[0]), pedido: Number(l[1]), data: txtMs_(l[2], l[4], 'dd/MM/yyyy'), hora: txtMs_(l[3], l[4], 'HH:mm'), momento: Number(l[4]) || 0,
    funcionarioId: Number(l[5]) || 0, funcionario: String(l[6]), caixaId: Number(l[7]) || 0, tipo: String(l[8]), bairro: String(l[9] || ''),
    itensTexto: String(l[10] || ''), subtotal: moedaNum_(l[11]), desconto: moedaNum_(l[12]), taxa: moedaNum_(l[13]), total: moedaNum_(l[14]),
    dinheiro: moedaNum_(l[15]), pix: moedaNum_(l[16]), debito: moedaNum_(l[17]), credito: moedaNum_(l[18]), recebido: moedaNum_(l[19]), troco: moedaNum_(l[20]),
    status: String(l[21] || 'Concluída'), cancelamento: String(l[22] || ''), idCliente: String(l[23] || ''), itens: itens, obs: String(l[25] || ''), cupom: String(l[26] || ''),
    situacao: String(l[27] || ''), entregueEm: txtMs_(l[28] || '', 0, 'dd/MM/yyyy HH:mm'), entreguePor: String(l[29] || ''), devolucao: String(l[30] || '') };
}
function registrarVenda(req) {
  if (!pdvEmOperacao_()) throw new Error('A Nova venda está em MODO TESTE: nada é gravado. O administrador coloca em operação em Administrador → Vendas (PDV).');
  const v = req.venda || {};
  const quem = vendedor_(req);
  const itens = (v.itens || []).slice(0, 100).map(i => ({ produtoId: Number(i.produtoId) || 0, nome: texto_(i.nome, 80), preco: moedaNum_(i.preco),
    qtd: Math.max(1, Math.round(Number(i.qtd) || 1)), obs: texto_(i.obs, 120) })).filter(i => i.nome);
  if (!itens.length) throw new Error('Pedido sem itens');
  const subtotal = moedaNum_(itens.reduce((t, i) => t + i.preco * i.qtd, 0));
  // desconto só por cupom (conferido aqui de novo); venda feita sem internet vale a data da venda
  let cupom = null;
  const momentoV = v.offline && Number(v.momentoCliente) ? Number(v.momentoCliente) : Date.now();
  if (v.cupom) cupom = conferirCupom_(v.cupom, momentoV, !!v.offline);
  const desconto = cupom ? descontoDoCupom_(cupom, subtotal) : 0, taxa = moedaNum_(v.taxaEntrega);
  const total = moedaNum_(subtotal - desconto + taxa);
  const pag = {}; FORMAS_PDV.forEach(f => { pag[f] = 0; });
  (v.pagamentos || []).forEach(p => { if (FORMAS_PDV.indexOf(p.forma) >= 0) pag[p.forma] = moedaNum_(pag[p.forma] + moedaNum_(p.valor)); });
  const recebido = moedaNum_(v.recebido || pag.Dinheiro);
  const pagoSemTroco = moedaNum_(pag.Pix + pag['Débito'] + pag['Crédito']);
  if (moedaNum_(pagoSemTroco + Math.max(pag.Dinheiro, recebido)) + 0.001 < total) throw new Error('Pagamento menor que o total do pedido');
  // dinheiro que fica no caixa = total − outras formas; o resto é troco
  const dinheiroFica = Math.max(0, moedaNum_(total - pagoSemTroco));
  const troco = Math.max(0, moedaNum_(recebido - dinheiroFica));
  const idCliente = texto_(v.idCliente, 60);
  return comTrava(() => {
    const todas = linhas('Vendas');
    if (idCliente) { const ja = todas.find(l => String(l[23]) === idCliente); if (ja) { const x = lerVenda_(ja); return { venda: x, repetida: true }; } }
    const agora = Number(v.momentoCliente) && Math.abs(Date.now() - Number(v.momentoCliente)) < 3 * 86400000 && v.offline ? Number(v.momentoCliente) : Date.now();
    const pedido = proximoPedido_(todas);
    // Só vende com caixa aberto: a venda fica ligada ao caixa de quem vendeu
    if (!quem.id) throw new Error('Para vender, entre no app com o seu código de funcionário e abra o seu caixa.');
    const caixas = linhas('Caixa').map(lerCaixa_).filter(c => c.funcionarioId === quem.id);
    let cx = caixas.filter(c => c.status === 'Aberto').sort((a, b) => b.aberturaMs - a.aberturaMs)[0];
    // venda feita sem internet: vale o caixa que estava aberto na hora da venda
    if (!cx && v.offline) cx = caixas.find(c => c.aberturaMs <= agora && c.fechamentoMs && c.fechamentoMs >= agora);
    if (!cx) throw new Error('Abra o seu caixa antes de vender (em Vender, toque em Abrir caixa).');
    const caixaId = cx.id;
    const tipo = v.tipo === 'Delivery' ? 'Delivery' : 'Balcão';
    const texto = itens.map(i => i.qtd + 'x ' + i.nome + (i.obs ? ' (' + i.obs + ')' : '') + ' ' + moedaTxt_(i.preco * i.qtd)).join('; ');
    const id = proximoId('Vendas');
    aba('Vendas').appendRow([id, pedido, formatar(agora, 'dd/MM/yyyy'), formatar(agora, 'HH:mm'), agora, quem.id, quem.nome, caixaId, tipo, texto_(v.bairro, 60), texto,
      subtotal, desconto, taxa, total, dinheiroFica, pag.Pix, pag['Débito'], pag['Crédito'], recebido, troco, 'Concluída', '', idCliente, JSON.stringify(itens), texto_(v.obs, 300), cupom ? cupom.codigo : '', 'Pendente', '', '', '']);
    gravarConfig('ultimo_pedido', String(pedido));
    if (cupom) { const lc = linhaDoId('Cupons', cupom.id); if (lc > 0) { const shc = aba('Cupons'); shc.getRange(lc, 7).setValue((Number(shc.getRange(lc, 7, 1, 1).getValues()[0][0]) || 0) + 1); } }
    const venda = lerVenda_(aba('Vendas').getRange(aba('Vendas').getLastRow(), 1, 1, CABECALHOS.Vendas.length).getValues()[0]);
    if (tipo === 'Delivery') { try {
      const ent = novaEntrega_({ motoboy: v.motoboy, telefone: v.motoboyTel, bairro: v.bairro, taxa: taxa, pedido: pedido, vendaId: id, origem: 'PDV', lancadoPor: quem.nome, momento: agora });
      if (v.motoboyPago && taxa > 0) pagarEntregasNoCaixa_([{ n: linhaDoId('Entregas', ent.id), e: ent }], cx, quem, 'Dinheiro', ' (paga na hora)');
    } catch (e) { /* a venda vale mesmo assim */ } }
    return { venda: venda };
  });
}
// ---------------------------------------------------------------- Cupons de desconto
const normCupom_ = c => String(c || '').trim().toLowerCase().replace(/\s+/g, '');
function lerCupom_(l) {
  let ate = l[4];
  if (ate instanceof Date) ate = formatar(ate.getTime(), 'yyyy-MM-dd HH:mm');
  ate = String(ate || '').trim().replace('T', ' ');
  if (/^\d{4}-\d{2}-\d{2}$/.test(ate)) ate += ' 23:59';   // cupons antigos (só data): vale o dia inteiro
  return { id: Number(l[0]), codigo: String(l[1]), tipo: String(l[2]) === 'Valor' ? 'Valor' : 'Porcentagem', valor: Number(l[3]) || 0,
    validade: ate, limite: l[5] === '' || l[5] === null ? 0 : Number(l[5]) || 0, usos: Number(l[6]) || 0,
    ativo: String(l[7]) !== 'Não', criado: txtMs_(l[8] || '', 0, 'dd/MM/yyyy HH:mm'), obs: String(l[9] || '') };
}
const validadeTxt_ = v => { const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}:\d{2}))?/); return m ? m[3] + '/' + m[2] + '/' + m[1] + (m[4] ? ' às ' + m[4] : '') : String(v); };
function descreverCupom_(c) {
  return c.codigo + ' — ' + (c.tipo === 'Valor' ? moedaTxt_(c.valor) : c.valor + '%') + (c.validade ? ' — até ' + validadeTxt_(c.validade) : ' — sem validade') +
    ' — ' + (c.limite ? c.limite + ' uso(s)' : 'sem limite');
}
function salvarCupom_(req) {
  const c = req.cupom || {}, codigo = texto_(c.codigo, 40).replace(/\s+/g, '');
  if (!codigo) throw new Error('Digite o código do cupom');
  const tipo = c.tipo === 'Valor' ? 'Valor' : 'Porcentagem', valor = moedaNum_(String(c.valor).replace(',', '.'));
  if (!(valor > 0)) throw new Error('Digite o desconto do cupom');
  if (tipo === 'Porcentagem' && valor > 100) throw new Error('A porcentagem não pode passar de 100%');
  let validade = String(c.validade || '').trim().replace('T', ' ');
  if (/^\d{4}-\d{2}-\d{2}$/.test(validade)) validade += ' 23:59';
  if (validade && !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(validade)) throw new Error('Data e hora de validade inválidas');
  const limite = c.limite ? Math.max(1, Math.round(Number(c.limite))) : '';
  return comTrava(() => {
    const todos = linhas('Cupons').filter(l => l[0] !== '').map(lerCupom_);
    if (todos.some(x => normCupom_(x.codigo) === normCupom_(codigo) && x.id !== Number(c.id))) throw new Error('Já existe um cupom com o código ' + codigo);
    const sh = aba('Cupons');
    if (c.id) {
      const linha = linhaDoId('Cupons', c.id); if (linha < 0) throw new Error('Cupom não encontrado');
      sh.getRange(linha, 2, 1, 4).setNumberFormat('@').setValues([[codigo, tipo, valor, validade]]);
      sh.getRange(linha, 6).setValue(limite); sh.getRange(linha, 8).setValue(c.ativo === false ? 'Não' : 'Sim'); sh.getRange(linha, 10).setValue(texto_(c.obs, 200));
      return { cupom: lerCupom_(sh.getRange(linha, 1, 1, CABECALHOS.Cupons.length).getValues()[0]), novo: false };
    }
    const id = proximoId('Cupons');
    sh.appendRow([id, codigo, tipo, valor, validade, limite, 0, c.ativo === false ? 'Não' : 'Sim', formatar(Date.now(), 'dd/MM/yyyy HH:mm'), texto_(c.obs, 200)]);
    const ult = sh.getLastRow(); sh.getRange(ult, 5).setNumberFormat('@').setValue(validade);
    return { cupom: lerCupom_(sh.getRange(ult, 1, 1, CABECALHOS.Cupons.length).getValues()[0]), novo: true };
  });
}
/** Confere o cupom: inexistente → inválido; fora da data → vencido; usos esgotados → limite. */
function conferirCupom_(codigo, momento, ignorarLimite) {
  const n = normCupom_(codigo);
  if (!n) throw new Error('Digite o código do cupom');
  const c = linhas('Cupons').filter(l => l[0] !== '').map(lerCupom_).find(x => normCupom_(x.codigo) === n);
  if (!c || !c.ativo) throw new Error('Cupom inválido: "' + texto_(codigo, 40) + '" não está cadastrado.');
  if (c.validade && formatar(momento, 'yyyy-MM-dd HH:mm') > c.validade) throw new Error('O cupom ' + c.codigo + ' está vencido ou fora do prazo (válido até ' + validadeTxt_(c.validade) + ').');
  if (!ignorarLimite && c.limite && c.usos >= c.limite) throw new Error('O cupom ' + c.codigo + ' já atingiu o limite de ' + c.limite + ' uso(s).');
  return { id: c.id, codigo: c.codigo, tipo: c.tipo, valor: c.valor, restantes: c.limite ? Math.max(0, c.limite - c.usos) : null };
}
const descontoDoCupom_ = (c, subtotal) => moedaNum_(Math.min(subtotal, c.tipo === 'Valor' ? c.valor : subtotal * c.valor / 100));

/** Caixa aberto de quem está logado (para liberar a Nova venda). */
function meuCaixa_(req) {
  const q = vendedor_(req);
  if (!q.id) return { caixa: null, administrador: true, operacao: pdvEmOperacao_() };
  const c = linhas('Caixa').map(lerCaixa_).filter(x => x.funcionarioId === q.id && x.status === 'Aberto').sort((a, b) => b.aberturaMs - a.aberturaMs)[0];
  let sugestao = null;
  if (!c) { const ult = linhas('Caixa').map(lerCaixa_).filter(x => x.funcionarioId === q.id && x.status === 'Fechado').sort((a, b) => b.fechamentoMs - a.fechamentoMs)[0];
    if (ult && ult.valorFechamento !== null && ult.valorFechamento !== '') sugestao = Number(ult.valorFechamento) || 0; }
  return { caixa: c ? { id: c.id, abertura: c.abertura, funcionario: c.funcionario, valorAbertura: c.valorAbertura, resumo: resumoCaixaAberto_(c) } : null,
    funcionario: q.nome, funcionarioId: q.id, operacao: pdvEmOperacao_(), sugestaoTroco: sugestao };
}
function totaisVendas_(lista) {
  const t = { qtd: 0, total: 0, dinheiro: 0, pix: 0, debito: 0, credito: 0, desconto: 0, taxa: 0, canceladas: 0 };
  lista.forEach(v => {
    if (v.status === 'Cancelada') { t.canceladas++; return; }
    t.qtd++; t.total += v.total; t.dinheiro += v.dinheiro; t.pix += v.pix; t.debito += v.debito; t.credito += v.credito; t.desconto += v.desconto; t.taxa += v.taxa;
  });
  Object.keys(t).forEach(k => { t[k] = moedaNum_(t[k]); });
  return t;
}
function totaisPdvDoCaixa_(caixaId) {
  const lista = linhas('Vendas').filter(l => Number(l[7]) === Number(caixaId)).map(lerVenda_);
  return lista.length ? totaisVendas_(lista) : null;
}
/** Painel de vendas do admin: período (hoje / 7 dias / 30 dias) comparado com o período anterior. */
function painelVendas_(req) {
  const DIA = 86400000;
  const hoje0 = new Date(dia_(Date.now()) + 'T00:00:00-04:00').getTime();   // meia-noite em Rondônia (UTC−4, sem horário de verão)
  const per = ['hoje', '7d', '30d'].indexOf(req.periodo) >= 0 ? req.periodo : 'hoje';
  // hoje compara com o mesmo dia da semana passada; 7 e 30 dias com o mesmo tamanho logo antes
  const ini = per === 'hoje' ? hoje0 : per === '7d' ? hoje0 - 6 * DIA : hoje0 - 29 * DIA;
  const fim = hoje0 + DIA;
  const iniAnt = per === 'hoje' ? hoje0 - 7 * DIA : ini - (fim - ini), fimAnt = per === 'hoje' ? hoje0 - 6 * DIA : ini;
  // no período anterior, conta só até a mesma hora de agora quando o período é "hoje" (comparação justa)
  const corteAnt = per === 'hoje' ? iniAnt + (Date.now() - hoje0) : fimAnt;
  const todas = linhas('Vendas').filter(l => l[0] !== '').map(lerVenda_);
  const resumir = lista => {
    const ok = lista.filter(v => v.status !== 'Cancelada'), canc = lista.filter(v => v.status === 'Cancelada');
    const total = moedaNum_(ok.reduce((t, v) => t + v.total, 0));
    return { total: total, pedidos: ok.length, ticket: ok.length ? moedaNum_(total / ok.length) : 0,
      cancelados: canc.length, valorCancelado: moedaNum_(canc.reduce((t, v) => t + v.total, 0)), desconto: moedaNum_(ok.reduce((t, v) => t + v.desconto, 0)) };
  };
  const atual = todas.filter(v => v.momento >= ini && v.momento < fim);
  const anterior = todas.filter(v => v.momento >= iniAnt && v.momento < Math.min(fimAnt, corteAnt));
  const ok = atual.filter(v => v.status !== 'Cancelada');
  const porHora = {}; ok.forEach(v => { const h = Number(formatar(v.momento, 'HH')); porHora[h] = moedaNum_((porHora[h] || 0) + v.total); });
  const porDia = []; if (per !== 'hoje') for (let d = ini; d < fim; d += DIA) { const k = dia_(d); porDia.push({ dia: formatar(d, 'dd/MM'), semana: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(d - 4 * 3600000).getUTCDay()], total: moedaNum_(ok.filter(v => dia_(v.momento) === k).reduce((t, v) => t + v.total, 0)) }); }
  const prod = {}; ok.forEach(v => (v.itens || []).forEach(i => { const k = i.nome; prod[k] = prod[k] || { nome: k, qtd: 0, valor: 0 }; prod[k].qtd += Number(i.qtd) || 0; prod[k].valor = moedaNum_(prod[k].valor + (Number(i.preco) || 0) * (Number(i.qtd) || 0)); }));
  const formas = { Pix: 0, 'Crédito': 0, 'Débito': 0, Dinheiro: 0 };
  ok.forEach(v => { formas.Pix += v.pix; formas['Crédito'] += v.credito; formas['Débito'] += v.debito; formas.Dinheiro += v.dinheiro; });
  Object.keys(formas).forEach(k => { formas[k] = moedaNum_(formas[k]); });
  const canal = {}; ok.forEach(v => { const k = v.tipo || 'Balcão'; canal[k] = canal[k] || { qtd: 0, total: 0 }; canal[k].qtd++; canal[k].total = moedaNum_(canal[k].total + v.total); });
  const atend = {}; ok.forEach(v => { const k = v.funcionario || '—'; atend[k] = atend[k] || { qtd: 0, total: 0 }; atend[k].qtd++; atend[k].total = moedaNum_(atend[k].total + v.total); });
  return { periodo: per, de: formatar(ini, 'dd/MM'), ate: formatar(fim - 1, 'dd/MM'), atualizado: formatar(Date.now(), 'HH:mm'),
    atual: resumir(atual), anterior: resumir(anterior), porHora: porHora, porDia: porDia,
    produtos: Object.values(prod).sort((a, b) => b.qtd - a.qtd).slice(0, 10), formas: formas, canal: canal,
    atendentes: Object.keys(atend).map(k => ({ nome: k, qtd: atend[k].qtd, total: atend[k].total })).sort((a, b) => b.total - a.total) };
}
function vendasDia(req) {
  vendedor_(req);   // só quem está logado
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(String(req.dia || '')) ? String(req.dia) : dia_(Date.now());
  const lista = linhas('Vendas').map(lerVenda_).filter(v => dia_(v.momento) === dia).sort((a, b) => b.momento - a.momento);
  return { dia: dia, vendas: lista, totais: totaisVendas_(lista) };
}
/** Administrador exclui todas as vendas de um dia (ex.: testes). Antes, copia tudo para a aba VendasExcluidas. */
function excluirVendasDia_(req) {
  const motivo = validarMotivo(req.motivo);
  const ids = Array.isArray(req.ids) ? req.ids.map(Number) : null;
  let dia = String(req.dia || '');
  if (!ids && !/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw new Error('Escolha o dia');
  return comTrava(() => {
    const sh = aba('Vendas'), dados = linhas('Vendas'), agora = formatar(Date.now(), 'dd/MM/yyyy HH:mm');
    const alvo = [];
    dados.forEach((l, i) => { if (l[0] !== '' && (ids ? ids.indexOf(Number(l[0])) >= 0 : dia_(Number(l[4]) || 0) === dia)) alvo.push({ linha: i + 2, l: l }); });
    if (!alvo.length) throw new Error(ids ? 'Venda não encontrada' : 'Não há vendas neste dia');
    if (ids) dia = dia_(Number(alvo[0].l[4]) || 0);
    const n = CABECALHOS.Vendas.length;
    const copia = alvo.map(a => [agora, 'Administrador', motivo].concat(a.l.slice(0, n)).concat(new Array(Math.max(0, n - a.l.length)).fill('')));
    const shX = aba('VendasExcluidas');
    shX.getRange(shX.getLastRow() + 1, 1, copia.length, copia[0].length).setValues(copia);
    // devolve os usos dos cupons
    const usos = {}; alvo.forEach(a => { const c = String(a.l[26] || ''); if (c && String(a.l[21]) !== 'Cancelada') usos[normCupom_(c)] = (usos[normCupom_(c)] || 0) + 1; });
    if (Object.keys(usos).length) {
      const shC = aba('Cupons');
      linhas('Cupons').forEach((l, i) => { const k = normCupom_(l[1]); if (usos[k]) shC.getRange(i + 2, 7).setValue(Math.max(0, (Number(l[6]) || 0) - usos[k])); });
    }
    alvo.slice().sort((a, b) => b.linha - a.linha).forEach(a => sh.deleteRow(a.linha));
    cancelarEntregasDaVenda_(alvo.map(a => Number(a.l[0])));
    const vendas = alvo.map(a => lerVenda_(a.l));
    return { dia: dia, qtd: vendas.length, pedidos: vendas.map(v => v.pedido), total: moedaNum_(vendas.filter(v => v.status !== 'Cancelada').reduce((t, v) => t + v.total, 0)) };
  });
}
// ---------------------------------------------------------------- Delivery: acerto com motoboys
const MOTOBOYS_PADRAO = [{ nome: 'Samuel', telefone: '5569984722093' }, { nome: 'Igor', telefone: '5569993958828' }];
/** Motoboys que fizeram entrega nos últimos 7 dias, do mais recente para o mais antigo. */
function motoboysRecentes_() {
  const limite = Date.now() - 7 * 24 * 3600 * 1000, vistos = {};
  linhas('Entregas').filter(l => l[0] !== '').map(lerEntrega_).filter(e => e.motoboy && e.momento >= limite && e.status !== 'Cancelada')
    .forEach(e => { const k = e.motoboy.toLowerCase(); if (!vistos[k] || vistos[k].momento < e.momento) vistos[k] = { nome: e.motoboy, momento: e.momento }; });
  return Object.keys(vistos).map(k => vistos[k]).sort((a, b) => b.momento - a.momento).map(x => x.nome);
}
function motoboys_() { try { const l = JSON.parse(lerConfig('motoboys', '') || 'null'); if (Array.isArray(l)) return l; } catch (e) { /* padrão */ } return MOTOBOYS_PADRAO; }
/** Guarda nome + telefone na lista de motoboys (para sugerir e preencher o telefone depois). */
function registrarMotoboy_(nome, tel) {
  nome = texto_(nome, 40); tel = String(tel || '').replace(/\D/g, '').slice(0, 15); if (!nome || !tel) return;
  const l = motoboys_(), m = l.find(x => x.nome.toLowerCase() === nome.toLowerCase());
  if (m) { if (m.telefone === tel) return; m.telefone = tel; } else l.push({ nome: nome, telefone: tel });
  gravarConfig('motoboys', JSON.stringify(l));
}
const conferirTelMotoboy_ = (nome, tel) => { if (nome && String(tel || '').replace(/\D/g, '').length < 10) throw new Error('Digite o telefone do motoboy com DDD (obrigatório)'); };
function lerEntrega_(l) {
  return { id: Number(l[0]), data: txtMs_(l[1], l[3], 'dd/MM/yyyy'), hora: txtMs_(l[2], l[3], 'HH:mm'), momento: Number(l[3]) || 0, motoboy: String(l[4] || ''), bairro: String(l[5] || ''), taxa: moedaNum_(l[6]),
    pedido: String(l[7] || ''), vendaId: Number(l[8]) || 0, origem: String(l[9] || ''), lancadoPor: String(l[10] || ''), status: String(l[11] || 'Pendente'),
    pagoEm: txtMs_(l[12] || '', 0, 'dd/MM/yyyy HH:mm'), pagoPor: String(l[13] || ''), forma: String(l[14] || ''), gastoId: Number(l[15]) || 0, obs: String(l[16] || ''), telefone: String(l[17] || '') };
}
function novaEntrega_(o) {
  const id = proximoId('Entregas'), m = o.momento || Date.now();
  aba('Entregas').appendRow([id, formatar(m, 'dd/MM/yyyy'), formatar(m, 'HH:mm'), m, texto_(o.motoboy, 40), texto_(o.bairro, 60), moedaNum_(o.taxa), o.pedido || '', o.vendaId || '',
    o.origem || 'Manual', texto_(o.lancadoPor, 60), 'Pendente', '', '', '', '', texto_(o.obs, 200), String(o.telefone || '').replace(/\D/g, '').slice(0, 15)]);
  if (o.motoboy && o.telefone) registrarMotoboy_(o.motoboy, o.telefone);
  return lerEntrega_(aba('Entregas').getRange(aba('Entregas').getLastRow(), 1, 1, CABECALHOS.Entregas.length).getValues()[0]);
}
function resumoEntregas_(dia) {
  const l = linhas('Entregas').filter(x => x[0] !== '').map(lerEntrega_).filter(e => dia_(e.momento) === dia && e.status !== 'Cancelada');
  const por = {};
  l.forEach(e => { const k = e.motoboy || '(sem motoboy)'; const p = por[k] = por[k] || { nome: k, qtd: 0, pago: 0, pendente: 0, qtdPendente: 0 };
    p.qtd++; if (e.status === 'Pago') p.pago = moedaNum_(p.pago + e.taxa); else { p.pendente = moedaNum_(p.pendente + e.taxa); p.qtdPendente++; } });
  const lista = Object.keys(por).map(k => por[k]);
  return { qtd: l.length, pago: moedaNum_(lista.reduce((t, x) => t + x.pago, 0)), pendente: moedaNum_(lista.reduce((t, x) => t + x.pendente, 0)), porMotoboy: lista };
}
function entregasDia_(req) {
  vendedor_(req);
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(String(req.dia || '')) ? String(req.dia) : dia_(Date.now());
  const lista = linhas('Entregas').filter(x => x[0] !== '').map(lerEntrega_).filter(e => dia_(e.momento) === dia && e.status !== 'Cancelada').sort((a, b) => a.momento - b.momento);
  return { dia: dia, entregas: lista, pendentes: pendentesMotoboys_(), motoboys: motoboys_(), recentes: motoboysRecentes_(), resumo: resumoEntregas_(dia) };
}
function salvarEntrega_(req) {
  const q = vendedor_(req), e = req.entrega || {};
  exigirCaixaAcerto_(q);
  if (!texto_(e.bairro, 60)) throw new Error('Escolha o bairro / local da entrega');
  if (!(moedaNum_(e.taxa) > 0)) throw new Error('Informe o valor da taxa');
  conferirTelMotoboy_(e.motoboy, e.telefone);
  const caixa = caixaAbertoDe_(q.id);
  if (e.pagoNaHora && q.id && !caixa) throw new Error('Para pagar na hora com o dinheiro da gaveta, abra o seu caixa primeiro (em Vender).');
  return comTrava(() => {
    const ent = novaEntrega_({ motoboy: e.motoboy, telefone: e.telefone, bairro: e.bairro, taxa: e.taxa, pedido: texto_(e.pedido, 10), origem: 'Manual', lancadoPor: q.nome, obs: e.obs });
    if (e.pagoNaHora) { pagarEntregasNoCaixa_([{ n: linhaDoId('Entregas', ent.id), e: ent }], caixa, q, 'Dinheiro', ' (paga na hora)'); ent.status = 'Pago'; }
    return { entrega: ent };
  });
}
function linhaEntrega_(id) {
  const n = linhaDoId('Entregas', id); if (n < 0) throw new Error('Entrega não encontrada');
  return { n: n, e: lerEntrega_(aba('Entregas').getRange(n, 1, 1, CABECALHOS.Entregas.length).getValues()[0]) };
}
function atribuirEntrega_(req) {
  exigirCaixaAcerto_(vendedor_(req));
  if (!texto_(req.motoboy, 40)) throw new Error('Digite o nome do motoboy');
  conferirTelMotoboy_(req.motoboy, req.telefone);
  return comTrava(() => {
    const x = linhaEntrega_(req.id);
    if (x.e.status === 'Pago') throw new Error('Esta entrega já foi paga');
    aba('Entregas').getRange(x.n, 5).setValue(texto_(req.motoboy, 40));
    aba('Entregas').getRange(x.n, 18).setValue(String(req.telefone || '').replace(/\D/g, '').slice(0, 15));
    registrarMotoboy_(req.motoboy, req.telefone);
    x.e.motoboy = texto_(req.motoboy, 40); return { entrega: x.e };
  });
}
function excluirEntrega_(req) {
  exigirCaixaAcerto_(vendedor_(req)); validarMotivo(req.motivo);
  return comTrava(() => {
    const x = linhaEntrega_(req.id);
    if (x.e.status === 'Pago') throw new Error('Esta entrega já foi paga e não pode ser excluída');
    aba('Entregas').getRange(x.n, 12).setValue('Cancelada');
    aba('Entregas').getRange(x.n, 17).setValue((x.e.obs ? x.e.obs + ' | ' : '') + 'Excluída: ' + texto_(req.motivo, 150));
    return { entrega: x.e };
  });
}
/** Paga as entregas pendentes do motoboy no dia. Em dinheiro, vira gasto "Taxa de motoboy" no caixa aberto de quem pagou. */
function pagarMotoboy_(req) {
  const q = vendedor_(req), motoboy = texto_(req.motoboy, 40), dia = String(req.dia || dia_(Date.now()));
  const forma = req.forma === 'Pix' ? 'Pix' : 'Dinheiro';
  if (!motoboy) throw new Error('Escolha o motoboy');
  let caixa = null;
  if (q.id) caixa = linhas('Caixa').map(lerCaixa_).filter(c => c.funcionarioId === q.id && c.status === 'Aberto').sort((a, b) => b.aberturaMs - a.aberturaMs)[0] || null;
  exigirCaixaAcerto_(q);
  return comTrava(() => {
    const dados = linhas('Entregas'), sh = aba('Entregas'), alvo = [];
    dados.forEach((l, i) => { if (l[0] === '') return; const e = lerEntrega_(l); if ((e.motoboy || '(sem motoboy)') === motoboy && e.status === 'Pendente') alvo.push({ n: i + 2, e: e }); });
    if (!alvo.length) throw new Error('Não há entregas pendentes de ' + motoboy);
    const p = pagarEntregasNoCaixa_(alvo, caixa, q, forma, '');
    return { motoboy: motoboy, qtd: alvo.length, total: p.total, forma: forma, gastoId: p.gastoId, entregas: alvo.map(a => a.e) };
  });
}
/** Paga entregas (linhas da aba) e, se houver caixa aberto, lança o gasto "Taxa de motoboy". Usar dentro de comTrava. */
function pagarEntregasNoCaixa_(alvo, caixa, q, forma, sufixo) {
  const total = moedaNum_(alvo.reduce((t, a) => t + a.e.taxa, 0)), agora = Date.now();
  let gastoId = 0;
  if (caixa) {
    gastoId = proximoId('GastosLancados');
    aba('GastosLancados').appendRow([gastoId, caixa.id, q.id, q.nome, formatar(agora, 'dd/MM/yyyy HH:mm'), agora, 'Taxa de motoboy', total, forma === 'Pix' ? 'Cartão' : 'Dinheiro',
      'Acerto de entregas — ' + alvo.length + ' entrega(s)' + (sufixo || '') + (forma === 'Pix' ? ' (Pix)' : ''), '', 'Lançado']);
  }
  const sh = aba('Entregas');
  alvo.forEach(a => sh.getRange(a.n, 12, 1, 5).setValues([['Pago', formatar(agora, 'dd/MM/yyyy HH:mm'), q.nome, forma, gastoId || '']]));
  return { total: total, gastoId: gastoId };
}
/** Funcionário só mexe no acerto com o caixa aberto (o administrador sempre pode). */
function exigirCaixaAcerto_(q) {
  if (q.id && !caixaAbertoDe_(q.id)) throw new Error('A solicitação de motoboy só funciona com o caixa aberto. Abra o seu caixa em Vender.');
}
function caixaAbertoDe_(fid) {
  return fid ? linhas('Caixa').map(lerCaixa_).filter(c => c.funcionarioId === fid && c.status === 'Aberto').sort((a, b) => b.aberturaMs - a.aberturaMs)[0] || null : null;
}
/** Todas as entregas ainda não pagas (de qualquer dia), por motoboy. */
function pendentesMotoboys_() {
  const l = linhas('Entregas').filter(x => x[0] !== '').map(lerEntrega_).filter(e => e.status === 'Pendente');
  const por = {};
  l.forEach(e => { const k = e.motoboy || '(sem motoboy)'; const p = por[k] = por[k] || { nome: k, qtd: 0, total: 0, entregas: [] }; p.qtd++; p.total = moedaNum_(p.total + e.taxa); p.entregas.push(e); });
  const lista = Object.keys(por).map(k => por[k]);
  return { qtd: l.length, total: moedaNum_(l.reduce((t, e) => t + e.taxa, 0)), porMotoboy: lista };
}
/** Corridas (entregas) do dia; com nome, só as lançadas por essa pessoa. */
function corridas_(dia, nome) {
  const l = linhas('Entregas').filter(x => x[0] !== '').map(lerEntrega_).filter(e => dia_(e.momento) === dia && (!nome || e.lancadoPor === nome)).sort((a, b) => b.momento - a.momento);
  const ok = l.filter(e => e.status !== 'Cancelada');
  const soma = f => moedaNum_(ok.filter(f).reduce((t, e) => t + e.taxa, 0));
  return { dia: dia, corridas: l, totais: { qtd: ok.length, total: soma(() => true), pago: soma(e => e.status === 'Pago'), pendente: soma(e => e.status === 'Pendente'), canceladas: l.length - ok.length } };
}
function cancelarEntregasDaVenda_(ids) {
  const sh = aba('Entregas');
  linhas('Entregas').forEach((l, i) => { if (ids.indexOf(Number(l[8])) >= 0 && String(l[11]) === 'Pendente') sh.getRange(i + 2, 12).setValue('Cancelada'); });
}

function vendasPeriodo(req) {
  const inicio = Number(req.inicio) || 0, fim = Number(req.fim) || Date.now();
  const lista = linhas('Vendas').map(lerVenda_).filter(v => v.momento >= inicio && v.momento <= fim);
  const produtos = {};
  lista.filter(v => v.status !== 'Cancelada').forEach(v => v.itens.forEach(i => {
    const p = produtos[i.nome] = produtos[i.nome] || { nome: i.nome, qtd: 0, total: 0 };
    p.qtd += i.qtd; p.total = moedaNum_(p.total + i.preco * i.qtd);
  }));
  return { totais: totaisVendas_(lista), produtos: Object.keys(produtos).map(k => produtos[k]).sort((a, b) => b.total - a.total),
    porDia: lista.filter(v => v.status !== 'Cancelada').reduce((m, v) => { const d = dia_(v.momento); m[d] = moedaNum_((m[d] || 0) + v.total); return m; }, {}) };
}
// ---------------------------------------------------------------- Numeração do pedido: 1, 2, … 999 e volta ao 1 (não zera por dia)
const PEDIDO_MAX = 999;
const numPed_ = n => { const m = String(n === null || n === undefined ? '' : n).match(/^(T-)?(\d+)$/); return m ? (m[1] || '') + ('00' + m[2]).slice(-Math.max(3, m[2].length)) : String(n || ''); };
function proximoPedido_(todas) {
  let ultimo = Number(lerConfig('ultimo_pedido', '')) || 0;
  if (!ultimo) {   // primeira vez: continua do último pedido gravado
    let maiorId = 0;
    (todas || linhas('Vendas')).forEach(l => { if (Number(l[0]) > maiorId) { maiorId = Number(l[0]); ultimo = Number(l[1]) || 0; } });
  }
  return ultimo >= PEDIDO_MAX ? 1 : ultimo + 1;
}

// ---------------------------------------------------------------- Pedidos pendentes (aguardando entrega)
const FORMAS_DEVOLUCAO = { Estorno: 'Estornado (cartão)', Dinheiro: 'Em dinheiro', Pix: 'No Pix' };
function pedidosPendentes_() {
  const limite = Date.now() - 2 * 24 * 3600 * 1000;   // pendências dos últimos 2 dias
  return linhas('Vendas').filter(l => l[0] !== '').map(lerVenda_)
    .filter(v => v.status !== 'Cancelada' && v.situacao === 'Pendente' && v.momento >= limite).sort((a, b) => a.momento - b.momento);
}
function pedidoEntregue_(req) {
  const q = vendedor_(req);
  return comTrava(() => {
    const n = linhaDoId('Vendas', req.id); if (n < 0) throw new Error('Pedido não encontrado');
    const sh = aba('Vendas'), v = lerVenda_(sh.getRange(n, 1, 1, CABECALHOS.Vendas.length).getValues()[0]);
    if (v.status === 'Cancelada') throw new Error('Este pedido foi cancelado');
    if (v.situacao !== 'Pendente') throw new Error('Este pedido já saiu da lista');
    sh.getRange(n, 28, 1, 3).setValues([['Entregue', formatar(Date.now(), 'dd/MM/yyyy HH:mm'), q.nome]]);
    return { id: v.id, pedido: v.pedido, itens: v.itensTexto };
  });
}
function pedidoCancelar_(req) {
  const q = vendedor_(req), motivo = validarMotivo(req.motivo), dev = FORMAS_DEVOLUCAO[req.devolucao];
  if (!dev) throw new Error('Informe como o dinheiro foi devolvido (estornado, dinheiro ou Pix)');
  return comTrava(() => {
    const n = linhaDoId('Vendas', req.id); if (n < 0) throw new Error('Pedido não encontrado');
    const sh = aba('Vendas'), v = lerVenda_(sh.getRange(n, 1, 1, CABECALHOS.Vendas.length).getValues()[0]);
    if (v.status === 'Cancelada') throw new Error('Este pedido já está cancelado');
    if (v.situacao !== 'Pendente' && q.id) throw new Error('Só dá para cancelar aqui pedidos que ainda estão pendentes');
    const agora = formatar(Date.now(), 'dd/MM/yyyy HH:mm');
    sh.getRange(n, 22, 1, 2).setValues([['Cancelada', agora + ' — ' + motivo + ' — por ' + q.nome + ' — devolvido: ' + dev]]);
    sh.getRange(n, 28).setValue('Cancelado'); sh.getRange(n, 31).setValue(dev);
    cancelarEntregasDaVenda_([v.id]);
    return { id: v.id, pedido: v.pedido, total: v.total, devolucao: dev };
  });
}
/** Devolvido em dinheiro de vendas que não foram pagas em dinheiro: sai da gaveta. */
function devolucoesDinheiroCaixa_(caixaId) {
  return moedaNum_(linhas('Vendas').filter(l => Number(l[7]) === Number(caixaId)).map(lerVenda_)
    .filter(v => v.status === 'Cancelada' && v.devolucao === FORMAS_DEVOLUCAO.Dinheiro).reduce((t, v) => t + Math.max(0, v.total - v.dinheiro), 0));
}
function cancelarVenda(req) {
  const motivo = validarMotivo(req.motivo);
  return comTrava(() => {
    const n = linhaDoId('Vendas', req.id); if (n < 0) throw new Error('Venda não encontrada');
    const sh = aba('Vendas'), v = lerVenda_(sh.getRange(n, 1, 1, CABECALHOS.Vendas.length).getValues()[0]);
    if (v.status === 'Cancelada') throw new Error('Esta venda já está cancelada');
    sh.getRange(n, 22, 1, 2).setValues([['Cancelada', formatar(Date.now(), 'dd/MM/yyyy HH:mm') + ' — ' + motivo]]);
    cancelarEntregasDaVenda_([v.id]);
    return { id: v.id, pedido: v.pedido, total: v.total };
  });
}
