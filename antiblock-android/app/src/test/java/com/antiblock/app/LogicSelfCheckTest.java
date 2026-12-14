package com.antiblock.app;

import org.junit.Test;

/**
 * Чистая логика приложения проверяется одним прогоном LogicSelfCheck: разбор
 * ссылок, выбор способа, плеер, каталог, диагностика, подписки, QR.
 * Тот же прогон приложение умеет запускать само (am start … --es apkcheck 1).
 */
public class LogicSelfCheckTest {

    @Test
    public void logicPasses() {
        LogicSelfCheck.run();
    }
}
