import ipaddress
import os
import select
import socket
import socketserver
import subprocess
import sys
import threading
import time
from urllib.parse import urlsplit
from pathlib import Path
from websocket import create_connection, WebSocketException


class PublicHttpsProxy(socketserver.ThreadingTCPServer):
    daemon_threads = True
    request_queue_size = 32
    slots = threading.BoundedSemaphore(32)


class Connect(socketserver.StreamRequestHandler):
    def handle(self):
        if not self.server.slots.acquire(blocking=False):
            return
        try:
            self.forward()
        except (OSError, UnicodeError, ValueError):
            pass
        finally:
            self.server.slots.release()

    def reply(self, status):
        self.connection.sendall(('HTTP/1.1 ' + status + '\r\n\r\n').encode('ascii'))

    def forward(self):
        self.connection.settimeout(10)
        line = self.rfile.readline(4097).decode('ascii').split()
        if len(line) != 3 or line[0] != 'CONNECT':
            self.reply('405 Method Not Allowed')
            return
        target = urlsplit('//' + line[1])
        host = target.hostname
        if (not host or target.port != 443 or target.username or target.password
                or target.path or target.query or target.fragment or host.endswith(('.local', '.localhost', '.internal'))):
            self.reply('403 Forbidden')
            return
        for _ in range(48):
            header = self.rfile.readline(2049)
            if header in (b'\r\n', b'\n'):
                break
            if not header or len(header) > 2048:
                return
        else:
            return

        addresses = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
        public = []
        for family, stream, protocol, _, address in addresses:
            ip = ipaddress.ip_address(address[0])
            if ip.version == 6 and ip.ipv4_mapped:
                ip = ip.ipv4_mapped
            if (not ip.is_global or ip.is_multicast or ip.is_reserved
                    or (ip.version == 6 and (ip.sixtofour or ip.teredo or ip in ipaddress.ip_network('64:ff9b::/96')))):
                self.reply('403 Forbidden')
                return
            public.append((family, stream, protocol, address))

        for family, stream, protocol, address in public[:6]:
            with socket.socket(family, stream, protocol) as remote:
                remote.settimeout(4)
                try:
                    remote.connect(address)
                except OSError:
                    continue
                self.reply('200 Connection Established')
                remote.settimeout(10)
                self.relay(remote)
                return
        self.reply('502 Bad Gateway')

    def relay(self, remote):
        peers = {self.connection: remote, remote: self.connection}
        while True:
            ready, _, _ = select.select(list(peers), [], [], 120)
            if not ready:
                return
            for source in ready:
                data = source.recv(65536)
                if not data:
                    return
                peers[source].sendall(data)


def read_endpoint(profile, process):
    endpoint = profile / 'DevToolsActivePort'
    for _ in range(300):
        if process.poll() is not None:
            break
        if endpoint.exists():
            fields = endpoint.read_text(encoding='ascii').splitlines()
            if len(fields) == 2 and fields[0].isdigit() and fields[1].startswith('/devtools/browser/'):
                return 'ws://127.0.0.1:' + fields[0] + fields[1]
        time.sleep(0.08)
    raise RuntimeError('Chromium did not start')


def relay_commands(bridge):
    buffer = bytearray()
    try:
        while True:
            data = os.read(0, 65536)
            if not data:
                break
            buffer.extend(data)
            if len(buffer) > 1000000:
                break
            while (end := buffer.find(0)) >= 0:
                if end:
                    bridge.send(bytes(buffer[:end]).decode('utf-8'))
                del buffer[:end + 1]
    except (OSError, UnicodeError, WebSocketException):
        pass
    finally:
        bridge.close()


def run_browser(profile, port):
    profile.mkdir(mode=0o700, exist_ok=True)
    (profile / 'DevToolsActivePort').unlink(missing_ok=True)
    with subprocess.Popen([
        '/usr/bin/chromium', '--headless', '--remote-debugging-address=127.0.0.1',
        '--remote-debugging-port=0', '--no-first-run', '--user-data-dir=' + str(profile),
        '--proxy-server=http://127.0.0.1:' + str(port), '--proxy-bypass-list=<-loopback>',
        '--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
        '--disable-background-networking', '--disable-sync', '--disable-extensions',
        '--disable-gpu', '--disable-dev-shm-usage',
        '--password-store=basic', '--window-size=1024,768', 'about:blank'
    ], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL) as browser:
        try:
            bridge = create_connection(read_endpoint(profile, browser), suppress_origin=True, timeout=5)
            bridge.settimeout(None)
            sender = threading.Thread(target=relay_commands, args=(bridge,), daemon=True)
            sender.start()
            try:
                while message := bridge.recv():
                    sys.stdout.buffer.write(message.encode('utf-8') + b'\x00')
                    sys.stdout.buffer.flush()
            except (OSError, WebSocketException):
                pass
            finally:
                bridge.close()
        finally:
            if browser.poll() is None:
                browser.terminate()
                try:
                    browser.wait(timeout=4)
                except subprocess.TimeoutExpired:
                    browser.kill()


def main():
    profile = Path(sys.argv[1]) / 'chromium'
    os.umask(0o077)
    with PublicHttpsProxy(('127.0.0.1', 0), Connect) as proxy:
        server = threading.Thread(target=proxy.serve_forever, daemon=True)
        server.start()
        try:
            run_browser(profile, proxy.server_address[1])
        finally:
            proxy.shutdown()


sys.exit(main())
