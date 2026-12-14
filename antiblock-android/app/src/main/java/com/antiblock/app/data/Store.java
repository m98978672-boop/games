package com.antiblock.app.data;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.util.Log;

import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Хранилище настроек и кэшей — вместо localStorage страницы.
 *
 * Значения лежат в SharedPreferences зашифрованными AES-GCM-256. Ключ живёт в
 * Android Keystore и не покидает устройство: даже вытащив файл настроек,
 * без ключа ничего не прочитать. Формат тот же, что был на странице:
 * «enc:v1:» + base64(IV + шифротекст). Если Keystore недоступен, данные
 * хранятся открытым текстом — но по-прежнему только на устройстве.
 */
public final class Store {

    private static final String TAG = "AntiblockStore";
    private static final String PREFS = "antiblock_store";
    private static final String ALIAS = "antiblock_data";
    private static final String PREFIX = "enc:v1:";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    private final SharedPreferences prefs;
    private final SecretKey key;

    public Store(Context context) {
        prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        SecretKey k = null;
        try {
            k = loadOrCreateKey();
        } catch (Exception e) {
            Log.w(TAG, "Keystore недоступен: " + e);
        }
        key = k;
    }

    /** true — данные шифруются. */
    public boolean isSecure() {
        return key != null;
    }

    /** Расшифрованное значение или null, если его нет или ключ не подошёл. */
    public String read(String name) {
        String raw = prefs.getString(name, null);
        if (raw == null) return null;
        if (!raw.startsWith(PREFIX)) return raw;
        if (key == null) return null;
        try {
            byte[] all = Base64.decode(raw.substring(PREFIX.length()), Base64.NO_WRAP | Base64.URL_SAFE);
            if (all.length <= IV_BYTES) return null;
            byte[] iv = new byte[IV_BYTES];
            System.arraycopy(all, 0, iv, 0, IV_BYTES);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            byte[] plain = cipher.doFinal(all, IV_BYTES, all.length - IV_BYTES);
            return new String(plain, "UTF-8");
        } catch (Exception e) {
            Log.w(TAG, "не расшифровалось «" + name + "»: " + e);
            return null;
        }
    }

    public void write(String name, String value) {
        String raw = value;
        if (key != null) {
            try {
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, key);
                byte[] iv = cipher.getIV();
                byte[] ct = cipher.doFinal(value.getBytes("UTF-8"));
                byte[] all = new byte[iv.length + ct.length];
                System.arraycopy(iv, 0, all, 0, iv.length);
                System.arraycopy(ct, 0, all, iv.length, ct.length);
                raw = PREFIX + Base64.encodeToString(all, Base64.NO_WRAP | Base64.URL_SAFE);
            } catch (Exception e) {
                Log.w(TAG, "не зашифровалось «" + name + "»: " + e);
                raw = value;
            }
        }
        prefs.edit().putString(name, raw).apply();
    }

    public void remove(String name) {
        prefs.edit().remove(name).apply();
    }

    /** Стереть всё: настройки, свои сервисы и кэши. */
    public void clear() {
        prefs.edit().clear().apply();
    }

    /** Зашифровать и расшифровать пробу — для самопроверки и строки статуса. */
    public boolean selfTest() {
        if (key == null) return false;
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key);
            byte[] iv = cipher.getIV();
            byte[] ct = cipher.doFinal("проба".getBytes("UTF-8"));
            Cipher back = Cipher.getInstance("AES/GCM/NoPadding");
            back.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            return "проба".equals(new String(back.doFinal(ct), "UTF-8"));
        } catch (Exception e) {
            Log.w(TAG, "самопроверка шифрования не прошла: " + e);
            return false;
        }
    }

    private static SecretKey loadOrCreateKey() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null, null);
        KeyStore.Entry entry = ks.getEntry(ALIAS, null);
        if (entry instanceof KeyStore.SecretKeyEntry) {
            return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
        }
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        return generator.generateKey();
    }
}
