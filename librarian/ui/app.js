/* Библиотекарь — тонкий клиент локального ядра. Без внешних библиотек и CDN. */
"use strict";

const state = { token: "", status: null, busy: false, pages: [], version: "", dataDir: "", models: [] };

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

const esc = (text) => String(text ?? "");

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

/* ---------------- чат ---------------- */

const AVATARS = { agent: "✦", user: "Я", system: "!" };

function addMessage(role, text, extra = {}) {
  const wrap = el("div", "msg " + role);
  wrap.appendChild(el("div", "msg-avatar", AVATARS[role] || "·"));

  const content = el("div", "msg-content");
  content.appendChild(el("div", "bubble", esc(text)));

  const meta = el("div", "meta");
  (extra.toolCalls || []).forEach((call) => {
    const ok = call.ok !== false;
    meta.appendChild(el("span", "tag " + (ok ? "ok" : "bad"), call.tool + (ok ? " ✓" : " ✕")));
  });
  if (extra.thermal && extra.thermal.temp_c !== null && extra.thermal.temp_c !== undefined) {
    meta.appendChild(el("span", "tag", "🌡 " + extra.thermal.temp_c + " °C"));
  }
  if (extra.model) meta.appendChild(el("span", "tag", "🧩 " + extra.model));
  if (extra.task) meta.appendChild(el("span", "tag", extra.task));
  if (extra.ms) meta.appendChild(el("span", "tag", (extra.ms / 1000).toFixed(1) + " с"));
  if (meta.childNodes.length) content.appendChild(meta);

  wrap.appendChild(content);
  $("#messages").appendChild(wrap);
  $("#messages").scrollTop = $("#messages").scrollHeight;
  return wrap;
}

function typingIndicator() {
  const wrap = el("div", "msg agent");
  wrap.appendChild(el("div", "msg-avatar", AVATARS.agent));
  const content = el("div", "msg-content");
  const bubble = el("div", "bubble");
  const dots = el("span", "typing");
  dots.innerHTML = "<i></i><i></i><i></i>";
  bubble.appendChild(dots);
  content.appendChild(bubble);
  wrap.appendChild(content);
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
  const brain = status.brain || {};
  const hasTemp = t.temp_c !== null && t.temp_c !== undefined;
  const tempText = hasTemp ? t.temp_c + " °C" : "нет датчика";

  const brainPill = $("#pill-brain");
  brainPill.textContent = brain.running ? "🧠 думает" : (brain.installed ? "🧠 спит" : "🧠 демо");
  brainPill.className = "chip-pill " + (brain.running ? "ok" : "");

  const pill = $("#pill-thermal");
  pill.textContent = "🌡 " + tempText;
  pill.className = "chip-pill " + (hasTemp ? (t.level || "") : "warm");

  const models = status.models || state.models || [];
  state.models = models;
  const cloudReady = models.filter((m) => m.provider === "cloud" && m.ready).length;
  const cloudPill = $("#pill-cloud");
  cloudPill.textContent = "☁ " + (cloudReady || "выкл");
  cloudPill.className = "chip-pill " + (cloudReady ? "ok" : "");
  renderModels(models);

  const mem = $("#pill-memory");
  mem.textContent = "📚 " + (lib.pages_in_catalog ?? 0);
  mem.className = "chip-pill ok";

  $("#mode-line").textContent =
    (status.config.demo_library ? "память: демо" : "память: облако") +
    " · " + (status.llm.model || "демо-разум") +
    " · цель " + status.config.target_temp_c + " °C";

  $("#brain-note").textContent = brain.running ? "модель загружена" : (brain.installed ? "модель спит" : "демо-разум");

  // вкладка «Мозги»
  $("#br-state").textContent = brain.running ? "работает" : (brain.installed ? "спит" : "не установлены");
  $("#br-model").textContent = brain.model || "—";
  $("#br-size").textContent = brain.model_bytes ? (brain.model_bytes / 1e9).toFixed(2) + " ГБ" : "—";
  $("#br-params").textContent = brain.threads ? brain.threads + " / " + brain.ctx : "—";
  $("#br-port").textContent = brain.port || "—";
  $("#br-hint").textContent = brain.installed
    ? "Модель работает локально, интернет не нужен. В «жару» агент её усыпляет."
    : "Мозги не установлены: запустите установочный файл — он скачает модель сам.";

  $("#menu-brain-label").textContent = brain.running ? "Мозги: работают" : (brain.installed ? "Мозги: спят" : "Мозги не установлены");
  $("#menu-brain-hint").textContent = brain.installed ? "нажмите, чтобы разбудить" : "нужен установщик";

  // вкладка «Тепло»
  $("#th-temp").textContent = tempText;
  $("#th-target").textContent = status.config.target_temp_c + " °C";
  $("#th-level").textContent = LEVEL_RU[t.level] || t.level || "—";
  $("#th-source").textContent = t.source || "—";
  $("#th-prio").textContent = t.priority || "—";
  const bar = $("#th-bar");
  bar.style.width = (hasTemp ? Math.min(100, Math.max(0, (t.temp_c / Math.max(1, status.config.target_temp_c)) * 100)) : 0) + "%";
  bar.className = hasTemp ? (t.level || "") : "";
  $("#th-note").textContent = (t.throttles && t.throttles.length)
    ? "Ограничения: " + t.throttles.join("; ")
    : "Ограничения не требуются.";

  $("#memory-stats").textContent =
    "каталог " + ((lib.catalog_bytes || 0) / 1024).toFixed(1) + " КБ · " +
    "тел на диске: " + (lib.local_page_bodies ?? 0) + " · " +
    "ОЗУ-кэш: " + (lib.ram_cache_pages ?? 0) +
    (lib.last_error ? " · ошибка: " + lib.last_error : "");

  renderJournal(status.recent_audit || []);
}

const TASK_RU = {
  chat: "диалог",
  code: "код",
  reasoning: "рассуждения",
  vision: "картинки",
  memory: "память",
};
const TIER_RU = { fast: "быстрая", balanced: "средняя", deep: "глубокая" };

function renderModels(models) {
  const list = $("#models-list");
  if (!list) return;
  list.innerHTML = "";
  if (!models.length) {
    list.appendChild(el("div", "small muted", "Список моделей пуст."));
    return;
  }

  const readyCount = models.filter((m) => m.ready).length;
  $("#models-summary").textContent =
    "Готовы: " + readyCount + " из " + models.length +
    " · последняя задача: " + (state.status?.last_task || "—") +
    " · ответила: " + (state.status?.last_model || "—");

  models.forEach((model) => {
    const card = el("div", "model-card " + (model.ready ? "ready" : "off"));
    const head = el("div", "model-head");
    const textWrap = el("div");
    textWrap.appendChild(el("div", "model-title", model.title));
    textWrap.appendChild(el("div", "model-sub", (model.model || model.local_model || "—") + " · " + TIER_RU[model.tier]));
    head.appendChild(textWrap);
    const badge = el("span", "badge " + (model.provider || ""), model.provider === "local" ? "локально" : model.provider === "cloud" ? "облако" : "демо");
    head.appendChild(badge);
    card.appendChild(head);

    const tasks = el("div", "task-chips");
    (model.tasks || []).forEach((task) => tasks.appendChild(el("span", "task-chip", TASK_RU[task] || task)));
    if (model.last_ms) tasks.appendChild(el("span", "task-chip", model.last_ms + " мс"));
    card.appendChild(tasks);

    const stateLine = el("div", "model-state " + (model.ready ? "ok" : ""), model.state + (model.last_error ? " · " + model.last_error : ""));
    card.appendChild(stateLine);

    if (model.provider === "cloud") {
      const fields = el("div", "model-fields");
      const url = document.createElement("input");
      url.placeholder = "URL: https://…/v1/chat/completions";
      url.value = model.url || "";
      const name = document.createElement("input");
      name.placeholder = "имя модели, например deepseek-chat";
      name.value = model.model || "";
      const key = document.createElement("input");
      key.type = "password";
      key.placeholder = model.api_key_set ? "ключ сохранён (введите новый, чтобы заменить)" : "ключ API";
      fields.append(url, name, key);
      card.appendChild(fields);

      const actions = el("div", "model-actions");
      actions.appendChild(button(model.enabled ? "Выключить" : "Включить", "pill-btn", () => updateModel(model.id, { enabled: !model.enabled })));
      actions.appendChild(button("Сохранить", "pill-btn", () => updateModel(model.id, {
        url: url.value.trim(),
        model: name.value.trim(),
        api_key: key.value.trim(),
      })));
      actions.appendChild(button("Проверить", "pill-btn", () => testModel(model.id)));
      card.appendChild(actions);
    } else {
      const actions = el("div", "model-actions");
      actions.appendChild(button("Проверить", "pill-btn", () => testModel(model.id)));
      if (model.provider === "local") {
        actions.appendChild(button("Разбудить", "pill-btn", () => brainAction("start")));
        actions.appendChild(button("Усыпить", "pill-btn", () => brainAction("stop")));
      }
      if (model.provider !== "demo") {
        actions.appendChild(button(model.enabled ? "Выключить" : "Включить", "pill-btn", () => updateModel(model.id, { enabled: !model.enabled })));
      }
      card.appendChild(actions);
    }

    list.appendChild(card);
  });
}

async function updateModel(modelId, patch) {
  try {
    const data = await post("/api/models/update", { id: modelId, ...patch });
    if (!data.ok) {
      addMessage("system", "Модель: " + data.detail);
      return;
    }
    state.models = data.models || [];
    renderStatus(await api("/api/status"));
  } catch (err) {
    addMessage("system", "Модель: " + err.message);
  }
}

async function testModel(modelId) {
  addMessage("system", "Проверяю модель " + modelId + "…");
  try {
    const data = await post("/api/models/test", { id: modelId });
    addMessage("system", (data.ok ? "Готово: " : "Не вышло: ") + (data.detail || "") + (data.ms ? " (" + data.ms + " мс)" : ""));
    renderStatus(await api("/api/status"));
  } catch (err) {
    addMessage("system", "Проверка не удалась: " + err.message);
  }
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
    $("#mode-line").textContent = "нет связи с ядром";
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
      list.appendChild(el("li", "muted", "В каталоге пусто по этому запросу."));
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
    addMessage("system", "Страница «" + meta.title + "» (" + meta.id + ")\nадрес: " +
      meta.location + " · версия: " + meta.revision + "\n\n" + data.content);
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
      model: reply.status && reply.status.model,
      task: reply.status && reply.status.task,
    });
    refreshStatus();
    loadPages($("#search").value);
  } catch (err) {
    typing.remove();
    addMessage("system", "Ошибка: " + err.message);
  } finally {
    state.busy = false;
    $("#btn-send").disabled = false;
  }
}

/* ---------------- модалка ---------------- */

function openModal(title, bodyNodes, actions) {
  $("#modal-title").textContent = title;
  const body = $("#modal-body");
  body.innerHTML = "";
  bodyNodes.forEach((node) => body.appendChild(node));
  const actionsBox = $("#modal-actions");
  actionsBox.innerHTML = "";
  actions.forEach((action) => actionsBox.appendChild(action));
  $("#modal-backdrop").classList.remove("hidden");
}

function closeModal() {
  $("#modal-backdrop").classList.add("hidden");
}

function aboutModal() {
  const brain = (state.status && state.status.brain) || {};
  const body = [
    el("p", "", "Библиотекарь " + (state.version || "") + " — личный ИИ-агент. Память хранится в облаке, на этом ПК только каталог и адреса страниц."),
    el("p", "muted", "Локальные мозги: " + (brain.model || "не установлены") +
      (brain.install_bytes ? " (" + (brain.install_bytes / 1e9).toFixed(2) + " ГБ на диске)" : "")),
    el("p", "muted", "Данные: " + (state.dataDir || "—")),
    el("p", "muted", "Режим памяти: " + (state.status && state.status.config.demo_library ? "демо-облако (локальный имитатор)" : "облачная библиотека")),
    el("p", "muted", "Тепловой предел: " + ((state.status && state.status.config.target_temp_c) || 60) + " °C, при перегреве агент снижает нагрузку сам."),
  ];
  openModal("О программе", body, [button("Закрыть", "pill-btn", closeModal)]);
}

function uninstallModal() {
  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "Введите УДАЛИТЬ";
  const info = el("p", "muted", "Будут удалены: папка программы, модель, каталог памяти на этом ПК и ярлык на рабочем столе. Облачные страницы останутся в библиотеке — их можно удалить отдельно.");
  const confirmBtn = button("Удалить навсегда", "danger-btn", async () => {
    confirmBtn.disabled = true;
    confirmBtn.textContent = "Удаляю…";
    try {
      const result = await post("/api/uninstall", { confirm: input.value.trim() });
      if (!result.ok) {
        confirmBtn.disabled = false;
        confirmBtn.textContent = "Удалить навсегда";
        info.textContent = result.detail;
        info.className = "";
        return;
      }
      closeModal();
      document.body.innerHTML =
        '<div style="display:grid;place-items:center;height:100vh;font:15px system-ui;color:#98a3ba;text-align:center;padding:24px">' +
        "Программа удалена.<br>Окно можно закрыть.</div>";
    } catch (err) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = "Удалить навсегда";
      info.textContent = "Ошибка: " + err.message;
    }
  });
  openModal("Удалить программу?", [info, input], [button("Отмена", "pill-btn", closeModal), confirmBtn]);
}

function button(label, cls, onClick) {
  const node = el("button", cls, label);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

async function brainAction(action) {
  try {
    const data = await post("/api/brain", { action });
    addMessage("system", data.result.detail || action);
    renderStatus(await api("/api/status"));
  } catch (err) {
    addMessage("system", "Мозги: " + err.message);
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
    $("#cfg-result").textContent = "Сохранено. Адрес библиотеки применится после перезапуска.";
    fillSettings(data.config);
    renderStatus(data.status);
  } catch (err) {
    $("#cfg-result").textContent = "Ошибка: " + err.message;
  }
}

/* ---------------- меню ---------------- */

function toggleMenu(force) {
  const menu = $("#menu");
  const next = force === undefined ? menu.classList.contains("hidden") : force;
  menu.classList.toggle("hidden", !next);
  $("#btn-menu").setAttribute("aria-expanded", String(next));
}

function bindMenu() {
  $("#btn-menu").addEventListener("click", (event) => {
    event.stopPropagation();
    toggleMenu();
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#menu") && !event.target.closest("#btn-menu")) toggleMenu(false);
  });
  $$("#menu .menu-item").forEach((item) => {
    item.addEventListener("click", async () => {
      const action = item.dataset.action;
      toggleMenu(false);
      if (action === "brain") return brainAction((state.status && state.status.brain && state.status.brain.running) ? "stop" : "start");
      if (action === "models") {
        const tab = document.querySelector('.seg[data-tab="models"]');
        if (tab) tab.click();
        $("#panel").classList.add("open");
        return;
      }
      if (action === "sync") return syncMemory();
      if (action === "folder") {
        try {
          const result = await post("/api/folder", {});
          addMessage("system", result.detail);
        } catch (err) {
          addMessage("system", "Папка: " + err.message);
        }
        return;
      }
      if (action === "shortcut") {
        try {
          const result = await post("/api/shortcut", {});
          addMessage("system", result.detail + (result.path ? " · " + result.path : ""));
        } catch (err) {
          addMessage("system", "Ярлык: " + err.message);
        }
        return;
      }
      if (action === "about") return aboutModal();
      if (action === "uninstall") return uninstallModal();
    });
  });
}

async function syncMemory() {
  try {
    const data = await post("/api/memory/sync", {});
    addMessage("system", "Каталог синхронизирован: " + data.pages + " стр." + (data.error ? " · " + data.error : ""));
    loadPages("");
    refreshStatus();
  } catch (err) {
    addMessage("system", "Синхронизация не удалась: " + err.message);
  }
}

/* ---------------- события ---------------- */

function bind() {
  const input = $("#input");
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(170, input.scrollHeight) + "px";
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
  $$(".seg").forEach((tab) => {
    tab.addEventListener("click", () => {
      $$(".seg").forEach((t) => t.classList.toggle("active", t === tab));
      $$(".tab-body").forEach((body) => body.classList.toggle("hidden", body.dataset.body !== tab.dataset.tab));
    });
  });
  $("#search").addEventListener("input", (event) => loadPages(event.target.value));
  $("#btn-sync").addEventListener("click", syncMemory);
  $("#btn-brain-start").addEventListener("click", () => brainAction("start"));
  $("#btn-brain-stop").addEventListener("click", () => brainAction("stop"));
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
    document.body.innerHTML =
      '<div style="display:grid;place-items:center;height:100vh;font:15px system-ui;color:#98a3ba">Агент завершён. Ярлык на рабочем столе запустит его снова.</div>';
  });
  $("#modal-backdrop").addEventListener("click", (event) => {
    if (event.target === $("#modal-backdrop")) closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeModal();
      toggleMenu(false);
    }
  });
  bindMenu();
}

async function boot() {
  bind();
  try {
    const data = await api("/api/bootstrap");
    state.token = data.token;
    state.version = data.version || "";
    state.dataDir = data.data_dir || "";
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
