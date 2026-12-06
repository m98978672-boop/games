#!/usr/bin/env python3
"""Выручай: небольшой Telegram-бот взаимопомощи, без внешних зависимостей."""
import json
import logging
import os
import sqlite3
import time
import urllib.request

TOKEN = os.environ.get('TELEGRAM_BOT_TOKEN', '')
DB = os.environ.get('DATABASE_PATH', 'vyruchay.db')
MENU = {'keyboard': [['➕ Создать просьбу', '🔎 Найти просьбу'], ['📋 Мои просьбы', 'ℹ️ Правила']], 'resize_keyboard': True}
RULES = ('Помогайте добровольно и соблюдайте правила сервисов. Запрещены обман, фальшивые отзывы, '
         'просьбы передать пароли, коды и платёжные данные. Не отправляйте незнакомцам деньги. '
         'Реферальные ссылки допустимы только там, где это разрешено. Жалоба: /report ID причина. '
         'Чтобы откликаться, укажите публичное имя пользователя в настройках Telegram: оно будет передано автору.')


def connect(path=DB):
    db = sqlite3.connect(path)
    db.executescript('''
    CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER NOT NULL,
      description TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS drafts (user_id INTEGER PRIMARY KEY, state TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS responses (task_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
      PRIMARY KEY (task_id, user_id));
    CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL,
      reporter INTEGER NOT NULL, reason TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    ''')
    return db


def api(method, **data):
    req = urllib.request.Request(f'https://api.telegram.org/bot{TOKEN}/{method}',
        data=json.dumps(data).encode(), headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=40) as response:
        result = json.load(response)
    if not result.get('ok'):
        raise RuntimeError('Telegram API request failed')
    return result.get('result')


def send(chat, text, markup=None):
    return api('sendMessage', chat_id=chat, text=text, reply_markup=markup or MENU)


def handle(db, update, sender=send):
    msg = update.get('message', {})
    chat = msg.get('chat', {})
    user = msg.get('from', {})
    if chat.get('type') != 'private' or not user.get('id') or not isinstance(msg.get('text'), str):
        return
    uid, cid, text = user['id'], chat['id'], msg['text'].strip()
    cmd = text.split(maxsplit=1)[0].split('@')[0] if text else ''
    if cmd in ('/start', '/cancel'):
        db.execute('DELETE FROM drafts WHERE user_id=?', (uid,)); db.commit()
        sender(cid, 'Привет! Я «Выручай» 🤝 Здесь можно попросить о небольшой помощи или помочь другим.\n\n' + RULES)
    elif cmd == '/report':
        parts = text.split(maxsplit=2)
        if len(parts) != 3 or not parts[1].isdigit() or not 3 <= len(parts[2]) <= 500:
            sender(cid, 'Напишите: /report ID причина (от 3 до 500 символов).')
        elif not db.execute('SELECT 1 FROM tasks WHERE id=?', (int(parts[1]),)).fetchone():
            sender(cid, 'Просьба с таким номером не найдена.')
        else:
            db.execute('INSERT INTO reports(task_id,reporter,reason) VALUES(?,?,?)', (int(parts[1]), uid, parts[2])); db.commit()
            sender(cid, 'Жалоба сохранена. Спасибо! Просьба пока не скрывается автоматически.')
    elif cmd == '/close':
        parts = text.split()
        if len(parts) != 2 or not parts[1].isdigit():
            sender(cid, 'Напишите /close ID, чтобы закрыть свою просьбу.')
        else:
            result = db.execute("UPDATE tasks SET status='closed' WHERE id=? AND owner=? AND status='open'", (int(parts[1]), uid)); db.commit()
            sender(cid, 'Просьба закрыта.' if result.rowcount else 'Открытая просьба не найдена или принадлежит другому человеку.')
    elif cmd == '/help':
        sender(cid, RULES + '\nОтменить создание: /cancel. Закрыть свою просьбу: /close ID.')
    elif text == 'ℹ️ Правила':
        sender(cid, RULES)
    elif text == '➕ Создать просьбу':
        db.execute("INSERT OR REPLACE INTO drafts(user_id,state) VALUES(?, 'description')", (uid,)); db.commit()
        sender(cid, 'Опишите задачу одним сообщением (10–500 символов): что нужно сделать, сколько это займёт и как вы отблагодарите. Не публикуйте личные данные. Отмена: /cancel.')
    elif text == '🔎 Найти просьбу':
        rows = db.execute("SELECT id,description FROM tasks WHERE status='open' AND owner<>? ORDER BY id DESC LIMIT 10", (uid,)).fetchall()
        if not rows:
            sender(cid, 'Пока нет открытых просьб других пользователей. Загляните позже!')
        for task_id, description in rows:
            sender(cid, f'Просьба №{task_id}\n{description}\n\nОтклик: /respond {task_id}\nЖалоба: /report {task_id} причина')
    elif text == '📋 Мои просьбы':
        rows = db.execute('SELECT id,description,status FROM tasks WHERE owner=? ORDER BY id DESC LIMIT 10', (uid,)).fetchall()
        sender(cid, '\n\n'.join(f'№{i} · {"открыта" if s == "open" else "закрыта"}\n{d}\n/close {i}' for i,d,s in rows) if rows else 'Вы ещё не создали просьб.')
    elif cmd == '/respond':
        parts = text.split()
        if len(parts) != 2 or not parts[1].isdigit():
            sender(cid, 'Напишите /respond ID.')
            return
        task_id = int(parts[1])
        task = db.execute("SELECT owner FROM tasks WHERE id=? AND status='open'", (task_id,)).fetchone()
        username = user.get('username', '')
        if not task or task[0] == uid:
            sender(cid, 'Просьба недоступна или принадлежит вам.')
        elif not username:
            sender(cid, 'Для отклика установите публичное имя пользователя в настройках Telegram. Оно будет передано автору.')
        elif db.execute('SELECT 1 FROM responses WHERE task_id=? AND user_id=?', (task_id, uid)).fetchone():
            sender(cid, 'Вы уже откликнулись на эту просьбу.')
        else:
            try:
                sender(task[0], f'На просьбу №{task_id} откликнулся человек: @{username}. Напишите ему в Telegram.')
            except Exception:
                logging.warning('Не удалось доставить отклик автору задачи %s', task_id)
                sender(cid, 'Не удалось доставить отклик автору. Попробуйте позже.')
                return
            db.execute('INSERT INTO responses(task_id,user_id) VALUES(?,?)', (task_id, uid)); db.commit()
            sender(cid, 'Отклик отправлен! Автор получил ваше имя пользователя и может вам написать.')
    elif db.execute('SELECT 1 FROM drafts WHERE user_id=?', (uid,)).fetchone():
        if not 10 <= len(text) <= 500 or text.startswith('/'):
            sender(cid, 'Описание должно содержать от 10 до 500 символов. Отмена: /cancel.')
        else:
            cur = db.execute('INSERT INTO tasks(owner,description) VALUES(?,?)', (uid, text))
            db.execute('DELETE FROM drafts WHERE user_id=?', (uid,)); db.commit()
            sender(cid, f'Просьба №{cur.lastrowid} опубликована. Её увидят другие пользователи. Закрыть: /close {cur.lastrowid}.')
    else:
        sender(cid, 'Выберите действие в меню. Справка: /help.')


def main():
    if not TOKEN:
        raise SystemExit('Укажите TELEGRAM_BOT_TOKEN в переменных окружения.')
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
    db = connect()
    offset = 0
    logging.info('Бот запущен; используется long polling')
    while True:
        try:
            for update in api('getUpdates', offset=offset, timeout=30, allowed_updates=['message']):
                try:
                    handle(db, update)
                except Exception:
                    logging.error('Ошибка обработки обновления; подробности скрыты во избежание утечки токена')
                offset = update['update_id'] + 1
        except Exception:
            # Не логируем исключение: URL ошибки может содержать токен.
            logging.warning('Ошибка связи с Telegram. Повтор через 5 секунд.')
            time.sleep(5)

if __name__ == '__main__':
    main()
