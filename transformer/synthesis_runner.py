"""Disposable computation process; no user source code, credentials or persisted uploads."""
import json
import resource
import sys

resource.setrlimit(resource.RLIMIT_CPU, (8, 8))
resource.setrlimit(resource.RLIMIT_AS, (384 * 1024 * 1024, 384 * 1024 * 1024))
resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
resource.setrlimit(resource.RLIMIT_NOFILE, (32, 32))
from synthesis import inspect, synthesize, read_upload

try:
    payload = read_upload(sys.stdin.buffer) if sys.argv[2:] == ['binary'] else json.load(sys.stdin)
    result = (inspect if sys.argv[1] == 'inspect' else synthesize)(payload)
    serialized=json.dumps(result, ensure_ascii=False, allow_nan=False).encode()
    sys.stdout.buffer.write(b'200\n'+serialized)
except Exception as error:
    # Do not return/log uploaded content, parser excerpts or filenames.
    code=str(error) if isinstance(error,ValueError) and str(error) in {
      'csv-columns','rows','geojson-type','coordinate-system','invalid-number','duplicate-key','request','file-empty','file-format',
      'delimiter','records','options','field','coordinates','name','unit','theme','no-features',
      'invalid-gzip','file-encoding','manual-coordinates'
    } else 'processing-limit' if isinstance(error,MemoryError) else 'invalid-file'
    # Release large input buffers held by a failed decoder/parser traceback.
    error.__traceback__ = None
    sys.stdout.buffer.write(b'422\n'+json.dumps({'error':code}).encode())
