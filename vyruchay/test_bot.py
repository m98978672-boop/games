import unittest
import bot

class BotTests(unittest.TestCase):
    def setUp(self):
        self.db = bot.connect(':memory:')
        self.messages = []
    def send(self, chat, text, markup=None):
        self.messages.append((chat, text))
    def msg(self, uid, text, username='tester'):
        bot.handle(self.db, {'message': {'chat': {'id': uid, 'type': 'private'}, 'from': {'id': uid, 'username': username}, 'text': text}}, self.send)
    def test_flow_and_authorization(self):
        self.msg(1, '➕ Создать просьбу')
        self.msg(1, 'Помогите проверить мой сайт')
        self.msg(2, '🔎 Найти просьбу')
        self.assertIn('Помогите проверить', self.messages[-1][1])
        self.msg(2, '/respond 1')
        self.assertEqual(self.messages[-2][0], 1)
        self.msg(2, '/respond 1')
        self.assertIn('уже откликнулись', self.messages[-1][1])
        self.msg(2, '/close 1')
        self.assertEqual(self.db.execute('SELECT status FROM tasks').fetchone()[0], 'open')
        self.msg(1, '/close 1')
        self.assertEqual(self.db.execute('SELECT status FROM tasks').fetchone()[0], 'closed')
    def test_report_and_cancel(self):
        self.msg(1, '➕ Создать просьбу')
        self.msg(1, '/cancel')
        self.assertEqual(self.db.execute('SELECT count(*) FROM drafts').fetchone()[0], 0)
        self.msg(1, '/report 42 спам')
        self.assertEqual(self.db.execute('SELECT count(*) FROM reports').fetchone()[0], 0)
    def test_delivery_failure_is_not_recorded(self):
        self.msg(1, '➕ Создать просьбу')
        self.msg(1, 'Помогите проверить мой сайт')
        def failed(chat, text, markup=None):
            if chat == 1: raise RuntimeError('blocked')
            self.send(chat, text)
        bot.handle(self.db, {'message': {'chat': {'id': 2, 'type': 'private'}, 'from': {'id': 2, 'username': 'help'}, 'text': '/respond 1'}}, failed)
        self.assertEqual(self.db.execute('SELECT count(*) FROM responses').fetchone()[0], 0)

if __name__ == '__main__': unittest.main()
