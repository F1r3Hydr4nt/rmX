#!/usr/bin/env python3
"""
rmX Native Messaging Host
Receives {cmd:"write", path:"...", data:"<base64 PNG>"} from the extension
and writes the file to disk silently — no browser download prompt needed.
"""
import sys
import struct
import json
import base64
from pathlib import Path


def read_message():
    raw_len = sys.stdin.buffer.read(4)
    if not raw_len or len(raw_len) < 4:
        return None
    msg_len = struct.unpack('<I', raw_len)[0]
    raw = sys.stdin.buffer.read(msg_len)
    return json.loads(raw.decode('utf-8'))


def send_message(obj):
    encoded = json.dumps(obj).encode('utf-8')
    sys.stdout.buffer.write(struct.pack('<I', len(encoded)))
    sys.stdout.buffer.write(encoded)
    sys.stdout.buffer.flush()


def main():
    while True:
        msg = read_message()
        if msg is None:
            break

        cmd = msg.get('cmd')

        if cmd == 'ping':
            send_message({'ok': True, 'version': '1.0'})

        elif cmd == 'write':
            try:
                path = Path(msg['path'])
                path.parent.mkdir(parents=True, exist_ok=True)
                data = base64.b64decode(msg['data'])
                path.write_bytes(data)
                send_message({'ok': True})
            except Exception as e:
                send_message({'ok': False, 'error': str(e)})

        else:
            send_message({'ok': False, 'error': f'Unknown command: {cmd}'})


if __name__ == '__main__':
    main()
