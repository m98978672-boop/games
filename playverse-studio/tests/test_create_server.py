import importlib.util
import io
import json
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('create_server', Path(__file__).resolve().parents[1] / 'create-server.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)

class CreateServerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.old_dir, self.old_token = server.EDIT_DIR, server.SELF_EDIT_TOKEN
        server.EDIT_DIR, server.SELF_EDIT_TOKEN = Path(self.tmp.name), 'x' * 32
        for name in server.EDIT_FILES:
            (server.EDIT_DIR / name).write_text('original ' + name, encoding='utf-8')
        self.http = ThreadingHTTPServer(('127.0.0.1', 0), server.Handler)
        self.thread = threading.Thread(target=self.http.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.http.shutdown()
        self.http.server_close()
        self.thread.join()
        server.EDIT_DIR, server.SELF_EDIT_TOKEN = self.old_dir, self.old_token
        self.tmp.cleanup()

    def post(self, path, data):
        conn = HTTPConnection('127.0.0.1', self.http.server_port)
        conn.request('POST', path, json.dumps(data), {'Content-Type': 'application/json'})
        response = conn.getresponse()
        result = response.status, json.loads(response.read())
        conn.close()
        return result

    def test_proposal_and_confirmed_apply(self):
        body = {'choices': [{'message': {'content': json.dumps({'create.css': 'improved css'})}}]}
        with patch.object(server, 'urlopen', return_value=io.BytesIO(json.dumps(body).encode())):
            status, proposal = self.post('/api/improve', {'key': 'key', 'model': 'model', 'prompt': 'Improve design'})
        self.assertEqual(status, 200)
        self.assertIn('+improved css', proposal['diff'])
        self.assertEqual((server.EDIT_DIR / 'create.css').read_text(), 'original create.css')
        payload = {'token': 'wrong', 'changes': proposal['changes'], 'hashes': proposal['hashes']}
        self.assertEqual(self.post('/api/apply', payload)[0], 403)
        payload['token'] = 'x' * 32
        self.assertEqual(self.post('/api/apply', payload)[0], 200)
        self.assertEqual((server.EDIT_DIR / 'create.css').read_text(), 'improved css')
        self.assertEqual(self.post('/api/apply', payload)[0], 409)

    def test_rejects_unapproved_file(self):
        payload = {'token': 'x' * 32, 'changes': {'../bad': 'bad'}, 'hashes': {'../bad': 'x'}}
        self.assertEqual(self.post('/api/apply', payload)[0], 400)

if __name__ == '__main__':
    unittest.main()
