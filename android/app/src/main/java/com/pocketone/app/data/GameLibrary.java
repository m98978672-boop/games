package com.pocketone.app.data;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.text.TextUtils;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Поиск образов игр и запуск их в нужном эмуляторе.
 * Никакого интернета: только файлы пользователя (MediaStore + выбранная вручную папка).
 */
public final class GameLibrary {

    public static final class Game {
        public final String title;
        public final Uri uri;
        public final String ext;
        public final long sizeBytes;
        public final String emulatorPkg;

        Game(String title, Uri uri, String ext, long sizeBytes, String emulatorPkg) {
            this.title = title;
            this.uri = uri;
            this.ext = ext;
            this.sizeBytes = sizeBytes;
            this.emulatorPkg = emulatorPkg;
        }

        public String subtitle() {
            String emu = Catalog.emulatorName(emulatorPkg);
            String size = humanSize(sizeBytes);
            return emu + " · " + ext.toUpperCase(Locale.US) + (size.isEmpty() ? "" : " · " + size);
        }
    }

    private static final String[] EXTENSIONS = {
            "iso", "chd", "cso", "pbp", "cue", "bin", "rvz", "wbfs", "gcm",
            "nds", "gba", "gbc", "gb", "n64", "z64", "v64", "nes", "sfc", "smc", "md", "gen", "32x"
    };

    private GameLibrary() {
    }

    public static List<Game> scan(Context context, Uri treeUri) {
        List<Game> games = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        if (treeUri != null) {
            try {
                collectFromTree(context.getContentResolver(), treeUri, games, seen, 0);
            } catch (Exception ignored) {
                // дерево могло потерять разрешение — просто пойдём в MediaStore
            }
        }
        try {
            scanMediaStore(context, games, seen);
        } catch (Exception ignored) {
            // на Android 13+ доступ к «прочим файлам» закрыт: работает только выбранная папка
        }
        return games;
    }

    private static void scanMediaStore(Context context, List<Game> out, Set<String> seen) {
        ContentResolver resolver = context.getContentResolver();
        Uri base = MediaStore.Files.getContentUri("external");
        String[] projection = {
                MediaStore.Files.FileColumns._ID,
                MediaStore.Files.FileColumns.DISPLAY_NAME,
                MediaStore.Files.FileColumns.SIZE
        };
        StringBuilder selection = new StringBuilder();
        String[] args = new String[EXTENSIONS.length];
        for (int i = 0; i < EXTENSIONS.length; i++) {
            if (i > 0) selection.append(" OR ");
            selection.append(MediaStore.Files.FileColumns.DISPLAY_NAME).append(" LIKE ?");
            args[i] = "%." + EXTENSIONS[i];
        }
        try (Cursor cursor = resolver.query(base, projection, "(" + selection + ")", args, null)) {
            if (cursor == null) return;
            int idCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns._ID);
            int nameCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.DISPLAY_NAME);
            int sizeCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.SIZE);
            while (cursor.moveToNext()) {
                Uri uri = ContentUris.withAppendedId(base, cursor.getLong(idCol));
                add(out, seen, cursor.getString(nameCol), uri, sizeCol < 0 ? 0 : cursor.getLong(sizeCol));
            }
        }
    }

    private static void collectFromTree(ContentResolver resolver, Uri treeUri, List<Game> out,
                                        Set<String> seen, int depth) {
        if (depth > 3) return;
        String rootId = DocumentsContract.getTreeDocumentId(treeUri);
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, rootId);
        collectChildren(resolver, treeUri, children, out, seen, depth);
    }

    private static void collectChildren(ContentResolver resolver, Uri treeUri, Uri childrenUri,
                                        List<Game> out, Set<String> seen, int depth) {
        String[] projection = {
                DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE,
                DocumentsContract.Document.COLUMN_SIZE
        };
        try (Cursor cursor = resolver.query(childrenUri, projection, null, null, null)) {
            if (cursor == null) return;
            int idCol = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DOCUMENT_ID);
            int nameCol = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
            int mimeCol = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_MIME_TYPE);
            int sizeCol = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_SIZE);
            while (cursor.moveToNext()) {
                String docId = cursor.getString(idCol);
                String name = cursor.getString(nameCol);
                String mime = cursor.getString(mimeCol);
                long size = cursor.isNull(sizeCol) ? 0 : cursor.getLong(sizeCol);
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    Uri sub = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, docId);
                    collectChildren(resolver, treeUri, sub, out, seen, depth + 1);
                } else {
                    Uri uri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                    add(out, seen, name, uri, size);
                }
            }
        }
    }

    private static void add(List<Game> out, Set<String> seen, String displayName, Uri uri, long size) {
        if (TextUtils.isEmpty(displayName)) return;
        String ext = Catalog.extensionOf(displayName);
        if (!Catalog.isRom(ext)) return;
        String key = uri.toString();
        if (!seen.add(key)) return;
        String title = displayName.substring(0, displayName.length() - ext.length() - 1)
                .replace('_', ' ')
                .replace('-', ' ')
                .trim();
        out.add(new Game(title, uri, ext, size, Catalog.emulatorPackage(ext)));
    }

    public static void launch(Context context, Game game) {
        Intent view = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(game.uri, "application/octet-stream")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if (!(context instanceof Activity)) view.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        if (!game.emulatorPkg.isEmpty()) {
            Intent targeted = new Intent(view).setPackage(game.emulatorPkg);
            if (tryStart(context, targeted)) return;
        }
        if (tryStart(context, view)) return;

        if (!game.emulatorPkg.isEmpty()) {
            Intent open = context.getPackageManager().getLaunchIntentForPackage(game.emulatorPkg);
            if (open != null && tryStart(context, open)) {
                toast(context, "Откройте образ вручную внутри эмулятора");
                return;
            }
            openStore(context, game.emulatorPkg);
            return;
        }
        toast(context, "Нет приложения для ." + game.emulatorPkg);
    }

    private static boolean tryStart(Context context, Intent intent) {
        try {
            context.startActivity(intent);
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            return false;
        }
    }

    private static void openStore(Context context, String pkg) {
        Intent market = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkg));
        if (!(context instanceof Activity)) market.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (!tryStart(context, market)) {
            Intent web = new Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + pkg));
            if (!(context instanceof Activity)) web.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            tryStart(context, web);
        }
    }

    private static void toast(Context context, String text) {
        Toast.makeText(context, text, Toast.LENGTH_LONG).show();
    }

    public static String humanSize(long bytes) {
        if (bytes <= 0) return "";
        double mb = bytes / (1024.0 * 1024.0);
        if (mb < 1) return "< 1 МБ";
        if (mb < 1024) return String.format(Locale.US, "%.0f МБ", mb);
        return String.format(Locale.US, "%.1f ГБ", mb / 1024.0);
    }
}
