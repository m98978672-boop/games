package com.antiblock.app.ui;

import android.view.View;

/**
 * Раздел приложения: свой экран внутри главного (разметка собирается кодом).
 */
public interface Section {

    /** Короткое имя для навигации и для запуска извне (am start … --es section <id>). */
    String id();

    /** Подпись на кнопке навигации. */
    String title();

    /** Готовая разметка раздела. */
    View view();

    /** Раздел показали: обновить то, что могло измениться. */
    void onShow();
}
