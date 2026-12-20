package com.empresa.ponto;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Entrega aos outros apps (WhatsApp, e-mail, Drive...) os arquivos que o usuário escolheu compartilhar.
 * Só dá acesso a arquivos da pasta temporária "compartilhar" do app, e só com permissão concedida
 * na hora do compartilhamento.
 */
public class ArquivoProvider extends ContentProvider {

    public static File pasta(android.content.Context ctx) {
        File dir = new File(ctx.getCacheDir(), "compartilhar");
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return dir;
    }

    /** Endereço content:// do arquivo (a autoridade é "<id do app>.arquivos", definida no AndroidManifest). */
    public static Uri uriPara(android.content.Context ctx, File arquivo) {
        return Uri.parse("content://" + ctx.getPackageName() + ".arquivos/" + Uri.encode(arquivo.getName()));
    }

    private File arquivoDe(Uri uri) throws FileNotFoundException {
        String nome = uri.getLastPathSegment();
        if (nome == null || nome.contains("/") || nome.contains("..")) {
            throw new FileNotFoundException("Arquivo inválido");
        }
        File f = new File(pasta(getContext()), nome);
        if (!f.exists()) {
            throw new FileNotFoundException(nome);
        }
        return f;
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String modo) throws FileNotFoundException {
        return ParcelFileDescriptor.open(arquivoDe(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public String getType(Uri uri) {
        String nome = String.valueOf(uri.getLastPathSegment()).toLowerCase();
        if (nome.endsWith(".pdf")) {
            return "application/pdf";
        }
        if (nome.endsWith(".jpg") || nome.endsWith(".jpeg")) {
            return "image/jpeg";
        }
        if (nome.endsWith(".apk")) {
            return "application/vnd.android.package-archive";
        }
        if (nome.endsWith(".csv")) {
            return "text/csv";
        }
        return "application/octet-stream";
    }

    @Override
    public Cursor query(Uri uri, String[] projecao, String selecao, String[] args, String ordem) {
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        try {
            File f = arquivoDe(uri);
            c.addRow(new Object[]{f.getName(), f.length()});
        } catch (FileNotFoundException ignorado) {
            // devolve vazio
        }
        return c;
    }

    @Override
    public Uri insert(Uri uri, ContentValues valores) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selecao, String[] args) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues valores, String selecao, String[] args) {
        return 0;
    }
}
