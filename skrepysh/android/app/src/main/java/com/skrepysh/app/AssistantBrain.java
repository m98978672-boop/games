package com.skrepysh.app;

import android.Manifest;
import android.app.AppOpsManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.Random;

/**
 * Мозг Скрепыша — локальный автономный «ИИ» без интернета, серверов и ключей.
 * Наблюдает обстановку на телефоне (какое приложение открыто, рабочий стол это
 * или игра/документ, час ночи или утро, энергосбережение, чего не хватает
 * в настройках, есть ли скачанное обновление) и сам решает, что подсказать,
 * когда и каким тоном. Учится на кнопках 👍/👎: отвергнутые темы показывает реже,
 * полезные — чаще. Всё хранится только в SharedPreferences на телефоне.
 */
public class AssistantBrain {
    public static final int MOOD_IDLE = 0, MOOD_HAPPY = 1, MOOD_THINK = 2, MOOD_SLEEPY = 3;

    public static class Tip {
        public String topic;
        public String text;
        public int mood = MOOD_IDLE;
        public int priority;
        public Tip(String topic, String text, int mood, int priority) {
            this.topic = topic; this.text = text; this.mood = mood; this.priority = priority;
        }
    }

    public static class Ctx {
        public String fgPackage = "";
        public String fgLabel = "";
        public String fgCategory = "";
        public boolean isHome = true;
        public boolean assistantRunning = false;
        public boolean assistantPaused = false;
        public boolean overlay = false;
        public boolean notifications = true;
        public boolean usage = false;
        public boolean updatePending = false;
        public String updateName = "";
        public boolean powerSave = false;
        public int hour = 12;
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("skrepysh", Context.MODE_PRIVATE);
    }

    public static boolean hasUsageAccess(Context c) {
        try {
            AppOpsManager ops = (AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
            if (ops == null) return false;
            int mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(), c.getPackageName());
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }

    public static Ctx buildContext(Context c) {
        Ctx x = new Ctx();
        SharedPreferences p = prefs(c);
        x.hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        x.overlay = Settings.canDrawOverlays(c);
        x.usage = hasUsageAccess(c);
        x.assistantRunning = p.getBoolean("running", false);
        x.assistantPaused = p.getBoolean("paused", false);
        x.updatePending = Updater.pendingFile(c) != null;
        x.updateName = Updater.pendingName(c);
        if (Build.VERSION.SDK_INT >= 33) {
            x.notifications = c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED;
        }
        try {
            PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
            x.powerSave = pm != null && pm.isPowerSaveMode();
        } catch (Exception ignored) { }
        return x;
    }

    /** События жизни телефона: мозг запоминает, что происходит. */
    public static void observe(Context c, String event) {
        if (event == null) return;
        SharedPreferences p = prefs(c);
        String key = "clippy_event_" + event;
        p.edit().putInt(key, p.getInt(key, 0) + 1).apply();
    }

    /** 👍/👎 с главного экрана: мозг подстраивает темы под пользователя. */
    public static void feedback(Context c, boolean useful) {
        SharedPreferences p = prefs(c);
        String topic = p.getString("clippy_last_topic", "");
        if (topic == null || topic.length() == 0) return;
        String key = "clippy_score_" + topic;
        float s = p.getFloat(key, 0f) + (useful ? 0.6f : -0.8f);
        if (s > 3f) s = 3f;
        if (s < -2f) s = -2f;
        p.edit().putFloat(key, s).apply();
    }

    private static void add(ArrayList<Tip> list, SharedPreferences p, String topic, String[] texts,
                            int mood, int priority, boolean force) {
        if (texts.length == 0) return;
        long cd = topic.startsWith("setup") ? 5 * 60 * 1000L : 3 * 60 * 1000L;
        long last = p.getLong("clippy_last_" + topic + "_ms", 0);
        if (!force && System.currentTimeMillis() - last < cd) return;
        String key = "clippy_idx_" + topic;
        int idx = p.getInt(key, 0);
        p.edit().putInt(key, idx + 1)
                .putLong("clippy_last_" + topic + "_ms", System.currentTimeMillis()).apply();
        list.add(new Tip(topic, texts[idx % texts.length], mood, priority));
    }

    /** Выбрать лучшую подсказку под обстановку. null = сейчас помолчать. */
    public static Tip ask(Context c, Ctx x, boolean force) {
        SharedPreferences p = prefs(c);
        ArrayList<Tip> cand = new ArrayList<Tip>();
        String pkg = x.fgPackage == null ? "" : x.fgPackage.toLowerCase(Locale.ROOT);
        String label = x.fgLabel == null || x.fgLabel.length() == 0 ? "это приложение" : x.fgLabel;

        // 1) Незаконченная настройка — мозг сам доводит запуск до конца.
        if (!x.overlay) {
            add(cand, p, "setup_overlay", new String[]{
                    "Привет! Я Скрепыш 📎 Разреши мне всплывать поверх экрана — без этого я не смогу помогать прямо поверх приложений.",
                    "Остался один шаг: «Поверх других приложений» в настройках — и я аккуратно встану в уголок экрана."}, MOOD_HAPPY, 100, force);
        }
        if (!x.notifications) {
            add(cand, p, "setup_notif", new String[]{
                    "Разреши уведомления — тогда кнопка «Выключить Скрепыша» всегда будет под рукой в шторке ⏻",
                    "Маленькая кнопка в шторке — моя страховка. Разреши уведомления, и я никогда не надоедаю молча."}, MOOD_HAPPY, 95, force);
        }
        if (!x.usage) {
            add(cand, p, "setup_usage", new String[]{
                    "Дай мне доступ к статистике использования — тогда я сам понимаю, где ты: в документе, игре или просто на рабочем столе.",
                    "Хочу давать точные советы. Один тумблер в «Доступе к статистике» — и я всё пойму сам, кого ты открыл 📎"}, MOOD_THINK, 90, force);
        }

        // 2) Автообновление уже скачалось само.
        if (x.updatePending) {
            add(cand, p, "update", new String[]{
                    "🔄 Я сам скачал обновление " + x.updateName + "! Нажми оранжевую кнопку на главном экране — поставлю за 10 секунд.",
                    "Новая версия уже на телефоне. Одна кнопка — и я снова как новенький."}, MOOD_HAPPY, 85, force);
        }

        // 3) Утро: поздороваться один раз в день.
        String today = new SimpleDateFormat("yyyyMMdd", Locale.ROOT).format(new Date());
        if (x.hour >= 6 && x.hour <= 10 && !today.equals(p.getString("clippy_greet_day", ""))) {
            p.edit().putString("clippy_greet_day", today).apply();
            add(cand, p, "morning", new String[]{
                    "Доброе утро! ☀️ Я уже на рабочем месте в углу экрана. Чем могу помочь сегодня?",
                    "С добрым утром! 📎 Хороший день, чтобы навести порядок в делах — я подскажу."}, MOOD_HAPPY, 65, force);
        }

        // 4) Ночь и энергосбережение.
        if (x.hour >= 23 || x.hour < 6) {
            add(cand, p, "night", new String[]{
                    "🌙 Поздновато уже… Я могу поспать в углу (пауза в шторке), а разбуди меня утром.",
                    "Ночь на дворе. Поставь меня на паузу кнопкой в уведомлении — пусть глаза отдохнут."}, MOOD_SLEEPY, 55, force);
        }
        if (x.powerSave) {
            add(cand, p, "battery", new String[]{
                    "🔋 Работает энергосбережение. Я буду подсказывать реже, чтобы беречь батарею. Умный ход!",
                    "Батарейка на строгой диете. Шторка вниз — там моя кнопка паузы, если что."}, MOOD_THINK, 55, force);
        }

        // 5) Контекст открытого приложения — главная польза Скрепыша.
        boolean isDoc = containsAny(pkg, "word", "office", "wps", "docs", "drive", "notion", "onenote",
                "powerpoint", "presentation", "excel", "sheet", "slide", "libre", "canvas", "keep");
        boolean isBrowser = containsAny(pkg, "chrome", "firefox", "browser", "opera", "yandex", "brave", "vivaldi");
        boolean isMessenger = containsAny(pkg, "telegram", "whatsapp", "messenger", "viber", "discord");
        boolean isGame = "game".equals(x.fgCategory) || pkg.contains("game")
                || containsAny(pkg, "pubg", "genshin", "minecraft", "roblox", "standoff", "brawl");
        if (isDoc && !x.isHome) {
            add(cand, p, "docs", new String[]{
                    "📄 Работаем с документом в «" + label + "»! Сохраняйся почаще (Ctrl+S) — файл дороже нервов.",
                    "Вижу документ. Заголовки и списки творят чудеса с читаемостью — пробовал(а)?",
                    "Текст пишется легче, когда сначала план из трёх пунктов. Я свои планы всегда держу на виду 📎",
                    "Совет по документу: одно важное — в начало. Читатель скажет спасибо, а ты сэкономишь время."}, MOOD_THINK, 60, force);
        } else if (isBrowser && !x.isHome) {
            add(cand, p, "browser", new String[]{
                    "🌐 Браузер открыт. Закладки — лучший друг: звёздочка на полезной странице сохранит её надолго.",
                    "Вкладок всё больше? Самая нужная — всегда сверху. Остальные можно смело закрывать.",
                    "Скачанное прячется в папке Загрузки — проверь там, если файл «пропал»."}, MOOD_HAPPY, 45, force);
        } else if (isMessenger && !x.isHome) {
            add(cand, p, "messenger", new String[]{
                    "💬 Переписка в «" + label + "». Шумный чат можно заглушить на час — я напомню, когда придёт важное.",
                    "Пиши короче — лови быстрее 📎 И оформляй списки, когда объясняешь что-то длинное."}, MOOD_HAPPY, 45, force);
        } else if (isGame && !x.isHome) {
            add(cand, p, "game", new String[]{
                    "🎮 Игра! Я в углу и молчу — только смотрю, чтобы ты не забыл(а) сохраниться ⏸",
                    "Хороший геймерский сейв — вовремя сделанный сейв. А я пока придержу советы."}, MOOD_HAPPY, 40, force);
        } else if (x.isHome) {
            add(cand, p, "home", new String[]{
                    "🏠 Рабочий стол! Долгий тап по пустому месту — и там появятся виджеты. Порядок начинается здесь.",
                    "Вижу главный экран. Лишние иконки можно спрятать в папки — сразу просторнее дышится 📎",
                    "Совет дня: оставь на первом столе только самое частое. Остальное — второй экран."}, MOOD_HAPPY, 35, force);
        }

        // 6) Спокойные общие подсказки в паузах.
        if (x.assistantPaused && x.assistantRunning) {
            add(cand, p, "paused", new String[]{
                    "⏸ Я на паузе и сплю в углу. Нажми ▶ в шторке — и я снова с тобой."}, MOOD_SLEEPY, 30, force);
        }
        add(cand, p, "general", new String[]{
                "💡 Кнопки 👍/👎 на главном экране учат меня: полезные советы повторяю чаще, лишние — забываю.",
                "📎 Плитка «Скрепыш» в шторке включает и выключает меня одним касанием — добавь её карандашом.",
                "🔄 Обновления я скачиваю сам с GitHub в фоне. Тебе останется нажать «Установить» один раз.",
                "Экономлю твою батарею: проверяю обстановку раз в секунду совсем лёгко, а советы даю не чаще кулдауна."}, MOOD_IDLE, 15, force);

        if (cand.isEmpty()) return null;
        Tip best = null;
        float bestScore = -999f;
        Random jitter = new Random(System.currentTimeMillis() + p.getInt("clippy_shown", 0));
        for (Tip t : cand) {
            float learned = p.getFloat("clippy_score_" + t.topic, 0f);
            float score = t.priority + learned * 6f + jitter.nextFloat() * 2f;
            if (score > bestScore) { bestScore = score; best = t; }
        }
        p.edit()
                .putString("clippy_last_topic", best.topic)
                .putInt("clippy_shown", p.getInt("clippy_shown", 0) + 1)
                .apply();
        observe(c, "tip_" + best.topic);
        return best;
    }

    private static boolean containsAny(String s, String... needles) {
        if (s == null) return false;
        for (String n : needles) if (s.contains(n)) return true;
        return false;
    }
}
