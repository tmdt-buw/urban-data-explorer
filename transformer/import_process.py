"""Stream uploads to a disposable child; bound parent memory and total wall time."""
import io
import os
import socket
import subprocess
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).parent
WALL_SECONDS = 12
CHUNK_BYTES = 64 * 1024
# Response buffering is a memory budget, independent of upload/record counts.
RESPONSE_MEMORY_BYTES = 128 * 1024 * 1024

class InvalidUpload(Exception):
    pass

class ProcessingLimit(Exception):
    pass


def run_import(source, length, action, binary=False, request_socket=None):
    command=[sys.executable,'-B',str(ROOT/'synthesis_runner.py'),action]
    if binary: command.append('binary')
    expired=threading.Event();uploaded=threading.Event()
    with subprocess.Popen(command,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                          cwd=ROOT,close_fds=True,
                          env={'PATH':os.environ.get('PATH','/usr/bin:/bin'),'PYTHONDONTWRITEBYTECODE':'1','LC_ALL':'C.UTF-8'}) as child:
        def stop():
            expired.set()
            if child.poll() is None:
                try: child.kill()
                except ProcessLookupError: pass
            # Unblock a stalled request read as well as a blocked pipe write.
            if request_socket is not None and not uploaded.is_set():
                try: request_socket.shutdown(socket.SHUT_RD)
                except OSError: pass
        deadline=threading.Timer(WALL_SECONDS,stop);deadline.daemon=True;deadline.start()
        try:
            remaining=length
            while remaining:
                if expired.is_set(): raise ProcessingLimit()
                chunk=source.read(min(CHUNK_BYTES,remaining))
                if not chunk:
                    if expired.is_set(): raise ProcessingLimit()
                    raise InvalidUpload()
                try: child.stdin.write(chunk)
                except BrokenPipeError: break  # The child may have a precise validation error.
                remaining-=len(chunk)
            try: child.stdin.close()
            except BrokenPipeError: pass
            if not remaining: uploaded.set()
            # The child serializes before writing a status line. Do not parse
            # or duplicate a large JSON tree in the web server process.
            with io.BytesIO() as output:
                while chunk:=child.stdout.read(CHUNK_BYTES):
                    if output.tell()+len(chunk)>RESPONSE_MEMORY_BYTES: raise ProcessingLimit()
                    output.write(chunk)
                if child.wait()!=0 or expired.is_set(): raise ProcessingLimit()
                data=output.getvalue()
            if data[:4] not in (b'200\n',b'422\n'): raise ProcessingLimit()
            if remaining and data[:4]==b'200\n': raise InvalidUpload()
            return data[:3].decode(),memoryview(data)[4:]
        except (BrokenPipeError,OSError,MemoryError) as error:
            raise ProcessingLimit() from error
        finally:
            deadline.cancel()
            if child.poll() is None: child.kill()
            child.wait()
            if request_socket is not None and not uploaded.is_set():
                try: request_socket.shutdown(socket.SHUT_RD)
                except OSError: pass
            # Closing a buffered pipe after an abort can flush into a dead
            # child. Do not let that mask the original timeout/invalid upload.
            try: child.stdin.close()
            except OSError: pass


class ImportResponse:
    """Keep the single-import slot until the buffered response is sent/closed."""
    def __init__(self,data,slot):
        self.data=data;self.slot=slot;self.offset=0
    def __iter__(self):
        return self
    def __next__(self):
        if self.data is None: raise StopIteration
        if self.offset>=len(self.data):
            self.close();raise StopIteration
        chunk=bytes(self.data[self.offset:self.offset+CHUNK_BYTES])
        self.offset+=len(chunk)
        return chunk
    def close(self):
        if self.data is not None:
            self.data=None;self.slot.release()
