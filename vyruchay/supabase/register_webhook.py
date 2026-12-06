#!/usr/bin/env python3
"""Регистрирует webhook, не выводя токен в терминал или историю shell."""
import getpass
import hashlib
import json
import re
import urllib.request

project = input('Project ref из Supabase: ').strip()
if not re.fullmatch(r'[a-z0-9]{20}', project):
    raise SystemExit('Неверный project ref.')
token = getpass.getpass('Токен бота из BotFather: ').strip()
secret = hashlib.sha256(('vyruchay-webhook-v1:' + token).encode()).hexdigest()
if not token:
    raise SystemExit('Токен не указан.')
request = urllib.request.Request(
    f'https://api.telegram.org/bot{token}/setWebhook',
    data=json.dumps({'url': f'https://{project}.supabase.co/functions/v1/vyruchay',
                     'secret_token': secret, 'allowed_updates': ['message']}).encode(),
    headers={'Content-Type': 'application/json'}, method='POST')
try:
    with urllib.request.urlopen(request, timeout=20) as response:
        result = json.load(response)
    if not result.get('ok'):
        raise RuntimeError('failed')
except Exception:
    raise SystemExit('Не удалось установить webhook. Проверьте токен, сеть и настройки. Токен не выводится.') from None
print('Webhook зарегистрирован. Откройте бота в Telegram и отправьте /start.')
