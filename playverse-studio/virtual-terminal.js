// A deterministic project inspector, not an operating-system shell.
(function (root) {
  'use strict';
  const HELP = 'Команды: help, pwd, ls [папка], cat <файл>, grep <текст> <файл>, check, preview, clear.\nЭто консоль файлов проекта в браузере, а не системный терминал: команды ОС и npm недоступны.';
  const own = (files, name) => Object.prototype.hasOwnProperty.call(files, name);
  function tokenize(line) {
    const result = []; let token = '', quote = '', started = false;
    for (const c of line) {
      if (quote) { if (c === quote) quote = ''; else token += c; started = true; }
      else if (c === '"' || c === "'") { quote = c; started = true; }
      else if (/\s/.test(c)) { if (started) { result.push(token); token = ''; started = false; } }
      else { token += c; started = true; }
    }
    if (quote) throw new Error('Незакрытая кавычка.');
    if (started) result.push(token);
    return result;
  }
  function check(files) {
    const issues = [];
    if (!own(files, 'index.html') || !files['index.html'].trim()) issues.push('Нет содержимого index.html.');
    else {
      const html = files['index.html'];
      const ref = /<(?:script|link)\b[^>]*\b(?:src|href)\s*=\s*["']([^"'#?]+)["'][^>]*>/gi;
      for (const match of html.matchAll(ref)) {
        const path = match[1].replace(/^\.\//, '');
        if (/^(https?:|\/\/|data:|blob:)/i.test(path)) issues.push(`Внешний ресурс ${path} не загрузится в песочнице.`);
        else if (!own(files, path)) issues.push(`Не найден файл: ${path}`);
      }
    }
    for (const [name, source] of Object.entries(files)) {
      if (!name.endsWith('.js')) continue;
      if (/\b(?:import|export)\s/.test(source)) { issues.push(`${name}: JS-модули не поддерживаются предпросмотром.`); continue; }
      try { new Function(source); } catch (error) { issues.push(`${name}: синтаксическая ошибка — ${error.message}`); }
    }
    return issues.length ? `Проверка нашла проблемы:\n${issues.slice(0, 30).join('\n')}` : 'Проверка пройдена: найден index.html, ссылки на файлы и синтаксис обычных JS не вызвали ошибок. Это не полноценный тест.';
  }
  function run(line, files) {
    const parts = tokenize(line.trim()); if (!parts.length) return {output: ''};
    const [cmd, ...args] = parts;
    if (cmd === 'help') return {output: HELP};
    if (cmd === 'pwd') return {output: '/project (виртуальная папка)'};
    if (cmd === 'clear') return {clear: true, output: ''};
    if (cmd === 'preview') return {preview: true, output: 'Предпросмотр обновлён.'};
    if (cmd === 'check') return {output: check(files)};
    if (cmd === 'ls') {
      if (args.length > 1) throw new Error('Использование: ls [папка]');
      const prefix = (args[0] || '').replace(/^\.\//, '').replace(/\/$/, '');
      if (prefix && (!/^[\w./-]+$/.test(prefix) || prefix.split('/').includes('..'))) throw new Error('Некорректный путь.');
      const items = Object.keys(files).filter(name => !prefix || name.startsWith(prefix + '/')).sort();
      return {output: items.join('\n') || '(нет файлов)'};
    }
    if (cmd === 'cat') {
      if (args.length !== 1) throw new Error('Использование: cat <файл>');
      const name = args[0].replace(/^\.\//, '');
      if (!own(files, name)) throw new Error(`Файл не найден: ${name}`);
      return {output: files[name].slice(0, 12000) + (files[name].length > 12000 ? '\n… вывод сокращён' : '')};
    }
    if (cmd === 'grep') {
      if (args.length !== 2 || !args[0]) throw new Error('Использование: grep <текст> <файл>');
      const name = args[1].replace(/^\.\//, '');
      if (!own(files, name)) throw new Error(`Файл не найден: ${name}`);
      const lines = files[name].split('\n').flatMap((text, i) => text.includes(args[0]) ? [`${i + 1}: ${text}`] : []);
      return {output: lines.slice(0, 100).join('\n').slice(0, 12000) || '(совпадений нет)'};
    }
    throw new Error(`Неизвестная команда «${cmd}». Напиши help.`);
  }
  root.PlayverseTerminal = {run, check};
})(globalThis);
