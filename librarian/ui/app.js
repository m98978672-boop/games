/* Библиотекарь — тонкий клиент локального ядра. Никаких внешних библиотек. */
"use strict";

const state = { token: "", status: null, busy: false, pages: [] };

const $ = (sel) => document.querySelector(sel);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

/* ---------------- сеть ---------------- */

async function api(path, options = {}) {
  const opts = { ...options, headers: { ...(options.headers || {}) } };
  if (opts.body) {
    opts.headers["Content-Type"] = "application/json";
    opts.headers["X-Librarian-Token"] = state.token;
  }
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
  return data;
}

const post = (path, body) => api(path, { method: "POST", body: JSON.stringify(body || {}) });

/* ---------------- отрисовка чата ---------------- */

function addMessage(role, text, extra = {}) {
  const wrap = el("div", "msg " + role);
  const bubble = el("div", "bubble", text);
  wrap.appendChild(bubble);

  const meta = el("div", "meta");
  if (extra.toolCalls && extra.toolCalls.length) {
    extra.toolCalls.forEach((call) => {
      const label = call.tool + (call.ok === false ? " ✕" : " ✓");
      meta.appendChild(el("span", "chip " + (call.ok === false ? "bad" : "ok"), label));
    });
  }
  if (extra.thermal && extra.thermal.temp_c !== null && extra.thermal.temp_c !== undefined) {
    meta.appendChild(el("span", "chip", "🌡 " + extra.thermal.temp_c + " °C · " + extra.thermal.level));
  }
  if (extra.ms) meta.appendChild(el("span", "chip", (extra.ms / 1000).toFixed(1) + " с"));
  if (meta.childNodes.length) wrap.appendChild(meta);

  $("#messages").appendChild(wrap);
  $("#messages").scrollTop = $("#messages").scrollHeight;
  return wrap;
}

function typingIndicator() {
  const wrap = el("div", "msg agent");
  const bubble = el("div", "bubble");
  const dots = el("span", "typing");
  dots.innerHTML = "<i></i><i></i><i></i>";
  bubble.appendChild(dots);
  wrap.appendChild(bubble);
  $("#messages").appendChild(wrap);
  $("#messages").scrollTop = $("#messages").scrollHeight;
  return wrap;
}

/* ---------------- статус ---------------- */

const LEVEL_RU = { nominal: "спокойно", warm: "тепло", hot: "горячо", critical: "перегрев" };

function renderStatus(status) {
  if (!status) return;
  state.status = status;
  const t = status.thermal || {};
  const lib = status.library || {};
  const tempText = t.temp_c === null || t.temp_c === undefined ? "датчик не найден" : t.temp_c + " °C";
  const pill = $("#pill-thermal");
  pill.textContent = "🌡 " + tempText;
  const hasTemp = t.temp_c !== null && t.temp_c !== undefined;
  pill.className = "pill " + (hasTemp ? (t.level || "") : "warm");

  const mem = $("#pill-memory");
  mem.textContent = "📚 " + (lib.pages_in_catalog ?? 0) + " стр.";
  mem.className = "pill ok";

  const model = $("#pill-model");
  model.textContent = "⚙ " + ((status.llm && status.llm.model) || "демо-разум");

  $("#mode-line").textContent =
    (status.config.demo_library ? "демо-облако" : "облачная библиотека") +
    " · цель " + status.config.target_temp_c + " °C · " +
    (hasTemp ? (LEVEL_RU[t.level] || t.level || "—") : "датчика нет, осторожный режим");

  $("#th-temp").textContent = tempText;
  $("#th-target").textContent = status.config.target_temp_c + " °C";
  $("#th-level").textContent = LEVEL_RU[t.level] || t.level || "—";
  $("#th-source").textContent = t.source || "—";
  $("#th-prio").textContent = t.priority || "—";
  const bar = $("#th-bar");
  const ratio = t.temp_c ? Math.min(100, Math.max(0, (t.temp_c / Math.max(1, status.config.target_temp_c)) * 100)) : 0;
  bar.style.width = ratio + "%";
  bar.className = t.level || "";
  $("#th-note").textContent = (t.throttles && t.throttles.length)
    ? "Ограничения: " + t.throttles.join("; ")
    : "Ограничения не требуются.";

  $("#memory-stats").textContent =
    "Каталог: " + ((lib.catalog_bytes || 0) / 1024).toFixed(1) + " КБ · " +
    "тел страниц на диске: " + (lib.local_page_bodies ?? 0) + " · " +
    "ОЗУ-кэш: " + (lib.ram_cache_pages ?? 0) + " стр." +
    (lib.last_error ? " · ошибка: " + lib.last_error : "");

  renderJournal(status.recent_audit || []);
}

function renderJournal(rows) {
  const list = $("#journal");
  list.innerHTML = "";
  if (!rows.length) {
    list.appendChild(el("li", "muted", "Пока пусто."));
    return;
  }
  rows.forEach((row) => {
    const li = el("li", row.allowed ? "" : "denied");
    li.appendChild(el("time", "", row.at + " · " + row.kind));
    li.appendChild(el("span", "", row.summary + (row.allowed ? "" : " [запрещено]")));
    list.appendChild(li);
  });
}

async function refreshStatus() {
  try {
    renderStatus(await api("/api/status"));
  } catch (err) {
    $("#mode-line").textContent = "нет связи с ядром: " + err.message;
  }
}

/* ---------------- память ---------------- */

async function loadPages(query = "") {
  try {
    const data = await post("/api/memory/search", { query });
    state.pages = data.pages || [];
    const list = $("#pages");
    list.innerHTML = "";
    if (!state.pages.length) {
      list.appendChild(el("li", "muted", "В каталоге нет страниц по запросу."));
      return;
    }
    state.pages.forEach((page) => {
      const li = el("li");
      li.appendChild(el("div", "kind", page.kind));
      li.appendChild(el("div", "title", page.title));
      li.appendChild(el("div", "sub", page.id + " → " + page.location));
      li.addEventListener("click", () => openPage(page.id));
      list.appendChild(li);
    });
  } catch (err) {
    $("#pages").innerHTML = "";
    $("#pages").appendChild(el("li", "muted", "Ошибка: " + err.message));
  }
}

async function openPage(pageId) {
  try {
    const data = await api("/api/page/" + encodeURIComponent(pageId));
    const meta = data.meta || {};
    addMessage(
      "system",
      "Страница «" + meta.title + "» (" + meta.id + ")\n" +
      "адрес: " + meta.location + " · версия: " + meta.revision + "\n\n" + data.content
    );
  } catch (err) {
    addMessage("system", "Не удалось прочитать страницу: " + err.message);
  }
}

/* ---------------- чат ---------------- */

async function send(message) {
  if (state.busy || !message.trim()) return;
  state.busy = true;
  $("#btn-send").disabled = true;
  addMessage("user", message);
  const typing = typingIndicator();
  try {
    const reply = await post("/api/chat", { message });
    typing.remove();
    addMessage("agent", reply.text, {
      toolCalls: reply.tool_calls,
      thermal: reply.thermal,
      ms: reply.ms,
    });
    if (reply.thermal && reply.thermal.level !== "nominal") renderStatus(await api("/api/status"));
    loadPages($("#search").value);
  } catch (err) {
    typing.remove();
    addMessage("system", "Ошибка: " + err.message);
  } finally {
    state.busy = false;
    $("#btn-send").disabled = false;
  }
}

/* ---------------- настройки ---------------- */

function fillSettings(cfg) {
  $("#cfg-target").value = cfg.target_temp_c;
  $("#cfg-library").value = cfg.library_url || "";
  $("#cfg-library-token").placeholder = cfg.library_token_set ? cfg.library_token : "не задан";
  $("#cfg-llm").value = cfg.llm_url || "";
  $("#cfg-model").value = cfg.llm_model || "";
  $("#cfg-key").placeholder = cfg.llm_api_key_set ? cfg.llm_api_key : "не задан";
  $("#cfg-write").checked = !!cfg.allow_fs_write;
  $("#cfg-roots").value = (cfg.allowed_write_roots || []).join("; ");
}

async function saveSettings() {
  const patch = {
    target_temp_c: Number($("#cfg-target").value) || 60,
    library_url: $("#cfg-library").value.trim(),
    llm_url: $("#cfg-llm").value.trim(),
    llm_model: $("#cfg-model").value.trim(),
    allow_fs_write: $("#cfg-write").checked,
    allowed_write_roots: $("#cfg-roots").value.split(";").map((s) => s.trim()).filter(Boolean),
  };
  if ($("#cfg-library-token").value.trim()) patch.library_token = $("#cfg-library-token").value.trim();
  if ($("#cfg-key").value.trim()) patch.llm_api_key = $("#cfg-key").value.trim();
  try {
    const data = await post("/api/config", patch);
    $("#cfg-result").textContent = "Сохранено. Адрес библиотеки применится после перезапуска агента.";
    fillSettings(data.config);
    renderStatus(data.status);
  } catch (err) {
    $("#cfg-result").textContent = "Ошибка: " + err.message;
  }
}

/* ---------------- события ---------------- */

function bind() {
  const input = $("#input");
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(180, input.scrollHeight) + "px";
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      $("#composer").requestSubmit();
    }
  });
  $("#composer").addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value;
    input.value = "";
    input.style.height = "auto";
    send(text);
  });
  $("#btn-remember").addEventListener("click", () => {
    input.value = "запомни: ";
    input.focus();
  });
  $("#btn-panel").addEventListener("click", () => $("#panel").classList.toggle("open"));
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t === tab));
      document.querySelectorAll(".tab-body").forEach((body) => {
        body.classList.toggle("hidden", body.dataset.body !== tab.dataset.tab);
      });
    });
  });
  $("#search").addEventListener("input", (event) => loadPages(event.target.value));
  $("#btn-sync").addEventListener("click", async () => {
    try {
      const data = await post("/api/memory/sync", {});
      addMessage("system", "Каталог синхронизирован из облака: " + data.pages + " стр." +
        (data.error ? " · ошибка: " + data.error : ""));
      loadPages("");
      refreshStatus();
    } catch (err) {
      addMessage("system", "Синхронизация не удалась: " + err.message);
    }
  });
  $("#btn-save").addEventListener("click", saveSettings);
  $("#btn-shortcut").addEventListener("click", async () => {
    try {
      const data = await post("/api/shortcut", {});
      $("#cfg-result").textContent = data.detail + (data.path ? " · " + data.path : "");
    } catch (err) {
      $("#cfg-result").textContent = "Ошибка: " + err.message;
    }
  });
  $("#btn-quit").addEventListener("click", async () => {
    if (!confirm("Завершить агента? Память останется в каталоге и в облаке.")) return;
    await post("/api/quit", {}).catch(() => {});
    document.body.innerHTML = '<div style="padding:40px;font:16px system-ui;color:#93a0b4">Агент завершён. Ярлык на рабочем столе запустит его снова.</div>';
  });
}

async function boot() {
  bind();
  try {
    const data = await api("/api/bootstrap");
    state.token = data.token;
    renderStatus(data.status);
    fillSettings(data.config);
    addMessage("agent", data.greeting);
    loadPages("");
  } catch (err) {
    addMessage("system", "Ядро не ответило: " + err.message + ". Запустите «Библиотекарь» заново.");
  }
  setInterval(refreshStatus, 6000);
}

document.addEventListener("DOMContentLoaded", boot);
