/**
 * FRANGOLOVE — CARREGADOR AUTOMÁTICO
 *
 * Cole ESTE arquivo no Apps Script (no lugar de todo o código) e faça "Nova versão" UMA vez.
 * Depois disso não é preciso colar mais nada: o carregador busca o código mais novo
 * (apps-script/Codigo.gs) no GitHub, guarda uma cópia e roda.
 *  - Mudanças publicadas no GitHub entram sozinhas em até ~10 minutos.
 *  - Se o GitHub estiver fora do ar, usa a última cópia boa (salva no seu Google Drive).
 *  - Se o código novo tiver erro, continua usando a última cópia boa.
 */
const FONTE_CODIGO = 'https://raw.githubusercontent.com/ermitajunior/FRANGOLOVE/main/apps-script/Codigo.gs';
const MINUTOS_CACHE = 5;
const PEDACO = 90000;   // limite de 100 KB por item do cache
const NOME_COPIA = 'FRANGOLOVE - copia do codigo (nao apague).js';

let APP_ = null;

function doGet(e) { return app_().doGet(e); }
function doPost(e) { return app_().doPost(e); }
/** Opcional, pelo editor: cria as abas e pede as autorizações. */
function configurar() { return app_().configurar(); }
/** Rode pelo editor para conferir qual versão o carregador está usando. */
function testarCarregador() { const a = app_(); Logger.log('Versão ' + a.versao + ' — ' + a.info.origem + (a.info.erro ? ' — aviso: ' + a.info.erro : '')); }
/** Restos da tentativa anterior de atualização: apaga o gatilho antigo, se existir. */
function verificarAtualizacaoAgendada() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'verificarAtualizacaoAgendada').forEach(t => ScriptApp.deleteTrigger(t));
}

function app_() {
  if (APP_) return APP_;
  const cache = CacheService.getScriptCache();
  const info = { origem: '', carregadoEm: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm'), erro: '',
    limpar: () => { const n = Number(cache.get('cod_n') || 0); const k = ['cod_n']; for (let i = 0; i < n; i++) k.push('cod_' + i); cache.removeAll(k); } };
  let fonte = lerCache_(cache), origem = 'cópia recente (cache)';
  if (!fonte) {
    try {
      const r = UrlFetchApp.fetch(FONTE_CODIGO + '?t=' + Date.now(), { muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) throw new Error('GitHub respondeu ' + r.getResponseCode());
      fonte = r.getContentText(); origem = 'GitHub';
    } catch (e) { info.erro = 'Sem acesso ao GitHub (' + e.message + '); usando a última cópia boa.'; }
  }
  let app = fonte ? compilar_(fonte, info) : null;
  if (app && origem === 'GitHub') { gravarCache_(cache, fonte); salvarCopia_(fonte); }
  else if (app) { gravarCache_(cache, fonte); }
  if (!app) {
    if (fonte && !info.erro) info.erro = 'O código novo do GitHub tem erro; usando a última cópia boa.';
    const copia = lerCopia_();
    if (!copia) throw new Error('Não foi possível carregar o código (GitHub fora e nenhuma cópia salva). ' + info.erro);
    app = compilar_(copia, info); origem = 'cópia salva no Drive';
    if (!app) throw new Error('A cópia salva também falhou. ' + info.erro);
    gravarCache_(cache, copia);
  }
  info.origem = 'carregado de: ' + origem;
  APP_ = app; APP_.info = info;
  return APP_;
}
function compilar_(fonte, info) {
  try {
    const f = new Function('CARREGADOR', fonte + '\n;return { doGet: doGet, doPost: doPost, configurar: configurar, versao: VERSAO_CODIGO };');
    return f(info);
  } catch (e) { info.erro = 'Erro no código: ' + e.message; return null; }
}
function lerCache_(cache) {
  const n = Number(cache.get('cod_n') || 0);
  if (!n) return null;
  const k = []; for (let i = 0; i < n; i++) k.push('cod_' + i);
  const v = cache.getAll(k), partes = k.map(x => v[x]);
  return partes.every(p => typeof p === 'string') ? partes.join('') : null;
}
function gravarCache_(cache, fonte) {
  const obj = {}; let n = 0;
  for (let i = 0; i < fonte.length; i += PEDACO) obj['cod_' + (n++)] = fonte.slice(i, i + PEDACO);
  obj.cod_n = String(n);
  try { cache.putAll(obj, MINUTOS_CACHE * 60); } catch (e) { /* cache cheio: segue sem cache */ }
}
function arquivoCopia_() {
  const id = PropertiesService.getScriptProperties().getProperty('copia_id');
  if (id) { try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return f; } catch (e) { /* recria */ } }
  return null;
}
function salvarCopia_(fonte) {
  try {
    const props = PropertiesService.getScriptProperties();
    const hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, fonte));
    if (props.getProperty('copia_hash') === hash && arquivoCopia_()) return;
    let f = arquivoCopia_();
    if (f) f.setContent(fonte); else { f = DriveApp.createFile(NOME_COPIA, fonte, 'text/plain'); props.setProperty('copia_id', f.getId()); }
    props.setProperty('copia_hash', hash);
  } catch (e) { /* sem cópia desta vez */ }
}
function lerCopia_() {
  const f = arquivoCopia_();
  return f ? f.getBlob().getDataAsString('UTF-8') : null;
}
