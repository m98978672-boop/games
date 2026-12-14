package com.antiblock.app.ui;

import android.content.Context;
import android.view.View;
import android.widget.AdapterView;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.Spinner;
import android.widget.TextView;

import com.antiblock.app.Engine;
import com.antiblock.app.MainActivity;
import com.antiblock.app.data.Prefs;
import com.antiblock.app.logic.Catalog;
import com.antiblock.app.logic.MethodLogic;
import com.antiblock.app.model.Service;

import java.util.ArrayList;
import java.util.List;

/**
 * Настройки: порядок открытия, таймаут, любимый сервис, ретранслятор,
 * свои MTProto-прокси и свои сервисы. Всё хранится на устройстве.
 */
public final class SettingsSection implements Section {

    private final MainActivity host;
    private final LinearLayout root;
    private final LinearLayout proxyList;
    private final LinearLayout serviceList;
    private final Spinner favSpinner;
    private final TextView storage;
    private boolean binding;

    public SettingsSection(MainActivity host) {
        this.host = host;
        Context c = host;
        root = Ui.column(c);
        proxyList = Ui.column(c);
        serviceList = Ui.column(c);
        favSpinner = Ui.spinner(c, new ArrayList<String>());
        storage = Ui.status(c, storageText());

        Ui.add(root, buildPrefs(), 0);
        Ui.add(root, buildProxies(), 10);
        Ui.add(root, buildServices(), 10);
        Ui.add(root, buildStorage(), 10);

        rebuildProxies();
        rebuildServices();
        bindFav();
    }

    @Override
    public String id() {
        return "settings";
    }

    @Override
    public String title() {
        return "⚙ Настройки";
    }

    @Override
    public View view() {
        return root;
    }

    @Override
    public void onShow() {
        rebuildProxies();
        rebuildServices();
        bindFav();
        storage.setText(storageText());
    }

    private Prefs prefs() {
        return host.engine().prefs;
    }

    private void save() {
        prefs().save(host.engine().store);
        host.refreshStatus();
    }

    private String storageText() {
        boolean secure = host.engine().store.isSecure();
        if (secure && !host.engine().store.selfTest()) {
            return "⚠ Ключ шифрования не прошёл проверку — настройки могут не читаться. Сбрось всё и настрой заново.";
        }
        return secure
                ? "🔒 Настройки зашифрованы (AES-GCM-256): ключ лежит в Android Keystore и не покидает устройство."
                : "⚠ Android Keystore недоступен: настройки хранятся на устройстве без шифрования.";
    }

    // ─── Основные настройки ────────────────────────────────────────────────

    private View buildPrefs() {
        Context c = host;
        LinearLayout panel = Ui.panel(c, "⚙ Настройки открытия");

        Ui.add(panel, toggle(c, "Сначала пробовать установленное приложение", prefs().appFirst,
                new BoolListener() {
                    @Override
                    public void set(boolean value) {
                        prefs().appFirst = value;
                    }
                }), 8);
        Ui.add(panel, toggle(c, "Спрашивать, чем открыть (выбор браузера)", prefs().chooser,
                new BoolListener() {
                    @Override
                    public void set(boolean value) {
                        prefs().chooser = value;
                    }
                }), 4);
        Ui.add(panel, toggle(c, "Проверять способы автоматически при запуске", prefs().autoCheck,
                new BoolListener() {
                    @Override
                    public void set(boolean value) {
                        prefs().autoCheck = value;
                    }
                }), 4);
        Ui.add(panel, toggle(c, "Видео YouTube сначала пробовать во встроенном плеере", prefs().playerFirst,
                new BoolListener() {
                    @Override
                    public void set(boolean value) {
                        prefs().playerFirst = value;
                    }
                }), 4);

        final TextView timeoutLabel = Ui.text(c, "Таймаут проверки способа: " + prefs().timeout + " с", Ui.INK, 14);
        Ui.add(panel, timeoutLabel, 12);
        SeekBar bar = new SeekBar(c);
        bar.setMax(13);
        bar.setProgress(prefs().timeout - 2);
        bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                prefs().timeout = Prefs.clampTimeout(progress + 2);
                timeoutLabel.setText("Таймаут проверки способа: " + prefs().timeout + " с");
                if (fromUser) save();
            }

            @Override
            public void onStartTrackingTouch(SeekBar seekBar) { }

            @Override
            public void onStopTrackingTouch(SeekBar seekBar) { }
        });
        Ui.add(panel, bar, 4);

        Ui.add(panel, Ui.text(c, "Любимый сервис (кнопка в шапке):", Ui.INK, 14), 12);
        favSpinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                if (binding) return;
                List<Service> all = host.engine().services();
                prefs().fav = position > 0 && position - 1 < all.size() ? all.get(position - 1).id : "";
                save();
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) { }
        });
        Ui.add(panel, favSpinner, 4);

        Ui.add(panel, Ui.text(c, "Ретранслятор (Supabase) — крайний способ:", Ui.INK, 14), 12);
        final EditText relay = Ui.input(c, Catalog.DEFAULT_RELAY_BASE, false);
        relay.setText(prefs().relay);
        Ui.add(panel, relay, 4);
        Ui.Flow row = Ui.flow(c);
        row.addView(Ui.button(c, "Сохранить", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                String value = relay.getText().toString().trim();
                if (!value.isEmpty() && !value.startsWith("https://")) {
                    host.toast("Адрес ретранслятора должен начинаться с https://");
                    return;
                }
                prefs().relay = value;
                save();
                host.toast(value.isEmpty() ? "Ретранслятор выключен" : "Ретранслятор сохранён");
            }
        }));
        row.addView(Ui.button(c, "Выключить", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                relay.setText("");
                prefs().relay = "";
                save();
                host.toast("Ретранслятор выключен");
            }
        }));
        Ui.add(panel, row, 6);
        return panel;
    }

    private interface BoolListener {
        void set(boolean value);
    }

    private CheckBox toggle(Context c, String label, boolean checked, final BoolListener listener) {
        CheckBox box = Ui.check(c, label, checked);
        box.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override
            public void onCheckedChanged(CompoundButton button, boolean value) {
                listener.set(value);
                save();
            }
        });
        return box;
    }

    /** Список сервисов в «любимом» и текущий выбор. */
    private void bindFav() {
        binding = true;
        List<String> items = new ArrayList<String>();
        items.add("— не выбран —");
        int selected = 0;
        List<Service> all = host.engine().services();
        for (int i = 0; i < all.size(); i++) {
            items.add(all.get(i).name);
            if (all.get(i).id.equals(prefs().fav)) selected = i + 1;
        }
        Ui.fill(favSpinner, items);
        favSpinner.setSelection(selected);
        binding = false;
    }

    // ─── Свои прокси ───────────────────────────────────────────────────────

    private View buildProxies() {
        Context c = host;
        LinearLayout panel = Ui.panel(c, "Свои MTProto-прокси для Telegram");
        Ui.add(panel, Ui.hint(c, "Формат: tg://proxy?server=…&port=…&secret=… Подойдёт и ссылка t.me/proxy?… — "
                + "она приведётся к нужному виду. Свои прокси в карточке Telegram идут первыми."), 8);
        Ui.add(panel, proxyList, 8);
        final EditText input = Ui.input(c, "tg://proxy?server=…&port=…&secret=…", false);
        Ui.add(panel, input, 8);
        Ui.add(panel, Ui.button(c, "➕ Добавить прокси", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                addProxy(input);
            }
        }), 8);
        return panel;
    }

    private void addProxy(EditText input) {
        String norm = MethodLogic.normUserProxy(input.getText().toString());
        if (norm.isEmpty()) {
            host.toast("Это не похоже на MTProto-прокси");
            return;
        }
        if (prefs().proxies.contains(norm)) {
            host.toast("Такой прокси уже есть");
            return;
        }
        prefs().proxies.add(norm);
        save();
        input.setText("");
        rebuildProxies();
        host.toast("Прокси добавлен — он первый в карточке Telegram");
    }

    private void rebuildProxies() {
        proxyList.removeAllViews();
        if (prefs().proxies.isEmpty()) {
            Ui.add(proxyList, Ui.hint(host, "Пока нет своих прокси — работают автопрокси."), 4);
            return;
        }
        for (int i = 0; i < prefs().proxies.size(); i++) {
            final int index = i;
            LinearLayout row = Ui.row(host);
            TextView text = Ui.text(host, prefs().proxies.get(i), Ui.INK, 13);
            row.addView(text, Ui.grow());
            row.addView(Ui.button(host, "✕", false, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    prefs().proxies.remove(index);
                    save();
                    rebuildProxies();
                }
            }));
            Ui.add(proxyList, row, 6);
        }
    }

    // ─── Свои сервисы ──────────────────────────────────────────────────────

    private View buildServices() {
        Context c = host;
        LinearLayout panel = Ui.panel(c, "Свои сервисы");
        Ui.add(panel, Ui.hint(c, "Добавь сайт, который не открывается: приложение будет проверять адреса "
                + "и открывать первый рабочий. Нужен хотя бы один адрес с https:// или http://."), 8);
        Ui.add(panel, serviceList, 8);
        final EditText name = Ui.input(c, "Название (например, «Мой блог»)", false);
        Ui.add(panel, name, 8);
        final EditText urls = Ui.input(c, "Адреса, по одному на строку", true);
        Ui.add(panel, urls, 8);
        Ui.add(panel, Ui.button(c, "➕ Добавить сервис", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                addService(name, urls);
            }
        }), 8);
        return panel;
    }

    private void addService(EditText name, EditText urls) {
        String title = name.getText().toString().trim();
        List<String> list = new ArrayList<String>();
        for (String line : urls.getText().toString().split("\\r?\\n")) {
            String url = line.trim();
            if (url.startsWith("https://") || url.startsWith("http://")) list.add(url);
        }
        if (title.isEmpty()) {
            host.toast("Введи название сервиса");
            return;
        }
        if (list.isEmpty()) {
            host.toast("Нужен хотя бы один адрес с https:// или http://");
            return;
        }
        host.engine().addCustom(title, "🔗", list);
        name.setText("");
        urls.setText("");
        rebuildServices();
        host.toast("Сервис добавлен — он внизу главной страницы");
    }

    private void rebuildServices() {
        serviceList.removeAllViews();
        List<Service> all = host.engine().services();
        boolean any = false;
        for (Service svc : all) {
            if (!svc.custom) continue;
            any = true;
            Ui.add(serviceList, Ui.text(host, "🔗 " + svc.name + " (" + svc.methods.size() + " адр.)", Ui.INK, 14), 6);
        }
        if (!any) Ui.add(serviceList, Ui.hint(host, "Пока нет своих сервисов."), 4);
    }

    // ─── Хранилище ─────────────────────────────────────────────────────────

    private View buildStorage() {
        Context c = host;
        LinearLayout panel = Ui.panel(c, "Хранилище");
        Ui.add(panel, storage, 8);
        Ui.add(panel, Ui.button(c, "🗑 Сбросить всё", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                host.confirm("Сбросить всё?", "Настройки, свои сервисы и кэши будут удалены. Отменить это нельзя.",
                        new Runnable() {
                            @Override
                            public void run() {
                                host.engine().resetAll();
                                host.toast("Сброшено");
                                host.rebuildUi();
                            }
                        });
            }
        }), 10);
        return panel;
    }
}
