package com.antiblock.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.List;
import java.util.Map;

/** Проверки логики обновлений: версии, разбор ответа GitHub, выбор релиза. */
public class UpdateLogicTest {

    private static final String BASE = "https://github.com/m98978672-boop/games/releases/download/";

    @Test
    public void versionOfStripsTagPrefix() {
        assertEquals("1.2.3", UpdateLogic.versionOf("apk-v1.2.3"));
        assertEquals("1.2.3", UpdateLogic.versionOf("  apk-v1.2.3  "));
        assertEquals("1.2", UpdateLogic.versionOf("v1.2"));
        assertEquals("1.0.0", UpdateLogic.versionOf("1.0.0"));
        assertEquals("", UpdateLogic.versionOf(null));
        assertEquals("beta", UpdateLogic.versionOf("beta"));
    }

    @Test
    public void compareOrdersVersions() {
        assertEquals(0, UpdateLogic.compare("1.0.0", "1.0.0"));
        assertEquals(0, UpdateLogic.compare("1.0", "1.0.0"));
        assertEquals(1, UpdateLogic.compare("1.0.1", "1.0.0"));
        assertEquals(-1, UpdateLogic.compare("1.0.0", "1.0.1"));
        assertEquals(1, UpdateLogic.compare("1.10.0", "1.9.9"));
        assertEquals(1, UpdateLogic.compare("2.0", "1.99.99"));
        assertEquals(-1, UpdateLogic.compare("1.0.0-beta", "1.0.0"));
        assertEquals(1, UpdateLogic.compare("1.0.0", "1.0.0-beta"));
        assertEquals(0, UpdateLogic.compare("1.0.0-beta", "1.0.0-beta"));
        assertEquals(1, UpdateLogic.compare("1.0.1", "1.0.0-beta"));
        assertEquals(0, UpdateLogic.compare(null, "0"));
        assertEquals(0, UpdateLogic.compare("мусор", "мусор"));
        assertEquals(1, UpdateLogic.compare("1.0.1", null));
    }

    @Test
    public void pickLatestTakesNewestOurRelease() {
        String json = "["
                + release("roxtown-2026.12.07", false, false, "чужой", asset("roxtown.apk", BASE + "roxtown-2026.12.07/roxtown.apk", 10))
                + "," + release("apk-v1.0.0", false, false, "первый", asset("antiblock-1.0.0.apk", BASE + "apk-v1.0.0/antiblock-1.0.0.apk", 700000))
                + "," + release("apk-v1.2.0", true, false, "черновик", asset("antiblock-1.2.0.apk", BASE + "apk-v1.2.0/antiblock-1.2.0.apk", 1))
                + "," + release("apk-v1.3.0", false, true, "пререлиз", asset("antiblock-1.3.0.apk", BASE + "apk-v1.3.0/antiblock-1.3.0.apk", 1))
                + "," + release("apk-v1.1.0", false, false, "второй",
                        asset("notes.txt", BASE + "apk-v1.1.0/notes.txt", 5) + "," + asset("antiblock-1.1.0.apk", BASE + "apk-v1.1.0/antiblock-1.1.0.apk", 800000))
                + "," + release("apk-v1.4.0", false, false, "без файла", asset("readme.md", BASE + "apk-v1.4.0/readme.md", 5))
                + "," + release("apk-v1.5.0", false, false, "чужой адрес", asset("antiblock-1.5.0.apk", "https://evil.example/antiblock.apk", 1))
                + "]";
        UpdateLogic.Apk apk = UpdateLogic.pickLatest(json);
        assertNotNull(apk);
        assertEquals("apk-v1.1.0", apk.tag);
        assertEquals("1.1.0", apk.version);
        assertEquals("antiblock-1.1.0.apk", apk.name);
        assertEquals(BASE + "apk-v1.1.0/antiblock-1.1.0.apk", apk.url);
        assertEquals(800000L, apk.size);
        assertEquals("второй", apk.notes);
    }

    @Test
    public void pickLatestWorksWhenOrderIsNotSorted() {
        String json = "["
                + release("apk-v1.0.0", false, false, "", asset("antiblock-1.0.0.apk", BASE + "apk-v1.0.0/antiblock-1.0.0.apk", 1))
                + "," + release("apk-v1.10.0", false, false, "", asset("antiblock-1.10.0.apk", BASE + "apk-v1.10.0/antiblock-1.10.0.apk", 1))
                + "," + release("apk-v1.9.0", false, false, "", asset("antiblock-1.9.0.apk", BASE + "apk-v1.9.0/antiblock-1.9.0.apk", 1))
                + "]";
        UpdateLogic.Apk apk = UpdateLogic.pickLatest(json);
        assertNotNull(apk);
        assertEquals("1.10.0", apk.version);
    }

    @Test
    public void pickLatestIgnoresGarbage() {
        assertNull(UpdateLogic.pickLatest(null));
        assertNull(UpdateLogic.pickLatest(""));
        assertNull(UpdateLogic.pickLatest("{}"));
        assertNull(UpdateLogic.pickLatest("["));
        assertNull(UpdateLogic.pickLatest("[]"));
        assertNull(UpdateLogic.pickLatest("[{\"tag_name\":\"apk-v1.0.0\"}]"));
        assertNull(UpdateLogic.pickLatest("[{\"tag_name\":\"apk-v\",\"assets\":[]}]"));
    }

    @Test
    public void countReleasesCountsArray() {
        assertEquals(3, UpdateLogic.countReleases("[1,2,3]"));
        assertEquals(0, UpdateLogic.countReleases("[]"));
        assertEquals(-1, UpdateLogic.countReleases("{}"));
        assertEquals(-1, UpdateLogic.countReleases("не json"));
    }

    @Test
    public void refsPickNewestOurTag() {
        String refs = pkt("# service=git-upload-pack\n") + "0000"
                + pkt(sha('a') + " HEAD\0multi_ack symref=HEAD:refs/heads/main\n")
                + pkt(sha('b') + " refs/tags/apk-v1.0.0\n")
                + pkt(sha('c') + " refs/tags/apk-v1.2.0\n")
                + pkt(sha('d') + " refs/tags/apk-v1.2.0^{}\n")
                + pkt(sha('e') + " refs/tags/apk-v1.10.0\n")
                + pkt(sha('f') + " refs/tags/phone-skins-v9.9.9\n")
                + pkt(sha('0') + " refs/tags/apk-v9/../evil\n")
                + pkt(sha('1') + " refs/tags/apk-v3.0.0 beta\n")
                + pkt(sha('2') + " refs/heads/main\n")
                + "0000";
        UpdateLogic.Apk apk = UpdateLogic.pickLatestFromRefs(refs);
        assertNotNull(apk);
        assertEquals("apk-v1.10.0", apk.tag);
        assertEquals("1.10.0", apk.version);
        assertEquals("antiblock-1.10.0.apk", apk.name);
        assertEquals(BASE + "apk-v1.10.0/antiblock-1.10.0.apk", apk.url);
        assertEquals(0L, apk.size);
        assertEquals("", apk.notes);
    }

    @Test
    public void refsIgnoreGarbage() {
        assertNull(UpdateLogic.pickLatestFromRefs(null));
        assertNull(UpdateLogic.pickLatestFromRefs(""));
        assertNull(UpdateLogic.pickLatestFromRefs("не git"));
        assertNull(UpdateLogic.pickLatestFromRefs("0000"));
        assertNull(UpdateLogic.pickLatestFromRefs("zzzz"));
        assertNull(UpdateLogic.pickLatestFromRefs("004dabc")); // пакет длиннее ответа
        assertNull(UpdateLogic.pickLatestFromRefs("0002ab")); // длина меньше заголовка
        assertNull(UpdateLogic.pickLatestFromRefs(pkt(sha('a') + " refs/tags/phone-skins-v1.0.0\n")));
        assertNull(UpdateLogic.pickLatestFromRefs(pkt(sha('a') + " refs/tags/apk-v\n")));
    }

    @Test
    public void releaseDownloadMustBeGithubHttps() {
        assertTrue(UpdateLogic.isReleaseDownload(BASE + "apk-v1.0.0/antiblock-1.0.0.apk"));
        assertTrue(UpdateLogic.isReleaseDownload("https://GitHub.com/o/r/releases/download/t/a.apk"));
        assertFalse(UpdateLogic.isReleaseDownload("http://github.com/o/r/releases/download/t/a.apk"));
        assertFalse(UpdateLogic.isReleaseDownload("https://evil.example/o/r/releases/download/t/a.apk"));
        assertFalse(UpdateLogic.isReleaseDownload("https://github.com.evil.example/releases/download/t/a.apk"));
        assertFalse(UpdateLogic.isReleaseDownload("https://github.com/o/r/raw/main/a.apk"));
        assertFalse(UpdateLogic.isReleaseDownload("javascript:alert(1)"));
        assertFalse(UpdateLogic.isReleaseDownload(null));
        assertFalse(UpdateLogic.isReleaseDownload(""));
    }

    @Test
    public void formatSizeIsHumanReadable() {
        assertEquals("", UpdateLogic.formatSize(0));
        assertEquals("", UpdateLogic.formatSize(-5));
        assertEquals("512 Б", UpdateLogic.formatSize(512));
        assertEquals("2 КБ", UpdateLogic.formatSize(2048));
        assertEquals("1,5 МБ", UpdateLogic.formatSize(1572864));
    }

    @Test
    public void shortenNotesCleansMarkdown() {
        String notes = "## Заголовок\n- **пункт** со [ссылкой](https://x)\n\n\n> цитата";
        assertEquals("Заголовок\n• пункт со ссылкой\n\nцитата", UpdateLogic.shortenNotes(notes, 400));
        assertEquals("", UpdateLogic.shortenNotes(null, 100));
        assertEquals("", UpdateLogic.shortenNotes("текст", 0));
        String cut = UpdateLogic.shortenNotes("aaaa bbbb cccc dddd eeee", 12);
        assertTrue(cut.endsWith("…"));
        assertTrue(cut.length() <= 13);
    }

    @SuppressWarnings("unchecked")
    @Test
    public void miniJsonParsesEverything() {
        Object parsed = UpdateLogic.MiniJson.parse(
                "{\"a\":[1,2.5,-3e2,true,false,null],\"b\":{\"c\":\"строка \\\"кавычка\\\" \\n \\u0041\\/\"},\"d\": 0}");
        assertTrue(parsed instanceof Map);
        Map<String, Object> root = (Map<String, Object>) parsed;
        List<Object> a = (List<Object>) root.get("a");
        assertEquals(6, a.size());
        assertEquals(1.0, (Double) a.get(0), 0.0);
        assertEquals(2.5, (Double) a.get(1), 0.0);
        assertEquals(-300.0, (Double) a.get(2), 0.0);
        assertEquals(Boolean.TRUE, a.get(3));
        assertEquals(Boolean.FALSE, a.get(4));
        assertNull(a.get(5));
        Map<String, Object> b = (Map<String, Object>) root.get("b");
        assertEquals("строка \"кавычка\" \n A/", b.get("c"));
        assertEquals(0.0, (Double) root.get("d"), 0.0);
    }

    @Test
    public void miniJsonRejectsBrokenInput() {
        assertNull(UpdateLogic.MiniJson.parse(null));
        assertNull(UpdateLogic.MiniJson.parse("{"));
        assertNull(UpdateLogic.MiniJson.parse("[1,]"));
        assertNull(UpdateLogic.MiniJson.parse("{\"a\":1} хвост"));
        assertNull(UpdateLogic.MiniJson.parse("tru"));
        assertNull(UpdateLogic.MiniJson.parse("01"));
        assertNull(UpdateLogic.MiniJson.parse("\"не закрыта"));
        assertNull(UpdateLogic.MiniJson.parse("{\"a\" 1}"));
    }

    @Test
    public void miniJsonSurvivesTooDeepInput() {
        StringBuilder deep = new StringBuilder();
        for (int i = 0; i < 500; i++) deep.append('[');
        for (int i = 0; i < 500; i++) deep.append(']');
        assertNull(UpdateLogic.MiniJson.parse(deep.toString()));
    }

    private static String release(String tag, boolean draft, boolean prerelease, String body, String assets) {
        return "{\"tag_name\":\"" + tag + "\",\"draft\":" + draft + ",\"prerelease\":" + prerelease
                + ",\"body\":\"" + body + "\",\"assets\":[" + assets + "]}";
    }

    private static String asset(String name, String url, long size) {
        return "{\"name\":\"" + name + "\",\"browser_download_url\":\"" + url + "\",\"size\":" + size + "}";
    }

    /** Строка ответа git-сервера: 4 hex-цифры длины (вместе с ними) и сама строка. */
    private static String pkt(String line) {
        return String.format("%04x", line.length() + 4) + line;
    }

    private static String sha(char c) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 40; i++) sb.append(c);
        return sb.toString();
    }
}
