package com.empresa.ponto;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * O app abre o site do ponto (hospedado no GitHub Pages) em tela cheia.
 * Os dados ficam na planilha do Google, então o que é registrado aqui aparece no site e vice-versa.
 *
 * Para trocar o endereço do site, edite "site_url" em res/values/strings.xml.
 */
public class MainActivity extends Activity {

    private static final int REQ_SALVAR = 1;

    private WebView web;
    private String siteUrl;
    private String conteudoPendente;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Mantém a tela ligada (ideal para tablet fixo de ponto)
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        siteUrl = getString(R.string.site_url);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        web.addJavascriptInterface(new Ponte(), "AndroidPonto");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri destino = request.getUrl();
                Uri site = Uri.parse(siteUrl);
                if (destino.getHost() != null && destino.getHost().equals(site.getHost())) {
                    return false; // páginas do próprio site abrem no app
                }
                // Outros links (ex.: a planilha do Google) abrem no navegador
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, destino));
                } catch (Exception ignorado) {
                    // nenhum app para abrir o link
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    mostrarSemConexao();
                }
            }
        });

        if (savedInstanceState != null) {
            web.restoreState(savedInstanceState);
        } else {
            web.loadUrl(siteUrl);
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

    /** Chamado pelo site (window.AndroidPonto.salvarArquivo) para salvar as planilhas CSV. */
    private class Ponte {
        @JavascriptInterface
        public void salvarArquivo(final String nome, final String conteudo) {
            runOnUiThread(() -> {
                conteudoPendente = conteudo;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("text/csv");
                intent.putExtra(Intent.EXTRA_TITLE, nome);
                startActivityForResult(intent, REQ_SALVAR);
            });
        }
    }

    @Override
    protected void onActivityResult(int codigo, int resultado, Intent dados) {
        super.onActivityResult(codigo, resultado, dados);
        if (codigo != REQ_SALVAR || resultado != RESULT_OK || dados == null || dados.getData() == null
                || conteudoPendente == null) {
            return;
        }
        try (OutputStream saida = getContentResolver().openOutputStream(dados.getData())) {
            if (saida != null) {
                saida.write(new byte[]{(byte) 0xEF, (byte) 0xBB, (byte) 0xBF});
                saida.write(conteudoPendente.getBytes(StandardCharsets.UTF_8));
                web.evaluateJavascript("aviso('Arquivo salvo com sucesso')", null);
            }
        } catch (Exception e) {
            web.evaluateJavascript("aviso('Erro ao salvar o arquivo')", null);
        } finally {
            conteudoPendente = null;
        }
    }
}
