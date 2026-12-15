package com.antiblock.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.AdapterView;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.VideoView;

import com.antiblock.app.logic.PlayerLogic;
import com.antiblock.app.logic.Tasks;
import com.antiblock.app.logic.Texts;
import com.antiblock.app.model.Method;
import com.antiblock.app.ui.Ui;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.Callable;

/**
 * Встроенный плеер: видео с альтернативных клиентов YouTube (Invidious, Piped)
 * играет системный MediaPlayer. Поток выбирается так: прямой MP4 → HLS →
 * следующий источник из очереди.
 */
public class PlayerActivity extends Activity {

    public static final String EXTRA_ID = "id";
    public static final String EXTRA_QUERY = "query";

    private static final String TAG = "AntiblockPlayer";
    private static final int MAX_RELATED = 12;
    private static final int MAX_RESULTS = 20;
    /** Сколько ждём следующую партию источников, если первая не сыграла. */
    private static final long MORE_MS = 12000L;

    private Engine engine;
    private VideoView video;
    private TextView title;
    private TextView status;
    private Spinner quality;
    private CheckBox audioOnly;
    private LinearLayout list;

    private PlayerLogic.Video current;
    private final List<PlayerLogic.Video> queue = new ArrayList<PlayerLogic.Video>();
    private int queueIndex;
    private boolean hlsTried;
    private boolean loading;
    private String videoId = "";
    private String streamLabel = "";
    private String appliedQuality = "auto";
    private boolean appliedAudio;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        engine = new Engine(this);
        setContentView(build());
        Log.i(TAG, "player ready");
        EventLog.launch("Плеер", "плеер открыт");
        String id = getIntent().getStringExtra(EXTRA_ID);
        String query = getIntent().getStringExtra(EXTRA_QUERY);
        if (id != null && PlayerLogic.isVideoId(id)) {
            load(id);
        } else if (query != null && !query.trim().isEmpty()) {
            search(query.trim());
        } else {
            status.setText("Передай ссылку на видео или поисковый запрос");
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (video != null && video.isPlaying()) video.pause();
    }

    @Override
    protected void onDestroy() {
        if (video != null) video.stopPlayback();
        if (engine != null) engine.release();
        super.onDestroy();
    }

    // ─── Разметка ──────────────────────────────────────────────────────────

    private View build() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Ui.BG);

        LinearLayout top = Ui.row(this);
        top.setPadding(Ui.dp(this, 10), Ui.dp(this, 8), Ui.dp(this, 10), Ui.dp(this, 8));
        top.addView(Ui.button(this, "← Назад", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                finish();
            }
        }));
        title = Ui.text(this, "Плеер", Ui.INK, 16);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setPadding(Ui.dp(this, 10), 0, Ui.dp(this, 10), 0);
        top.addView(title, Ui.grow());
        top.addView(Ui.button(this, "🌐 В браузере", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openInBrowser();
            }
        }));
        root.addView(top);

        video = new VideoView(this);
        video.setBackgroundColor(Color.BLACK);
        video.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
            @Override
            public void onPrepared(MediaPlayer mp) {
                status.setText("▶ " + streamLabel + (current != null ? " · " + current.title : ""));
                status.setTextColor(Ui.OK);
                video.start();
            }
        });
        video.setOnErrorListener(new MediaPlayer.OnErrorListener() {
            @Override
            public boolean onError(MediaPlayer mp, int what, int extra) {
                onStreamError(what, extra);
                return true;
            }
        });
        video.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
            @Override
            public void onCompletion(MediaPlayer mp) {
                status.setText("Видео закончилось");
                status.setTextColor(Ui.DIM);
            }
        });
        root.addView(video, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, Ui.dp(this, 220)));

        ScrollView scroll = new ScrollView(this);
        LinearLayout body = Ui.column(this);
        body.setPadding(Ui.dp(this, 12), Ui.dp(this, 8), Ui.dp(this, 12), Ui.dp(this, 24));
        status = Ui.status(this, "");
        Ui.add(body, status, 4);

        LinearLayout controls = Ui.row(this);
        controls.addView(Ui.button(this, "⏯", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                togglePlay();
            }
        }));
        quality = Ui.spinner(this, Arrays.asList("auto"));
        quality.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                String value = (String) quality.getSelectedItem();
                if (value == null) value = "auto";
                if (value.equals(appliedQuality)) return;
                appliedQuality = value;
                if (current != null) playCurrent();
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) { }
        });
        controls.addView(quality, Ui.grow());
        Ui.add(body, controls, 8);

        audioOnly = Ui.check(this, "Только звук", false);
        audioOnly.setOnCheckedChangeListener(new CompoundButton.OnCheckedChangeListener() {
            @Override
            public void onCheckedChanged(CompoundButton button, boolean value) {
                if (value == appliedAudio) return;
                appliedAudio = value;
                if (current != null) playCurrent();
            }
        });
        Ui.add(body, audioOnly, 4);

        Ui.Flow actions = Ui.flow(this);
        actions.addView(Ui.button(this, "🔗 Скопировать ссылку", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                copyLink();
            }
        }));
        actions.addView(Ui.button(this, "🔄 Другой источник", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                nextSource("Выбран другой источник");
            }
        }));
        Ui.add(body, actions, 8);

        list = Ui.column(this);
        Ui.add(body, list, 10);
        scroll.addView(body);
        root.addView(scroll, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        return root;
    }

    // ─── Загрузка и воспроизведение ────────────────────────────────────────

    private void load(final String id) {
        if (loading) return;
        loading = true;
        videoId = id;
        current = null;
        queue.clear();
        queueIndex = 0;
        hlsTried = false;
        video.stopPlayback();
        title.setText("Загрузка…");
        status.setText("Спрашиваю альтернативные клиенты (Invidious, Piped)…");
        status.setTextColor(Ui.DIM);
        list.removeAllViews();
        engine.fetchVideo(id, new Engine.Done<PlayerLogic.VideoResult>() {
            @Override
            public void on(PlayerLogic.VideoResult result) {
                loading = false;
                if (result == null || result.info == null) {
                    Log.i(TAG, "player result none id=" + id);
                    EventLog.warn("Плеер", "клиенты не отдали потоки для " + id);
                    title.setText("Не нашлось потоков");
                    status.setText("❌ Ни один клиент не отдал потоки. Открой видео другим способом ниже или включи VPN (раздел «Сервисы»).");
                    status.setTextColor(Ui.BAD);
                    showFallback(id);
                    return;
                }
                Log.i(TAG, "player result ok id=" + id + " source=" + sourceLabel(result.info));
                EventLog.info("Плеер", "потоки получены: " + sourceLabel(result.info));
                engine.rememberPlayerSource(result.info.source);
                if (result.alts != null) queue.addAll(result.alts);
                collectMore(result.more);
                show(result.info);
            }
        });
    }

    /**
     * Потоков нет — показываем обычные способы открыть видео (как в разделе
     * «Ссылка»): мобильный YouTube, альтернативные клиенты, ретранслятор.
     */
    private void showFallback(final String id) {
        engine.prepareLink("https://www.youtube.com/watch?v=" + id, new Engine.Done<Engine.Prepared>() {
            @Override
            public void on(final Engine.Prepared prepared) {
                int count = prepared == null || !prepared.target.ok ? 0 : prepared.built.methods.size();
                Log.i(TAG, "player fallback methods=" + count);
                if (count == 0) {
                    Ui.add(list, Ui.hint(PlayerActivity.this, "Других способов открыть видео не нашлось."), 8);
                    return;
                }
                Ui.add(list, Ui.title(PlayerActivity.this, "Открыть другим способом"), 10);
                Ui.add(list, Ui.button(PlayerActivity.this, "🚀 Открыть автоматически", true, new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        engine.openLink(prepared.target, null, new Engine.Done<Engine.LinkResult>() {
                            @Override
                            public void on(Engine.LinkResult result) {
                                if (result == null || result.outcome == null || result.outcome.opened == null) {
                                    engine.toast("Ни один способ не ответил");
                                }
                            }
                        });
                    }
                }), 8);
                for (final Method m : prepared.built.methods) {
                    Ui.add(list, Ui.wideButton(PlayerActivity.this, m.label, new View.OnClickListener() {
                        @Override
                        public void onClick(View v) {
                            engine.openUri(m.url, false);
                        }
                    }), 6);
                }
            }
        });
    }

    /** Остальные источники догружаются в фоне — они пригодятся, если первый не сыграет. */
    private void collectMore(final Tasks.Pending<List<PlayerLogic.Video>> more) {
        if (more == null || more.isDone()) return;
        engine.submit(new Callable<List<PlayerLogic.Video>>() {
            @Override
            public List<PlayerLogic.Video> call() {
                return more.await(MORE_MS);
            }
        }, new Engine.Done<List<PlayerLogic.Video>>() {
            @Override
            public void on(List<PlayerLogic.Video> videos) {
                if (videos != null) queue.addAll(videos);
            }
        });
    }

    private void show(PlayerLogic.Video info) {
        current = info;
        hlsTried = false;
        title.setText(info.title);
        appliedQuality = "auto";
        appliedAudio = false;
        audioOnly.setChecked(false);
        Ui.fill(quality, PlayerLogic.qualityOptions(info));
        quality.setSelection(0);
        playCurrent();
        fillRelated(info);
    }

    private void playCurrent() {
        if (current == null) return;
        String q = (String) quality.getSelectedItem();
        PlayerLogic.Stream stream = PlayerLogic.pickStream(current, audioOnly.isChecked(),
                q == null ? "auto" : q, false, true);
        if (stream == null) {
            nextSource("У этого источника нет подходящего потока");
            return;
        }
        start(stream.url, stream.label + (stream.hls ? " (HLS)" : ""), stream.hls);
    }

    private void start(String url, String label, boolean hls) {
        streamLabel = label;
        hlsTried = hls;
        status.setText("Подключаюсь: " + label + " · " + sourceLabel(current));
        status.setTextColor(Ui.DIM);
        Log.i(TAG, "player stream " + label + " id=" + videoId);
        video.setVideoURI(Uri.parse(url));
        video.requestFocus();
        video.start();
    }

    private void onStreamError(int what, int extra) {
        Log.i(TAG, "player stream error what=" + what + " extra=" + extra + " id=" + videoId);
        EventLog.error("Плеер", "поток не воспроизвёлся (код " + what + "/" + extra + ")");
        if (!hlsTried && current != null && !audioOnly.isChecked()
                && current.hls != null && !current.hls.isEmpty()) {
            start(current.hls, "HLS", true);
            return;
        }
        nextSource("Поток не воспроизвёлся");
    }

    private void nextSource(String why) {
        if (queueIndex < queue.size()) {
            PlayerLogic.Video next = queue.get(queueIndex++);
            status.setText(why + " — пробую другой источник…");
            status.setTextColor(Ui.DIM);
            show(next);
            return;
        }
        status.setText("❌ " + why + ". Открой видео в браузере или включи VPN (раздел «Сервисы»).");
        status.setTextColor(Ui.BAD);
        EventLog.error("Плеер", why + " — источники кончились");
    }

    private void togglePlay() {
        if (video.isPlaying()) {
            video.pause();
        } else {
            video.start();
        }
    }

    private void openInBrowser() {
        if (videoId.isEmpty()) {
            engine.toast("Сначала выбери видео");
            return;
        }
        engine.openWeb("https://www.youtube.com/watch?v=" + videoId);
    }

    private void copyLink() {
        if (videoId.isEmpty()) return;
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm == null) {
            engine.toast("Буфер обмена недоступен");
            return;
        }
        cm.setPrimaryClip(ClipData.newPlainText("Видео", "https://www.youtube.com/watch?v=" + videoId));
        engine.toast("Ссылка скопирована");
    }

    private static String sourceLabel(PlayerLogic.Video info) {
        return info != null && info.source != null ? info.source.label() : "неизвестный источник";
    }

    // ─── Списки ────────────────────────────────────────────────────────────

    private void fillRelated(PlayerLogic.Video info) {
        list.removeAllViews();
        if (info.related == null || info.related.isEmpty()) return;
        Ui.add(list, Ui.title(this, "Похожие видео"), 8);
        int count = Math.min(MAX_RELATED, info.related.size());
        for (int i = 0; i < count; i++) {
            final PlayerLogic.Item item = info.related.get(i);
            Ui.add(list, Ui.wideButton(this, itemLine(item), new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    load(item.id);
                }
            }), 6);
        }
    }

    private void search(final String query) {
        title.setText("Поиск: " + query);
        status.setText("Ищу через альтернативные клиенты…");
        status.setTextColor(Ui.DIM);
        list.removeAllViews();
        engine.search(query, new Engine.Done<PlayerLogic.SearchResult>() {
            @Override
            public void on(PlayerLogic.SearchResult found) {
                list.removeAllViews();
                if (found == null || found.items.isEmpty()) {
                    status.setText("❌ Ни один клиент не ответил");
                    status.setTextColor(Ui.BAD);
                    return;
                }
                status.setText("Найдено: " + found.items.size()
                        + (found.source != null ? " · источник: " + found.source.label() : ""));
                status.setTextColor(Ui.OK);
                Ui.add(list, Ui.title(PlayerActivity.this, "Результаты"), 8);
                int count = Math.min(MAX_RESULTS, found.items.size());
                for (int i = 0; i < count; i++) {
                    final PlayerLogic.Item item = found.items.get(i);
                    Ui.add(list, Ui.wideButton(PlayerActivity.this, itemLine(item), new View.OnClickListener() {
                        @Override
                        public void onClick(View v) {
                            load(item.id);
                        }
                    }), 6);
                }
            }
        });
    }

    private static String itemLine(PlayerLogic.Item item) {
        StringBuilder line = new StringBuilder(item.title == null ? "" : item.title);
        StringBuilder meta = new StringBuilder();
        if (item.author != null && !item.author.isEmpty()) meta.append(item.author);
        if (item.duration > 0) {
            if (meta.length() > 0) meta.append(" · ");
            meta.append(Texts.fmtDuration(item.duration));
        }
        if (item.views > 0) {
            if (meta.length() > 0) meta.append(" · ");
            meta.append(Texts.fmtCount(item.views));
        }
        if (meta.length() > 0) line.append('\n').append(meta);
        return line.toString();
    }
}
