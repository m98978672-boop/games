// A small browser-only project model. Generated code runs only in the iframe sandbox.
(function (root) {
  'use strict';
  const isName = name => typeof name === 'string' && name.length <= 120 && /^[a-zA-Z0-9_./-]+\.(html|css|js|json|txt|md)$/i.test(name) && !name.startsWith('/') && !name.split('/').some(part => part === '..' || part === '.' || !part);
  function validate(files, allowEmpty = false) {
    if (!files || typeof files !== 'object' || Array.isArray(files)) throw new Error('Неверный формат файлов проекта.');
    const entries = Object.entries(files);
    if ((!entries.length && !allowEmpty) || entries.length > 20 || entries.some(([name, text]) => !isName(name) || typeof text !== 'string' || text.length > 100000) || entries.reduce((n, [, text]) => n + text.length, 0) > 300000) throw new Error('Допускается до 20 текстовых файлов проекта, всего до 300 000 символов.');
    if (entries.length && !Object.hasOwn(files, 'index.html')) throw new Error('В проекте нужен файл index.html.');
    return Object.fromEntries(entries);
  }
  function build(files) {
    let html = files['index.html'] || '';
    const local = value => value.replace(/^\.\//, '');
    html = html.replace(/<link\b(?=[^>]*\brel\s*=\s*["']stylesheet["'])(?=[^>]*\bhref\s*=\s*["']([^"']+)["'])[^>]*>/gi, (tag, href) => {
      const css = files[local(href)];
      return typeof css === 'string' ? `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>` : tag;
    });
    html = html.replace(/<script\b([^>]*?)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script\s*>/gi, (tag, before, src, after) => {
      const js = files[local(src)];
      return typeof js === 'string' ? `<script${before}${after}>${js.replace(/<\/script/gi, '<\\/script')}</script>` : tag;
    });
    return html;
  }
  root.PlayverseWorkspace = { isName, validate, build };
})(globalThis);
