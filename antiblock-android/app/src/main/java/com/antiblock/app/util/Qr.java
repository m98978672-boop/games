package com.antiblock.app.util;

/**
 * Генератор QR-кодов: байтовый режим, уровни коррекции L и M, версии 1–10.
 * Свой, без сторонних библиотек: подписку и зеркала можно показать на экране
 * и отсканировать камерой другого устройства.
 *
 * Алгоритм — стандарт ISO/IEC 18004: кодирование данных, коррекция ошибок
 * Рида — Соломона (GF(256), примитивный многочлен x^8 + x^4 + x^3 + x^2 + 1),
 * служебные узоры, 8 масок с выбором по штрафу.
 */
public final class Qr {

    private Qr() { }

    /** Низкая коррекция: больше данных, меньше запас прочности. */
    public static final int LOW = 0;
    /** Средняя коррекция: оптимально для экрана. */
    public static final int MEDIUM = 1;

    private static final int MAX_VERSION = 10;

    // По каждой версии и уровню: {число проверочных байт на блок, блоков в группе 1,
    // данных в блоке группы 1, блоков в группе 2, данных в блоке группы 2}.
    private static final int[][][] BLOCKS = {
            { { 7, 1, 19, 0, 0 }, { 10, 1, 16, 0, 0 } },   // 1
            { { 10, 1, 34, 0, 0 }, { 16, 1, 28, 0, 0 } },  // 2
            { { 15, 1, 55, 0, 0 }, { 26, 1, 44, 0, 0 } },  // 3
            { { 20, 1, 80, 0, 0 }, { 18, 2, 32, 0, 0 } },  // 4
            { { 26, 1, 108, 0, 0 }, { 24, 2, 43, 0, 0 } }, // 5
            { { 18, 2, 68, 0, 0 }, { 16, 4, 27, 0, 0 } },  // 6
            { { 20, 2, 78, 0, 0 }, { 18, 4, 31, 0, 0 } },  // 7
            { { 24, 2, 97, 0, 0 }, { 22, 2, 38, 2, 39 } }, // 8
            { { 30, 2, 116, 0, 0 }, { 22, 3, 36, 2, 37 } },// 9
            { { 18, 2, 68, 2, 69 }, { 26, 4, 43, 1, 44 } },// 10
    };

    /** Координаты центров выравнивающих узоров по версиям. */
    private static final int[][] ALIGN = {
            {}, { 6, 18 }, { 6, 22 }, { 6, 26 }, { 6, 30 }, { 6, 34 },
            { 6, 22, 38 }, { 6, 24, 42 }, { 6, 26, 46 }, { 6, 28, 50 },
    };

    private static final int[] EXP = new int[512];
    private static final int[] LOG = new int[256];

    static {
        int x = 1;
        for (int i = 0; i < 255; i++) {
            EXP[i] = x;
            LOG[x] = i;
            x <<= 1;
            if ((x & 0x100) != 0) x ^= 0x11D;
        }
        for (int i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    }

    /** Матрица модулей: true — тёмный. */
    public static final class Matrix {
        public final int size;
        private final boolean[][] dark;

        Matrix(int size) {
            this.size = size;
            this.dark = new boolean[size][size];
        }

        public boolean get(int row, int col) {
            return dark[row][col];
        }

        void set(int row, int col, boolean value) {
            dark[row][col] = value;
        }
    }

    /** Сколько байт данных вмещает версия при уровне коррекции. */
    public static int capacity(int version, int level) {
        int[] b = BLOCKS[version - 1][level];
        return b[1] * b[2] + b[3] * b[4];
    }

    /**
     * Закодировать строку (UTF-8). Возвращает матрицу без полей вокруг —
     * при показе нужен отступ в 4 модуля.
     *
     * @throws IllegalArgumentException если текст не помещается в версии 1–10
     */
    public static Matrix encode(String text, int level) {
        byte[] data = utf8(text == null ? "" : text);
        int version = 0;
        for (int v = 1; v <= MAX_VERSION; v++) {
            int bits = 4 + countBits(v) + data.length * 8;
            if (bits <= capacity(v, level) * 8) {
                version = v;
                break;
            }
        }
        if (version == 0) throw new IllegalArgumentException("Строка слишком длинная для QR: " + data.length + " байт");

        int[] dataWords = buildData(data, version, level);
        int[] all = interleave(dataWords, version, level);

        Matrix m = new Matrix(17 + 4 * version);
        boolean[][] fixed = new boolean[m.size][m.size];
        drawFunction(m, fixed, version);
        placeData(m, fixed, all);
        applyBestMask(m, fixed, level);
        return m;
    }

    private static byte[] utf8(String s) {
        byte[] out = new byte[s.length() * 4];
        int n = 0;
        int i = 0;
        while (i < s.length()) {
            int cp = s.charAt(i);
            int step = 1;
            if (Character.isHighSurrogate((char) cp) && i + 1 < s.length() && Character.isLowSurrogate(s.charAt(i + 1))) {
                cp = Character.toCodePoint((char) cp, s.charAt(i + 1));
                step = 2;
            }
            if (cp < 0x80) {
                out[n++] = (byte) cp;
            } else if (cp < 0x800) {
                out[n++] = (byte) (0xC0 | (cp >> 6));
                out[n++] = (byte) (0x80 | (cp & 0x3F));
            } else if (cp < 0x10000) {
                out[n++] = (byte) (0xE0 | (cp >> 12));
                out[n++] = (byte) (0x80 | ((cp >> 6) & 0x3F));
                out[n++] = (byte) (0x80 | (cp & 0x3F));
            } else {
                out[n++] = (byte) (0xF0 | (cp >> 18));
                out[n++] = (byte) (0x80 | ((cp >> 12) & 0x3F));
                out[n++] = (byte) (0x80 | ((cp >> 6) & 0x3F));
                out[n++] = (byte) (0x80 | (cp & 0x3F));
            }
            i += step;
        }
        byte[] res = new byte[n];
        System.arraycopy(out, 0, res, 0, n);
        return res;
    }

    // ─── Данные ────────────────────────────────────────────────────────────

    private static int[] buildData(byte[] data, int version, int level) {
        int cap = capacity(version, level);
        int[] bits = new int[cap * 8];
        int n = 0;
        n = put(bits, n, 4, 4);                        // режим: байты
        n = put(bits, n, data.length, countBits(version)); // длина
        for (byte b : data) n = put(bits, n, b & 0xFF, 8);
        int end = cap * 8;
        for (int i = 0; i < 4 && n < end; i++) bits[n++] = 0; // признак конца
        n = (n + 7) / 8 * 8;                    // до границы байта
        boolean first = true;
        while (n < end) {                       // заполнение 0xEC, 0x11
            n = put(bits, n, first ? 0xEC : 0x11, 8);
            first = !first;
        }
        int[] words = new int[cap];
        for (int i = 0; i < cap; i++) {
            int w = 0;
            for (int k = 0; k < 8; k++) w = (w << 1) | bits[i * 8 + k];
            words[i] = w;
        }
        return words;
    }

    /** Сколько бит занимает длина данных в байтовом режиме. */
    private static int countBits(int version) {
        return version <= 9 ? 8 : 16;
    }

    private static int put(int[] bits, int at, int value, int count) {
        for (int i = count - 1; i >= 0; i--) bits[at++] = (value >>> i) & 1;
        return at;
    }

    private static int[] interleave(int[] data, int version, int level) {
        int[] b = BLOCKS[version - 1][level];
        int ecCount = b[0];
        int blocks = b[1] + b[3];
        int total = blocks * ecCount + data.length;
        int[] out = new int[total];
        int[][] dataBlocks = new int[blocks][];
        int[][] ecBlocks = new int[blocks][];
        int[] generator = generator(ecCount);
        int offset = 0;
        for (int i = 0; i < blocks; i++) {
            int len = i < b[1] ? b[2] : b[4];
            int[] block = new int[len];
            System.arraycopy(data, offset, block, 0, len);
            offset += len;
            dataBlocks[i] = block;
            ecBlocks[i] = remainder(block, generator);
        }
        int n = 0;
        int maxLen = Math.max(b[2], b[4]);
        for (int i = 0; i < maxLen; i++) {
            for (int k = 0; k < blocks; k++) {
                if (i < dataBlocks[k].length) out[n++] = dataBlocks[k][i];
            }
        }
        for (int i = 0; i < ecCount; i++) {
            for (int k = 0; k < blocks; k++) out[n++] = ecBlocks[k][i];
        }
        return out;
    }

    // ─── Коррекция ошибок ──────────────────────────────────────────────────

    private static int mul(int a, int b) {
        return a == 0 || b == 0 ? 0 : EXP[LOG[a] + LOG[b]];
    }

    /** Порождающий многочлен x^e + g[1]·x^(e-1) + … + g[e]. */
    private static int[] generator(int degree) {
        int[] g = new int[degree + 1];
        g[0] = 1;
        for (int i = 0; i < degree; i++) {
            for (int j = i + 1; j >= 1; j--) g[j] ^= mul(g[j - 1], EXP[i]);
        }
        return g;
    }

    /** Остаток от деления блока данных на порождающий многочлен. */
    private static int[] remainder(int[] data, int[] g) {
        int degree = g.length - 1;
        int[] rem = new int[degree];
        for (int word : data) {
            int factor = word ^ rem[0];
            for (int j = 0; j < degree - 1; j++) rem[j] = rem[j + 1] ^ mul(g[j + 1], factor);
            rem[degree - 1] = mul(g[degree], factor);
        }
        return rem;
    }

    // ─── Матрица ───────────────────────────────────────────────────────────

    private static void setFunction(Matrix m, boolean[][] fixed, int row, int col, boolean dark) {
        m.set(row, col, dark);
        fixed[row][col] = true;
    }

    private static void drawFunction(Matrix m, boolean[][] fixed, int version) {
        int size = m.size;
        for (int i = 0; i < size; i++) {
            setFunction(m, fixed, 6, i, i % 2 == 0);   // синхрополосы
            setFunction(m, fixed, i, 6, i % 2 == 0);
        }
        finder(m, fixed, 0, 0);
        finder(m, fixed, 0, size - 7);
        finder(m, fixed, size - 7, 0);
        int[] centers = ALIGN[version - 1];
        for (int a = 0; a < centers.length; a++) {
            for (int b = 0; b < centers.length; b++) {
                boolean corner = (a == 0 && b == 0) || (a == 0 && b == centers.length - 1)
                        || (a == centers.length - 1 && b == 0);
                if (!corner) alignment(m, fixed, centers[a], centers[b]);
            }
        }
        // Области под информацию о формате и версии (заполнятся позже).
        for (int i = 0; i <= 8; i++) {
            if (i != 6) {
                setFunction(m, fixed, 8, i, false);
                setFunction(m, fixed, i, 8, false);
            }
        }
        for (int i = 0; i < 8; i++) {
            setFunction(m, fixed, 8, size - 1 - i, false);
            setFunction(m, fixed, size - 1 - i, 8, false);
        }
        setFunction(m, fixed, size - 8, 8, true); // всегда тёмный модуль
        if (version >= 7) {
            int rem = version;
            for (int i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
            int bits = (version << 12) | rem;
            for (int i = 0; i < 18; i++) {
                boolean dark = ((bits >>> i) & 1) != 0;
                int a = size - 11 + i % 3;
                int b = i / 3;
                setFunction(m, fixed, b, a, dark);
                setFunction(m, fixed, a, b, dark);
            }
        }
    }

    private static void finder(Matrix m, boolean[][] fixed, int row, int col) {
        for (int r = -1; r <= 7; r++) {
            for (int c = -1; c <= 7; c++) {
                int rr = row + r;
                int cc = col + c;
                if (rr < 0 || rr >= m.size || cc < 0 || cc >= m.size) continue;
                boolean inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
                boolean onRing = r == 0 || r == 6 || c == 0 || c == 6;
                boolean inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
                setFunction(m, fixed, rr, cc, inOuter && (onRing || inCore));
            }
        }
    }

    private static void alignment(Matrix m, boolean[][] fixed, int row, int col) {
        for (int r = -2; r <= 2; r++) {
            for (int c = -2; c <= 2; c++) {
                boolean dark = Math.max(Math.abs(r), Math.abs(c)) != 1;
                setFunction(m, fixed, row + r, col + c, dark);
            }
        }
    }

    private static void placeData(Matrix m, boolean[][] fixed, int[] words) {
        int size = m.size;
        int bit = 0;
        int total = words.length * 8;
        for (int right = size - 1; right >= 1; right -= 2) {
            if (right == 6) right = 5;
            boolean upward = ((right + 1) & 2) == 0;
            for (int v = 0; v < size; v++) {
                int row = upward ? size - 1 - v : v;
                for (int j = 0; j < 2; j++) {
                    int col = right - j;
                    if (fixed[row][col] || bit >= total) continue;
                    m.set(row, col, ((words[bit >>> 3] >>> (7 - (bit & 7))) & 1) != 0);
                    bit++;
                }
            }
        }
    }

    private static boolean maskBit(int mask, int row, int col) {
        switch (mask) {
            case 0: return (row + col) % 2 == 0;
            case 1: return row % 2 == 0;
            case 2: return col % 3 == 0;
            case 3: return (row + col) % 3 == 0;
            case 4: return (col / 3 + row / 2) % 2 == 0;
            case 5: return row * col % 2 + row * col % 3 == 0;
            case 6: return (row * col % 2 + row * col % 3) % 2 == 0;
            default: return ((row + col) % 2 + row * col % 3) % 2 == 0;
        }
    }

    private static void applyMask(Matrix m, boolean[][] fixed, int mask) {
        for (int r = 0; r < m.size; r++) {
            for (int c = 0; c < m.size; c++) {
                if (!fixed[r][c] && maskBit(mask, r, c)) m.set(r, c, !m.get(r, c));
            }
        }
    }

    private static void drawFormat(Matrix m, int mask, int level) {
        int data = ((level == LOW ? 1 : 0) << 3) | mask;
        int rem = data;
        for (int i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        int bits = ((data << 10) | rem) ^ 0x5412;
        int size = m.size;
        for (int i = 0; i <= 5; i++) m.set(i, 8, bit(bits, i));
        m.set(7, 8, bit(bits, 6));
        m.set(8, 8, bit(bits, 7));
        m.set(8, 7, bit(bits, 8));
        for (int i = 9; i < 15; i++) m.set(8, 14 - i, bit(bits, i));
        for (int i = 0; i < 8; i++) m.set(8, size - 1 - i, bit(bits, i));
        for (int i = 8; i < 15; i++) m.set(size - 15 + i, 8, bit(bits, i));
    }

    private static boolean bit(int value, int index) {
        return ((value >>> index) & 1) != 0;
    }

    private static void applyBestMask(Matrix m, boolean[][] fixed, int level) {
        int best = 0;
        int bestPenalty = Integer.MAX_VALUE;
        for (int mask = 0; mask < 8; mask++) {
            applyMask(m, fixed, mask);
            drawFormat(m, mask, level);
            int penalty = penalty(m);
            if (penalty < bestPenalty) {
                bestPenalty = penalty;
                best = mask;
            }
            applyMask(m, fixed, mask); // вернуть как было
        }
        applyMask(m, fixed, best);
        drawFormat(m, best, level);
    }

    /** Штраф за некрасивость: серии, квадраты, «искатель» в данных, перекос тёмного. */
    private static int penalty(Matrix m) {
        int size = m.size;
        int score = 0;
        for (int pass = 0; pass < 2; pass++) {
            for (int a = 0; a < size; a++) {
                int run = 1;
                boolean prev = pass == 0 ? m.get(a, 0) : m.get(0, a);
                for (int b = 1; b < size; b++) {
                    boolean cur = pass == 0 ? m.get(a, b) : m.get(b, a);
                    if (cur == prev) {
                        run++;
                    } else {
                        if (run >= 5) score += 3 + (run - 5);
                        run = 1;
                        prev = cur;
                    }
                }
                if (run >= 5) score += 3 + (run - 5);
            }
        }
        for (int r = 0; r < size - 1; r++) {
            for (int c = 0; c < size - 1; c++) {
                boolean v = m.get(r, c);
                if (v == m.get(r, c + 1) && v == m.get(r + 1, c) && v == m.get(r + 1, c + 1)) score += 3;
            }
        }
        // Узор 1:1:3:1:1 с четырьмя светлыми модулями рядом — как у настоящего искателя.
        for (int a = 0; a < size; a++) {
            for (int b = 0; b < size; b++) {
                if (b + 6 < size && finderLike(m, a, b, true)) score += 40;
                if (a + 6 < size && finderLike(m, a, b, false)) score += 40;
            }
        }
        int dark = 0;
        for (int r = 0; r < size; r++) {
            for (int c = 0; c < size; c++) {
                if (m.get(r, c)) dark++;
            }
        }
        int percent = dark * 100 / (size * size);
        int k = Math.min(Math.abs(percent - 50) / 5, 10);
        return score + k * 10;
    }

    private static boolean finderLike(Matrix m, int row, int col, boolean horizontal) {
        boolean[] p = new boolean[7];
        for (int i = 0; i < 7; i++) {
            p[i] = horizontal ? m.get(row, col + i) : m.get(row + i, col);
        }
        if (!(p[0] && !p[1] && p[2] && p[3] && p[4] && !p[5] && p[6])) return false;
        int size = m.size;
        boolean before = true;
        boolean after = true;
        for (int i = 1; i <= 4; i++) {
            int b = col - i;
            int a2 = col + 6 + i;
            if (horizontal) {
                if (b >= 0 && m.get(row, b)) before = false;
                if (a2 < size && m.get(row, a2)) after = false;
            } else {
                int up = row - i;
                int down = row + 6 + i;
                if (up >= 0 && m.get(up, col)) before = false;
                if (down < size && m.get(down, col)) after = false;
            }
        }
        return before || after;
    }
}
