package com.games.phoneskins;

import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.inputmethodservice.InputMethodService;
import android.os.Handler;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.widget.Button;
import android.widget.LinearLayout;

/**
 * Клавиатура нашей оболочки: когда выбрана в настройках ввода, печатает
 * во ВСЕХ приложениях телефона в оформлении активной темы мода
 * (панель, клавиши, акцент, скругление — из темы). Раскладки EN/RU и символы,
 * Shift, пробел, Enter (действие редактора поля), долгое Backspace — повторы.
 */
public class ShellIme extends InputMethodService {

    private Theme theme;
    private String mode = "en"; // en | ru | sym
    private boolean shift = false;
    private final Handler repeatHandler = new Handler();
    private Runnable repeatRunnable;

    @Override
    public View onCreateInputView() {
        theme = new ThemeStore(this).loadCurrent();
        return buildKeyboard();
    }

    @Override
    public void onStartInputView(EditorInfo attribute, boolean restarting) {
        super.onStartInputView(attribute, restarting);
        // Тема могла смениться, пока клавиатура была выбрана: перерисовать честно.
        theme = new ThemeStore(this).loadCurrent();
        try {
            setInputView(buildKeyboard());
        } catch (Exception ignored) {
        }
    }

    private View buildKeyboard() {
        if (theme == null) theme = new ThemeStore(this).loadCurrent();
        int panel = ThemeRenderer.parseColor(theme.panel, Color.WHITE);
        int ink = ThemeRenderer.parseColor(theme.ink, Color.BLACK);
        int accent = ThemeRenderer.parseColor(theme.accent, Color.BLUE);
        int labelOnAccent = ThemeRenderer.parseColor(theme.label, Color.WHITE);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(panel);
        root.setPadding(ThemeRenderer.dp(this, 6), ThemeRenderer.dp(this, 8),
                ThemeRenderer.dp(this, 6), ThemeRenderer.dp(this, 10));

        String[] rows;
        if ("ru".equals(mode)) {
            rows = new String[]{"1234567890", "йцукенгшщзхъ", "фывапролджэ", "ячсмитьбю"};
        } else if ("sym".equals(mode)) {
            rows = new String[]{"1234567890", "-/:;()@#", ".,?!'[]", "#$%^*+="};
        } else {
            rows = new String[]{"1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"};
        }

        for (int r = 0; r < rows.length; r++) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_HORIZONTAL);
            if (r == 3 && !"sym".equals(mode)) {
                Button shiftBtn = key(shift ? "⇪" : "⇧", 1.1f, shift, ink, accent, labelOnAccent);
                shiftBtn.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        shift = !shift;
                        rebuild();
                    }
                });
                row.addView(shiftBtn);
            }
            for (int i = 0; i < rows[r].length(); i++) {
                String ch = String.valueOf(rows[r].charAt(i));
                final String text = (!"sym".equals(mode) && shift) ? ch.toUpperCase() : ch;
                Button b = key(text, 1f, false, ink, accent, labelOnAccent);
                b.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) {
                        commit(text);
                        if (shift && !"sym".equals(mode)) {
                            shift = false;
                            rebuild();
                        }
                    }
                });
                row.addView(b);
            }
            if (r == 3 && !"sym".equals(mode)) {
                Button back = key("⌫", 1.3f, true, ink, accent, labelOnAccent);
                attachBackspace(back);
                row.addView(back);
            }
            root.addView(row);
        }

        // Нижний ряд: язык/символы, пробел, ввод.
        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.HORIZONTAL);
        Button langBtn = key("en".equals(mode) ? "РУС" : ("ru".equals(mode) ? "ENG" : "ABC"),
                1.1f, true, ink, accent, labelOnAccent);
        langBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if ("sym".equals(mode)) mode = "en";
                else if ("en".equals(mode)) mode = "ru";
                else mode = "sym";
                shift = false;
                rebuild();
            }
        });
        bottom.addView(langBtn);

        Button space = key("пробел", 4.6f, false, ink, accent, labelOnAccent);
        space.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { commit(" "); }
        });
        bottom.addView(space);

        if ("sym".equals(mode)) {
            Button back2 = key("⌫", 1.3f, true, ink, accent, labelOnAccent);
            attachBackspace(back2);
            bottom.addView(back2);
        }
        Button enter = key("↵ ввод", 1.3f, true, ink, accent, labelOnAccent);
        enter.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { enter(); }
        });
        bottom.addView(enter);
        root.addView(bottom);

        return root;
    }

    private void rebuild() {
        try {
            setInputView(buildKeyboard());
        } catch (Exception ignored) {
        }
    }

    private Button key(String text, float weight, boolean special, int ink, int accent, int labelOnAccent) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setPadding(0, 0, 0, 0);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.RECTANGLE);
        bg.setCornerRadius(ThemeRenderer.dp(this, Math.min(theme.radius, 12)));
        if (special) {
            bg.setColor(accent);
            b.setTextColor(labelOnAccent);
        } else if ("outline".equals(theme.iconStyle)) {
            bg.setColor(0x00000000);
            bg.setStroke(ThemeRenderer.dp(this, 1), accent);
            b.setTextColor(ink);
        } else {
            bg.setColor(keyShade(ThemeRenderer.parseColor(theme.panel, Color.WHITE)));
            b.setTextColor(ink);
        }
        b.setBackground(bg);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                0, ThemeRenderer.dp(this, 50), weight);
        lp.setMargins(ThemeRenderer.dp(this, 3), ThemeRenderer.dp(this, 3),
                ThemeRenderer.dp(this, 3), ThemeRenderer.dp(this, 3));
        b.setLayoutParams(lp);
        return b;
    }

    private int keyShade(int panel) {
        int r = Color.red(panel), g = Color.green(panel), b = Color.blue(panel);
        int lum = (r + g + b) / 3;
        int target = lum > 127 ? 0 : 255;
        int amt = 26;
        r += (target > r ? amt : -amt);
        g += (target > g ? amt : -amt);
        b += (target > b ? amt : -amt);
        r = Math.max(0, Math.min(255, r));
        g = Math.max(0, Math.min(255, g));
        b = Math.max(0, Math.min(255, b));
        return Color.rgb(r, g, b);
    }

    private void attachBackspace(final Button b) {
        b.setOnTouchListener(new View.OnTouchListener() {
            @Override public boolean onTouch(View v, MotionEvent e) {
                if (e.getAction() == MotionEvent.ACTION_DOWN) {
                    backspaceOnce();
                    stopRepeat();
                    repeatRunnable = new Runnable() {
                        @Override public void run() {
                            backspaceOnce();
                            repeatHandler.postDelayed(this, 70);
                        }
                    };
                    repeatHandler.postDelayed(repeatRunnable, 380);
                    return true;
                }
                if (e.getAction() == MotionEvent.ACTION_UP
                        || e.getAction() == MotionEvent.ACTION_CANCEL) {
                    stopRepeat();
                    return true;
                }
                return false;
            }
        });
        b.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                // Действие уже сделано в ACTION_DOWN; клик только страхует редкие случаи.
            }
        });
    }

    private void stopRepeat() {
        if (repeatRunnable != null) {
            repeatHandler.removeCallbacks(repeatRunnable);
            repeatRunnable = null;
        }
    }

    private void commit(String text) {
        try {
            InputConnection ic = getCurrentInputConnection();
            if (ic != null) ic.commitText(text, 1);
        } catch (Exception ignored) {
        }
    }

    private void backspaceOnce() {
        try {
            InputConnection ic = getCurrentInputConnection();
            if (ic == null) return;
            boolean done = ic.deleteSurroundingText(1, 0);
            if (!done) {
                long now = android.os.SystemClock.uptimeMillis();
                ic.sendKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DEL, 0));
                ic.sendKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_DEL, 0));
            }
        } catch (Exception ignored) {
        }
    }

    private void enter() {
        try {
            InputConnection ic = getCurrentInputConnection();
            if (ic == null) return;
            EditorInfo ei = getCurrentInputEditorInfo();
            int action = ei != null ? (ei.imeOptions & EditorInfo.IME_MASK_ACTION) : EditorInfo.IME_ACTION_NONE;
            if (action != EditorInfo.IME_ACTION_NONE && action != EditorInfo.IME_ACTION_UNSPECIFIED) {
                ic.performEditorAction(action);
            } else {
                commit("\n");
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onFinishInputView(boolean finishingInput) {
        super.onFinishInputView(finishingInput);
        stopRepeat();
    }

    @Override
    public void onDestroy() {
        stopRepeat();
        super.onDestroy();
    }
}
