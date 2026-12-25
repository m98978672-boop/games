# scripts/
Проверка синтаксиса Java/PHP-файлов без Java/PHP в окружении.

Требуется: `npm install tree-sitter tree-sitter-java tree-sitter-php` (однократно, node_modules gitignored)

Запуск:
```
node scripts/check-java.js <файл.java>
node scripts/check-php.js <файл.php>
```

Полная сборка плагинов требует JDK + Paper API / PHP runtime / PocketMine (см. README).
