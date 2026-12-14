package com.antiblock.app.util;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Минимальный JSON: разбор и сборка без сторонних библиотек.
 *
 * Нужен, чтобы логика приложения (ответы альтернативных клиентов YouTube,
 * настройки, кэши) работала одинаково и в Android, и в обычных модульных
 * тестах на JVM — без android.jar и без org.json, которого в тестах нет.
 */
public final class Json {

    private Json() { }

    /** Ошибка разбора. */
    public static final class JsonException extends Exception {
        public JsonException(String message) {
            super(message);
        }
    }

    public static final int OBJECT = 0;
    public static final int ARRAY = 1;
    public static final int STRING = 2;
    public static final int NUMBER = 3;
    public static final int BOOLEAN = 4;
    public static final int NULL = 5;

    /** Значение JSON. Объекты и массивы изменяемые: их собирают по частям. */
    public static final class Value {
        private final int kind;
        private final Map<String, Value> map;
        private final List<Value> list;
        private final String str;
        private final double num;
        private final boolean bool;

        private Value(int kind, Map<String, Value> map, List<Value> list, String str, double num, boolean bool) {
            this.kind = kind;
            this.map = map;
            this.list = list;
            this.str = str;
            this.num = num;
            this.bool = bool;
        }

        static Value ofMap(Map<String, Value> map) {
            return new Value(OBJECT, map, null, null, 0.0, false);
        }

        static Value ofList(List<Value> list) {
            return new Value(ARRAY, null, list, null, 0.0, false);
        }

        static Value ofText(String s) {
            return new Value(STRING, null, null, s, 0.0, false);
        }

        static Value ofNum(double n) {
            return new Value(NUMBER, null, null, null, n, false);
        }

        static Value ofBool(boolean b) {
            return new Value(BOOLEAN, null, null, null, 0.0, b);
        }

        static Value ofNull() {
            return new Value(NULL, null, null, null, 0.0, false);
        }

        public int kind() {
            return kind;
        }

        public boolean isObject() {
            return kind == OBJECT;
        }

        public boolean isArray() {
            return kind == ARRAY;
        }

        public boolean isString() {
            return kind == STRING;
        }

        public boolean isNumber() {
            return kind == NUMBER;
        }

        public boolean isBoolean() {
            return kind == BOOLEAN;
        }

        public boolean isNull() {
            return kind == NULL;
        }

        /** Поле объекта; null, если это не объект или поля нет. */
        public Value get(String key) {
            return map == null ? null : map.get(key);
        }

        /** Элемент массива; null, если это не массив или индекс за границей. */
        public Value at(int index) {
            return list == null || index < 0 || index >= list.size() ? null : list.get(index);
        }

        public int size() {
            if (map != null) return map.size();
            if (list != null) return list.size();
            return 0;
        }

        /** Элементы массива (пустой список, если это не массив). */
        public List<Value> items() {
            return list == null ? new ArrayList<Value>() : new ArrayList<Value>(list);
        }

        /** Ключи объекта (пустой список, если это не объект). */
        public List<String> keys() {
            return map == null ? new ArrayList<String>() : new ArrayList<String>(map.keySet());
        }

        /** Строка; def — если значение не строка. */
        public String asString(String def) {
            return kind == STRING ? str : def;
        }

        /** Число; def — если значение не число. */
        public double asNumber(double def) {
            return kind == NUMBER ? num : def;
        }

        public boolean asBoolean(boolean def) {
            return kind == BOOLEAN ? bool : def;
        }

        // ─── Сборка ────────────────────────────────────────────────────────

        public Value put(String key, Value v) {
            if (map != null) map.put(key, v == null ? NULL_VALUE : v);
            return this;
        }

        public Value put(String key, String v) {
            return put(key, Json.of(v));
        }

        public Value put(String key, double v) {
            return put(key, Json.of(v));
        }

        public Value put(String key, boolean v) {
            return put(key, Json.of(v));
        }

        public Value add(Value v) {
            if (list != null) list.add(v == null ? NULL_VALUE : v);
            return this;
        }

        public Value add(String v) {
            return add(Json.of(v));
        }
    }

    public static final Value NULL_VALUE = Value.ofNull();

    public static Value of(String s) {
        return s == null ? NULL_VALUE : Value.ofText(s);
    }

    public static Value of(double n) {
        return Value.ofNum(n);
    }

    public static Value of(boolean b) {
        return Value.ofBool(b);
    }

    public static Value object() {
        return Value.ofMap(new LinkedHashMap<String, Value>());
    }

    public static Value array() {
        return Value.ofList(new ArrayList<Value>());
    }

    // ─── Разбор ────────────────────────────────────────────────────────────

    public static Value parse(String text) throws JsonException {
        if (text == null) throw new JsonException("нет текста");
        Parser p = new Parser(text);
        Value v = p.value(0);
        p.skipWs();
        if (!p.eof()) throw new JsonException("лишний текст после значения");
        return v;
    }

    /** Разбор без исключений: null при любой ошибке. */
    public static Value parseOrNull(String text) {
        try {
            return parse(text);
        } catch (JsonException e) {
            return null;
        }
    }

    private static final class Parser {
        private final String s;
        private int i;

        Parser(String s) {
            this.s = s;
        }

        boolean eof() {
            return i >= s.length();
        }

        void skipWs() {
            while (i < s.length()) {
                char c = s.charAt(i);
                if (c == ' ' || c == '\t' || c == '\n' || c == '\r') i++;
                else break;
            }
        }

        Value value(int depth) throws JsonException {
            if (depth > 64) throw new JsonException("слишком глубоко");
            skipWs();
            if (eof()) throw new JsonException("неожиданный конец");
            char c = s.charAt(i);
            switch (c) {
                case '{':
                    return object(depth);
                case '[':
                    return array(depth);
                case '"':
                    return Json.of(string());
                case 't':
                    expect("true");
                    return Json.of(true);
                case 'f':
                    expect("false");
                    return Json.of(false);
                case 'n':
                    expect("null");
                    return NULL_VALUE;
                default:
                    return number();
            }
        }

        Value object(int depth) throws JsonException {
            Value out = Json.object();
            i++; // {
            skipWs();
            if (!eof() && s.charAt(i) == '}') {
                i++;
                return out;
            }
            while (true) {
                skipWs();
                if (eof() || s.charAt(i) != '"') throw new JsonException("ожидался ключ");
                String key = string();
                skipWs();
                if (eof() || s.charAt(i) != ':') throw new JsonException("ожидалось двоеточие");
                i++;
                out.put(key, value(depth + 1));
                skipWs();
                if (eof()) throw new JsonException("незакрытый объект");
                char c = s.charAt(i);
                if (c == ',') {
                    i++;
                    continue;
                }
                if (c == '}') {
                    i++;
                    return out;
                }
                throw new JsonException("ожидалась запятая или }");
            }
        }

        Value array(int depth) throws JsonException {
            Value out = Json.array();
            i++; // [
            skipWs();
            if (!eof() && s.charAt(i) == ']') {
                i++;
                return out;
            }
            while (true) {
                out.add(value(depth + 1));
                skipWs();
                if (eof()) throw new JsonException("незакрытый массив");
                char c = s.charAt(i);
                if (c == ',') {
                    i++;
                    continue;
                }
                if (c == ']') {
                    i++;
                    return out;
                }
                throw new JsonException("ожидалась запятая или ]");
            }
        }

        String string() throws JsonException {
            i++; // открывающая кавычка
            StringBuilder out = new StringBuilder();
            while (true) {
                if (eof()) throw new JsonException("незакрытая строка");
                char c = s.charAt(i++);
                if (c == '"') return out.toString();
                if (c != '\\') {
                    out.append(c);
                    continue;
                }
                if (eof()) throw new JsonException("незаконченная escape-последовательность");
                char e = s.charAt(i++);
                switch (e) {
                    case '"': out.append('"'); break;
                    case '\\': out.append('\\'); break;
                    case '/': out.append('/'); break;
                    case 'b': out.append('\b'); break;
                    case 'f': out.append('\f'); break;
                    case 'n': out.append('\n'); break;
                    case 'r': out.append('\r'); break;
                    case 't': out.append('\t'); break;
                    case 'u':
                        if (i + 4 > s.length()) throw new JsonException("короткий \\u");
                        out.append((char) Integer.parseInt(s.substring(i, i + 4), 16));
                        i += 4;
                        break;
                    default:
                        throw new JsonException("неизвестная escape-последовательность");
                }
            }
        }

        Value number() throws JsonException {
            int start = i;
            while (i < s.length()) {
                char c = s.charAt(i);
                if ((c >= '0' && c <= '9') || c == '-' || c == '+' || c == '.' || c == 'e' || c == 'E') i++;
                else break;
            }
            if (start == i) throw new JsonException("неожиданный символ");
            try {
                return Json.of(Double.parseDouble(s.substring(start, i)));
            } catch (NumberFormatException e) {
                throw new JsonException("плохое число");
            }
        }

        void expect(String word) throws JsonException {
            if (!s.startsWith(word, i)) throw new JsonException("ожидалось " + word);
            i += word.length();
        }
    }

    // ─── Сборка ────────────────────────────────────────────────────────────

    public static String stringify(Value v) {
        StringBuilder out = new StringBuilder();
        write(out, v == null ? NULL_VALUE : v);
        return out.toString();
    }

    private static void write(StringBuilder out, Value v) {
        switch (v.kind()) {
            case OBJECT: {
                out.append('{');
                boolean first = true;
                for (String key : v.keys()) {
                    if (!first) out.append(',');
                    first = false;
                    string(out, key);
                    out.append(':');
                    write(out, v.get(key));
                }
                out.append('}');
                break;
            }
            case ARRAY: {
                out.append('[');
                List<Value> items = v.items();
                for (int i = 0; i < items.size(); i++) {
                    if (i > 0) out.append(',');
                    write(out, items.get(i));
                }
                out.append(']');
                break;
            }
            case STRING:
                string(out, v.asString(""));
                break;
            case NUMBER:
                out.append(number(v.asNumber(0)));
                break;
            case BOOLEAN:
                out.append(v.asBoolean(false) ? "true" : "false");
                break;
            default:
                out.append("null");
        }
    }

    /** Число без лишнего «.0» у целых — чтобы кэши и настройки читались глазами. */
    private static String number(double d) {
        if (Double.isNaN(d) || Double.isInfinite(d)) return "0";
        if (d == Math.rint(d) && Math.abs(d) < 9.0e15) return Long.toString((long) d);
        return Double.toString(d);
    }

    private static void string(StringBuilder out, String s) {
        out.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': out.append("\\\""); break;
                case '\\': out.append("\\\\"); break;
                case '\n': out.append("\\n"); break;
                case '\r': out.append("\\r"); break;
                case '\t': out.append("\\t"); break;
                case '\b': out.append("\\b"); break;
                case '\f': out.append("\\f"); break;
                default:
                    if (c < 0x20) {
                        out.append(String.format("\\u%04x", (int) c));
                    } else {
                        out.append(c);
                    }
            }
        }
        out.append('"');
    }
}
