# scripts/
Проверка синтаксиса Java/PHP-файлов без Java/PHP в окружении.

Требуется однократно:
```
npm install --legacy-peer-deps tree-sitter@0.22.4 tree-sitter-java@0.23.4 tree-sitter-php@0.23.4
```

Запуск:
```
node scripts/check-java.js <файл.java>
node scripts/check-php.js <файл.php>
```

Полная сборка плагинов требует JDK + Paper API / PHP runtime / PocketMine / Gradle + Fabric Loom
(см. README и client-mod/DROP-IN.md).
