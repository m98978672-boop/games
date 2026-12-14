package com.antiblock.app.ui;

import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.InputType;
import android.text.method.LinkMovementMethod;
import android.text.util.Linkify;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;

import java.util.List;

/**
 * Мелкие кирпичики нативного интерфейса: цвета, тексты, кнопки, поля.
 * Разметка собирается кодом — так весь экран описан в одном месте и не
 * зависит от XML-ресурсов.
 */
public final class Ui {

    private Ui() { }

    public static final int BG = 0xFF0B0D0C;
    public static final int PANEL = 0xFF141716;
    public static final int FIELD = 0xFF1B1F1E;
    public static final int LINE = 0xFF2C312F;
    public static final int INK = 0xFFF2ECDF;
    public static final int DIM = 0xFFA9A294;
    public static final int ACCENT = 0xFFE8B45A;
    public static final int OK = 0xFF5FC77F;
    public static final int BAD = 0xFFE5645A;
    public static final int WARN = 0xFFE8B45A;

    public static int dp(Context c, float value) {
        return (int) (value * c.getResources().getDisplayMetrics().density + 0.5f);
    }

    public static GradientDrawable box(int color, int radiusPx, int strokeColor) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(radiusPx);
        if (strokeColor != 0) d.setStroke(1, strokeColor);
        return d;
    }

    public static TextView text(Context c, String value, int color, float sizeSp) {
        TextView t = new TextView(c);
        t.setText(value);
        t.setTextColor(color);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp);
        t.setLineSpacing(dp(c, 2), 1f);
        return t;
    }

    /** Заголовок панели. */
    public static TextView title(Context c, String value) {
        TextView t = text(c, value, INK, 18);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    /** Пояснение: приглушённый текст, адреса в нём нажимаются. */
    public static TextView hint(Context c, String value) {
        TextView t = text(c, value, DIM, 13);
        t.setAutoLinkMask(Linkify.WEB_URLS);
        t.setLinksClickable(true);
        t.setMovementMethod(LinkMovementMethod.getInstance());
        return t;
    }

    /** Строка статуса: цвет задаёт вызывающий. */
    public static TextView status(Context c, String value) {
        return text(c, value, DIM, 13);
    }

    public static Button button(Context c, String label, boolean primary, View.OnClickListener listener) {
        Button b = new Button(c);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        b.setMinimumHeight(dp(c, 40));
        b.setPadding(dp(c, 14), dp(c, 8), dp(c, 14), dp(c, 8));
        style(b, primary);
        b.setStateListAnimator(null);
        b.setOnClickListener(listener);
        return b;
    }

    /** Обычная или выбранная кнопка (для навигации и вкладок). */
    public static void style(Button b, boolean selected) {
        if (selected) {
            b.setBackground(box(ACCENT, dp(b.getContext(), 10), 0));
            b.setTextColor(0xFF1A1408);
            b.setTypeface(Typeface.DEFAULT_BOLD);
        } else {
            b.setBackground(box(FIELD, dp(b.getContext(), 10), LINE));
            b.setTextColor(INK);
            b.setTypeface(Typeface.DEFAULT);
        }
    }

    /** Кнопка способа: текст слева, на всю ширину. */
    public static Button wideButton(Context c, String label, View.OnClickListener listener) {
        Button b = button(c, label, false, listener);
        b.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        return b;
    }

    /** Панель с заголовком; содержимое добавляется в возвращённый контейнер. */
    public static LinearLayout panel(Context c, String heading) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(c, 14), dp(c, 14), dp(c, 14), dp(c, 14));
        l.setBackground(box(PANEL, dp(c, 14), LINE));
        if (heading != null && !heading.isEmpty()) add(l, title(c, heading), 0);
        return l;
    }

    /** Вертикальный контейнер без фона. */
    public static LinearLayout column(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    /** Горизонтальный ряд. */
    public static LinearLayout row(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    /** Ряд кнопок, который переносит их на новую строку, если не помещаются. */
    public static Flow flow(Context c) {
        return new Flow(c);
    }

    /** Параметры для элемента, который занимает свободное место в ряду. */
    public static LinearLayout.LayoutParams grow() {
        return new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    }

    public static void add(ViewGroup parent, View child) {
        add(parent, child, 8);
    }

    public static void add(ViewGroup parent, View child, int topDp) {
        if (parent instanceof Flow) {
            ViewGroup.MarginLayoutParams lp = new ViewGroup.MarginLayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.rightMargin = dp(parent.getContext(), 8);
            lp.bottomMargin = dp(parent.getContext(), 8);
            parent.addView(child, lp);
            return;
        }
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(parent.getContext(), topDp);
        parent.addView(child, lp);
    }

    public static EditText input(Context c, String placeholder, boolean multi) {
        EditText e = new EditText(c);
        e.setHint(placeholder);
        e.setTextColor(INK);
        e.setHintTextColor(DIM);
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        e.setBackground(box(FIELD, dp(c, 10), LINE));
        e.setPadding(dp(c, 12), dp(c, 10), dp(c, 12), dp(c, 10));
        e.setSingleLine(!multi);
        if (multi) {
            e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
            e.setMinLines(3);
            e.setGravity(Gravity.TOP | Gravity.START);
        } else {
            e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        }
        return e;
    }

    public static CheckBox check(Context c, String label, boolean checked) {
        CheckBox b = new CheckBox(c);
        b.setText(label);
        b.setTextColor(INK);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        b.setChecked(checked);
        b.setMinimumHeight(dp(c, 40));
        return b;
    }

    public static Spinner spinner(Context c, List<String> items) {
        Spinner s = new Spinner(c);
        fill(s, items);
        return s;
    }

    /** Заменить список вариантов. */
    public static void fill(Spinner s, List<String> items) {
        ArrayAdapter<String> adapter = new ArrayAdapter<String>(s.getContext(),
                android.R.layout.simple_spinner_item, items);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        s.setAdapter(adapter);
    }

    /** Точка состояния способа: 1 — жив, -1 — нет, 0 — неизвестно. */
    public static String dot(int state) {
        return state > 0 ? "🟢" : state < 0 ? "🔴" : "⚪";
    }

    public static int colorFor(int level) {
        if (level == 1) return OK;
        if (level == 2) return BAD;
        if (level == 3) return WARN;
        return DIM;
    }

    /** Ряд, переносящий детей по строкам. */
    public static final class Flow extends ViewGroup {

        public Flow(Context context) {
            super(context);
        }

        @Override
        protected LayoutParams generateDefaultLayoutParams() {
            return new MarginLayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT);
        }

        @Override
        protected void onMeasure(int widthMeasureSpec, int heightMeasureSpec) {
            int width = MeasureSpec.getSize(widthMeasureSpec);
            int right = width - getPaddingRight();
            int x = getPaddingLeft();
            int y = getPaddingTop();
            int rowHeight = 0;
            for (int i = 0; i < getChildCount(); i++) {
                View child = getChildAt(i);
                if (child.getVisibility() == GONE) continue;
                MarginLayoutParams lp = (MarginLayoutParams) child.getLayoutParams();
                child.measure(MeasureSpec.makeMeasureSpec(Math.max(0, right - getPaddingLeft()), MeasureSpec.AT_MOST),
                        MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED));
                int w = child.getMeasuredWidth() + lp.leftMargin + lp.rightMargin;
                int h = child.getMeasuredHeight() + lp.topMargin + lp.bottomMargin;
                if (x + w > right && x > getPaddingLeft()) {
                    x = getPaddingLeft();
                    y += rowHeight;
                    rowHeight = 0;
                }
                x += w;
                rowHeight = Math.max(rowHeight, h);
            }
            int height = y + rowHeight + getPaddingBottom();
            setMeasuredDimension(width, resolveSize(height, heightMeasureSpec));
        }

        @Override
        protected void onLayout(boolean changed, int l, int t, int r, int b) {
            int right = r - l - getPaddingRight();
            int x = getPaddingLeft();
            int y = getPaddingTop();
            int rowHeight = 0;
            for (int i = 0; i < getChildCount(); i++) {
                View child = getChildAt(i);
                if (child.getVisibility() == GONE) continue;
                MarginLayoutParams lp = (MarginLayoutParams) child.getLayoutParams();
                int w = child.getMeasuredWidth() + lp.leftMargin + lp.rightMargin;
                int h = child.getMeasuredHeight() + lp.topMargin + lp.bottomMargin;
                if (x + w > right && x > getPaddingLeft()) {
                    x = getPaddingLeft();
                    y += rowHeight;
                    rowHeight = 0;
                }
                int left = x + lp.leftMargin;
                int top = y + lp.topMargin;
                child.layout(left, top, left + child.getMeasuredWidth(), top + child.getMeasuredHeight());
                x += w;
                rowHeight = Math.max(rowHeight, h);
            }
        }
    }
}
