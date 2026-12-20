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
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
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
            Uri uri = ArquivoProvider.uriPara(arquivo);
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
                        + versaoInstalada() + ").\n\nToque em Atualizar, aguarde o download e abra o arquivo para instalar.")
                .setPositiveButton("Atualizar", (d, w) -> abrirNoNavegador(link))
                .setNegativeButton("Depois", null)
                .show();
    }
}
