"""Servidor local para desenvolvimento: igual ao `python -m http.server`, mas manda o
navegador não guardar nada em cache, para cada mudança aparecer ao recarregar.

Uso (na raiz do projeto):
    python tools/servidor-dev.py          # http://localhost:8800
    python tools/servidor-dev.py 9000     # outra porta

Em http://localhost o app não registra o service worker (veja app.js). Para testar o
modo offline, abra pelo endereço http://127.0.0.1:PORTA.
"""
import functools
import http.server
import os
import sys

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")


class SemCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8800
    handler = functools.partial(SemCache, directory=RAIZ)
    with http.server.ThreadingHTTPServer(("127.0.0.1", porta), handler) as servidor:
        print(f"Servindo {os.path.abspath(RAIZ)} em http://localhost:{porta} (Ctrl+C para parar)", flush=True)
        servidor.serve_forever()
