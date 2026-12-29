package com.empresa.ponto;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * O app abre o site do ponto (GitHub Pages) em tela cheia.
 *  - Libera câmera e GPS para o site (foto e localização em cada batida).
 *  - Salva e compartilha os arquivos CSV, PDF e JPEG gerados pelo site.
 *  - Ao abrir, confere no GitHub se existe uma versão mais nova do APK e oferece a atualização.
 *
 * O endereço do site e o repositório ficam em res/values/strings.xml.
 */
public class MainActivity extends Activity {

    private static final int REQ_SALVAR = 1;
    private static final int REQ_PERMISSOES = 2;
    private static final int REQ_ARQUIVO = 3;
    private ValueCallback<Uri[]> escolhaArquivoPendente;

    /** Pacote usado pelas primeiras versões do app (antes da troca para com.frangolove.ponto). */
    private static final String PACOTE_ANTIGO = "com.empresa.ponto";

    private String linkAtualizacaoPendente;
    private int versaoAtualizacaoPendente;

    private WebView web;
    private String siteUrl;

    private byte[] arquivoPendente;
    private PermissionRequest pedidoCameraPendente;
    private String origemGpsPendente;
    private GeolocationPermissions.Callback callbackGpsPendente;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        siteUrl = getString(R.string.site_url);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE); // sempre carrega a versão mais nova do site

        web.addJavascriptInterface(new Ponte(), "AndroidPonto");
        web.setWebViewClient(new ClienteWeb());
        web.setWebChromeClient(new ClienteChrome());

        pedirPermissoes();

        if (savedInstanceState != null) {
            web.restoreState(savedInstanceState);
        } else {
            web.loadUrl(siteUrl);
        }
        verificarNovaVersao();
    }

    @Override
    protected void onResume() {
        super.onResume();
        verificarAppAntigo();
        // Voltou da tela "permitir instalar apps": continua a atualização
        if (linkAtualizacaoPendente != null && podeInstalar()) {
            String link = linkAtualizacaoPendente;
            linkAtualizacaoPendente = null;
            baixarEInstalar(link, versaoAtualizacaoPendente);
        }
    }

    // ------------------------------------------------------------------ App antigo instalado

    private boolean appAntigoInstalado() {
        if (getPackageName().equals(PACOTE_ANTIGO)) {
            return false;
        }
        try {
            getPackageManager().getPackageInfo(PACOTE_ANTIGO, 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private AlertDialog dialogoAppAntigo;

    /** Se o app antigo ainda estiver instalado, pede para removê-lo (os dados ficam na planilha). */
    private void verificarAppAntigo() {
        if (!appAntigoInstalado() || isFinishing() || (dialogoAppAntigo != null && dialogoAppAntigo.isShowing())) {
            return;
        }
        dialogoAppAntigo = new AlertDialog.Builder(this)
                .setTitle("Remover a versão antiga")
                .setMessage("A versão antiga do app Frango Love ainda está instalada neste aparelho.\n\n"
                        + "Toque em Remover e confirme. Nenhum dado é perdido: os registros ficam na planilha do Google.")
                .setPositiveButton("Remover app antigo", (d, w) -> {
                    try {
                        startActivity(new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + PACOTE_ANTIGO)));
                    } catch (Exception e) {
                        abrirConfiguracoesDoApp(PACOTE_ANTIGO);
                    }
                })
                .setNegativeButton("Depois", null)
                .show();
    }

    private void abrirConfiguracoesDoApp(String pacote) {
        try {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pacote)));
        } catch (Exception ignorado) {
            // sem tela de configurações
        }
    }

    // ------------------------------------------------------------------ Navegação

    private class ClienteWeb extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri destino = request.getUrl();
            Uri site = Uri.parse(siteUrl);
            if (destino.getHost() != null && destino.getHost().equals(site.getHost())) {
                return false; // páginas do próprio site abrem no app
            }
            abrirNoNavegador(destino.toString()); // mapa, Drive, planilha...
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) {
                mostrarSemConexao();
            }
        }
    }

    private void abrirNoNavegador(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception ignorado) {
            // nenhum app para abrir o link
        }
    }

    private void mostrarSemConexao() {
        String html = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
                + "<body style='font-family:sans-serif;text-align:center;padding:40px 20px;color:#333'>"
                + "<h2>Sem conexão</h2>"
                + "<p>Não foi possível abrir o sistema de ponto. Verifique a internet do aparelho.</p>"
                + "<p><a href='" + siteUrl + "' style='display:inline-block;background:#2E7D32;color:#fff;"
                + "padding:14px 22px;border-radius:10px;text-decoration:none'>Tentar novamente</a></p>"
                + "</body></html>";
        web.loadDataWithBaseURL(siteUrl, html, "text/html", "UTF-8", null);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    // ------------------------------------------------------------------ Câmera e GPS

    private boolean temPermissao(String p) {
        return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
    }

    private void pedirPermissoes() {
        List<String> faltam = new ArrayList<>();
        for (String p : new String[]{Manifest.permission.CAMERA,
                Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}) {
            if (!temPermissao(p)) {
                faltam.add(p);
            }
        }
        if (!faltam.isEmpty()) {
            requestPermissions(faltam.toArray(new String[0]), REQ_PERMISSOES);
        }
    }

    private class ClienteChrome extends WebChromeClient {
        /** Permite anexar arquivos/fotos da galeria (<input type="file">), inclusive vários de uma vez. */
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (escolhaArquivoPendente != null) escolhaArquivoPendente.onReceiveValue(null);
            escolhaArquivoPendente = callback;
            try {
                Intent intent = params.createIntent();
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }
                startActivityForResult(Intent.createChooser(intent, "Escolher foto"), REQ_ARQUIVO);
                return true;
            } catch (Exception e) {
                escolhaArquivoPendente = null;
                return false;
            }
        }

        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            runOnUiThread(() -> {
                if (temPermissao(Manifest.permission.CAMERA)) {
                    request.grant(request.getResources());
                } else {
                    pedidoCameraPendente = request;
                    pedirPermissoes();
                }
            });
        }

        @Override
        public void onGeolocationPermissionsShowPrompt(String origem, GeolocationPermissions.Callback callback) {
            if (temPermissao(Manifest.permission.ACCESS_FINE_LOCATION)
                    || temPermissao(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                callback.invoke(origem, true, false);
            } else {
                origemGpsPendente = origem;
                callbackGpsPendente = callback;
                pedirPermissoes();
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int codigo, String[] permissoes, int[] resultados) {
        super.onRequestPermissionsResult(codigo, permissoes, resultados);
        if (pedidoCameraPendente != null) {
            if (temPermissao(Manifest.permission.CAMERA)) {
                pedidoCameraPendente.grant(pedidoCameraPendente.getResources());
            } else {
                pedidoCameraPendente.deny();
            }
            pedidoCameraPendente = null;
        }
        if (callbackGpsPendente != null) {
            boolean ok = temPermissao(Manifest.permission.ACCESS_FINE_LOCATION)
                    || temPermissao(Manifest.permission.ACCESS_COARSE_LOCATION);
            callbackGpsPendente.invoke(origemGpsPendente, ok, false);
            callbackGpsPendente = null;
            origemGpsPendente = null;
        }
        // Recarrega para o site ligar a câmera e o GPS com as permissões novas
        web.reload();
    }

    // ------------------------------------------------------------------ Salvar arquivos (CSV / PDF)

    private WebView webImpressao;   // mantida viva até o fim da impressão

    private void imprimir(final String titulo, String html, final int larguraMm) {
        final WebView w = new WebView(this);
        webImpressao = w;
        w.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                try {
                    PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                    PrintDocumentAdapter adaptador = view.createPrintDocumentAdapter(titulo);
                    PrintAttributes.Builder atributos = new PrintAttributes.Builder()
                            .setMinMargins(PrintAttributes.Margins.NO_MARGINS);
                    if (larguraMm > 0 && larguraMm < 150) {
                        int mils = Math.round(larguraMm / 25.4f * 1000f);
                        atributos.setMediaSize(new PrintAttributes.MediaSize("RECIBO_" + larguraMm, "Recibo " + larguraMm + " mm", mils, 11000));
                    }
                    pm.print(titulo, adaptador, atributos.build());
                } catch (Exception e) {
                    android.widget.Toast.makeText(MainActivity.this, "Não foi possível abrir a impressão: " + e.getMessage(), android.widget.Toast.LENGTH_LONG).show();
                }
            }
        });
        w.loadDataWithBaseURL(getString(R.string.site_url), html, "text/html", "UTF-8", null);
    }

    private class Ponte {
        @JavascriptInterface
        public void salvarArquivo(final String nome, final String conteudo) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] texto = conteudo.getBytes(StandardCharsets.UTF_8);
            bytes.write(0xEF);
            bytes.write(0xBB);
            bytes.write(0xBF); // BOM para o Excel reconhecer acentos
            bytes.write(texto, 0, texto.length);
            pedirLocalParaSalvar(nome, "text/csv", bytes.toByteArray());
        }

        @JavascriptInterface
        public void salvarArquivoBase64(final String nome, final String tipo, final String base64) {
            pedirLocalParaSalvar(nome, tipo, Base64.decode(base64, Base64.DEFAULT));
        }

        /** Chamado pelo site para compartilhar um PDF ou JPEG (WhatsApp, e-mail, Drive...). */
        @JavascriptInterface
        public void compartilharArquivo(final String nome, final String tipo, final String base64) {
            final byte[] dados = Base64.decode(base64, Base64.DEFAULT);
            runOnUiThread(() -> compartilhar(nome, tipo, dados));
        }

        /** Imprime um comprovante (HTML) pelo serviço de impressão do Android (Wi-Fi, Bluetooth ou PDF). */
        @JavascriptInterface
        public void imprimirHtml(final String titulo, final String html, final int larguraMm) {
            runOnUiThread(() -> imprimir(titulo, html, larguraMm));
        }

        @JavascriptInterface
        public int versaoApp() {
            return versaoInstalada();
        }
    }

    private void compartilhar(String nome, String tipo, byte[] dados) {
        try {
            File pasta = ArquivoProvider.pasta(this);
            File[] antigos = pasta.listFiles();
            if (antigos != null) {
                for (File f : antigos) {
                    if (System.currentTimeMillis() - f.lastModified() > 24L * 60 * 60 * 1000) {
                        f.delete(); // limpa arquivos compartilhados há mais de 1 dia
                    }
                }
            }
            String seguro = nome.replaceAll("[^A-Za-z0-9._-]", "_");
            File arquivo = new File(pasta, seguro);
            try (FileOutputStream saida = new FileOutputStream(arquivo)) {
                saida.write(dados);
            }
            Uri uri = ArquivoProvider.uriPara(this, arquivo);
            Intent envio = new Intent(Intent.ACTION_SEND);
            envio.setType(tipo);
            envio.putExtra(Intent.EXTRA_STREAM, uri);
            envio.putExtra(Intent.EXTRA_SUBJECT, nome);
            envio.setClipData(ClipData.newRawUri(nome, uri));
            envio.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(Intent.createChooser(envio, "Compartilhar " + nome));
        } catch (Exception e) {
            web.evaluateJavascript("aviso('Não foi possível compartilhar o arquivo')", null);
        }
    }

    private void pedirLocalParaSalvar(final String nome, final String tipo, final byte[] dados) {
        runOnUiThread(() -> {
            arquivoPendente = dados;
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(tipo);
            intent.putExtra(Intent.EXTRA_TITLE, nome);
            startActivityForResult(intent, REQ_SALVAR);
        });
    }

    @Override
    protected void onActivityResult(int codigo, int resultado, Intent dados) {
        super.onActivityResult(codigo, resultado, dados);
        if (codigo == REQ_ARQUIVO) {
            if (escolhaArquivoPendente == null) return;
            Uri[] escolhidos = null;
            if (resultado == RESULT_OK && dados != null) {
                ClipData clip = dados.getClipData();
                if (clip != null && clip.getItemCount() > 0) {
                    escolhidos = new Uri[clip.getItemCount()];
                    for (int i = 0; i < clip.getItemCount(); i++) escolhidos[i] = clip.getItemAt(i).getUri();
                } else if (dados.getData() != null) {
                    escolhidos = new Uri[] { dados.getData() };
                }
            }
            escolhaArquivoPendente.onReceiveValue(escolhidos);
            escolhaArquivoPendente = null;
            return;
        }
        if (codigo != REQ_SALVAR || resultado != RESULT_OK || dados == null || dados.getData() == null
                || arquivoPendente == null) {
            return;
        }
        try (OutputStream saida = getContentResolver().openOutputStream(dados.getData())) {
            if (saida != null) {
                saida.write(arquivoPendente);
                web.evaluateJavascript("aviso('Arquivo salvo com sucesso')", null);
            }
        } catch (Exception e) {
            web.evaluateJavascript("aviso('Erro ao salvar o arquivo')", null);
        } finally {
            arquivoPendente = null;
        }
    }

    // ------------------------------------------------------------------ Atualização automática do APK

    @SuppressWarnings("deprecation")
    private int versaoInstalada() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? (int) info.getLongVersionCode() : info.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    /** Consulta a última versão publicada no GitHub (Releases) e, se for mais nova, oferece baixar. */
    private void verificarNovaVersao() {
        final String repo = getString(R.string.github_repo);
        new Thread(() -> {
            HttpURLConnection con = null;
            try {
                con = (HttpURLConnection) new URL("https://api.github.com/repos/" + repo + "/releases/latest").openConnection();
                con.setRequestProperty("Accept", "application/vnd.github+json");
                con.setConnectTimeout(10000);
                con.setReadTimeout(10000);
                if (con.getResponseCode() != 200) {
                    return;
                }
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                try (InputStream in = con.getInputStream()) {
                    byte[] b = new byte[8192];
                    int n;
                    while ((n = in.read(b)) > 0) {
                        buffer.write(b, 0, n);
                    }
                }
                JSONObject json = new JSONObject(buffer.toString("UTF-8"));
                String tag = json.optString("tag_name", "");
                String numero = tag.replaceAll("[^0-9]", ""); // "v12" -> "12"
                if (numero.isEmpty()) {
                    return;
                }
                final int ultima = Integer.parseInt(numero);
                if (ultima > versaoInstalada()) {
                    // Usa o primeiro arquivo .apk publicado na versão (não depende do nome do arquivo)
                    String encontrado = "https://github.com/" + repo + "/releases/latest";
                    org.json.JSONArray arquivos = json.optJSONArray("assets");
                    if (arquivos != null) {
                        for (int i = 0; i < arquivos.length(); i++) {
                            JSONObject a = arquivos.getJSONObject(i);
                            if (a.optString("name", "").toLowerCase().endsWith(".apk")) {
                                encontrado = a.optString("browser_download_url", encontrado);
                                break;
                            }
                        }
                    }
                    final String link = encontrado;
                    runOnUiThread(() -> oferecerAtualizacao(ultima, link));
                }
            } catch (Exception ignorado) {
                // sem internet ou sem versões publicadas: tenta na próxima abertura
            } finally {
                if (con != null) {
                    con.disconnect();
                }
            }
        }).start();
    }

    private void oferecerAtualizacao(int versao, final String link) {
        if (isFinishing()) {
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Nova versão do app")
                .setMessage("A versão " + versao + " do Frango Love está disponível (instalada: "
                        + versaoInstalada() + ").\n\nToque em Atualizar: o app baixa a versão nova e o Android "
                        + "pergunta se deseja substituir o app atual.")
                .setPositiveButton("Atualizar", (d, w) -> baixarEInstalar(link, versao))
                .setNegativeButton("Depois", null)
                .show();
    }

    // ------------------------------------------------------------------ Baixar e instalar dentro do app

    private boolean podeInstalar() {
        return getPackageManager().canRequestPackageInstalls();
    }

    private void baixarEInstalar(final String link, final int versao) {
        if (!podeInstalar()) {
            // Primeira vez: o Android exige permitir que este app instale atualizações
            linkAtualizacaoPendente = link;
            versaoAtualizacaoPendente = versao;
            new AlertDialog.Builder(this)
                    .setTitle("Permitir atualizações")
                    .setMessage("Na próxima tela, ative \"Permitir desta fonte\" para o Frango Love e volte. "
                            + "Isso só é pedido uma vez.")
                    .setPositiveButton("Continuar", (d, w) -> {
                        try {
                            startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:" + getPackageName())));
                        } catch (Exception e) {
                            abrirNoNavegador(link);
                        }
                    })
                    .setNegativeButton("Cancelar", (d, w) -> linkAtualizacaoPendente = null)
                    .show();
            return;
        }

        final AlertDialog progresso = new AlertDialog.Builder(this)
                .setTitle("Atualizando para a versão " + versao)
                .setMessage("Baixando…")
                .setCancelable(false)
                .show();

        new Thread(() -> {
            HttpURLConnection con = null;
            try {
                File destino = new File(ArquivoProvider.pasta(this), "FRANGOLOVE-atualizacao.apk");
                String endereco = link;
                // Segue os redirecionamentos do GitHub manualmente (podem trocar de servidor)
                for (int i = 0; i < 6; i++) {
                    con = (HttpURLConnection) new URL(endereco).openConnection();
                    con.setInstanceFollowRedirects(false);
                    con.setConnectTimeout(15000);
                    con.setReadTimeout(30000);
                    int codigo = con.getResponseCode();
                    if (codigo >= 300 && codigo < 400 && con.getHeaderField("Location") != null) {
                        endereco = new URL(new URL(endereco), con.getHeaderField("Location")).toString();
                        con.disconnect();
                        continue;
                    }
                    if (codigo != 200) {
                        throw new Exception("o servidor respondeu " + codigo);
                    }
                    break;
                }
                final long total = con.getContentLengthLong();
                try (InputStream in = con.getInputStream(); FileOutputStream out = new FileOutputStream(destino)) {
                    byte[] b = new byte[16384];
                    long lidos = 0;
                    int n;
                    int ultimoPct = -1;
                    while ((n = in.read(b)) > 0) {
                        out.write(b, 0, n);
                        lidos += n;
                        if (total > 0) {
                            final int pct = (int) (lidos * 100 / total);
                            if (pct != ultimoPct) {
                                ultimoPct = pct;
                                runOnUiThread(() -> progresso.setMessage("Baixando… " + pct + "%"));
                            }
                        }
                    }
                }
                runOnUiThread(() -> {
                    progresso.dismiss();
                    abrirInstalador(destino);
                });
            } catch (Exception e) {
                final String erro = e.getMessage();
                runOnUiThread(() -> {
                    progresso.dismiss();
                    new AlertDialog.Builder(this)
                            .setTitle("Não foi possível baixar")
                            .setMessage("Erro: " + erro + "\n\nVerifique a internet e tente de novo, ou baixe pelo navegador.")
                            .setPositiveButton("Baixar pelo navegador", (d, w) -> abrirNoNavegador(link))
                            .setNegativeButton("Fechar", null)
                            .show();
                });
            } finally {
                if (con != null) {
                    con.disconnect();
                }
            }
        }).start();
    }

    private void abrirInstalador(File apk) {
        try {
            Intent instalar = new Intent(Intent.ACTION_VIEW);
            instalar.setDataAndType(ArquivoProvider.uriPara(this, apk), "application/vnd.android.package-archive");
            instalar.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(instalar);
        } catch (Exception e) {
            web.evaluateJavascript("aviso('Não foi possível abrir o instalador')", null);
        }
    }
}
