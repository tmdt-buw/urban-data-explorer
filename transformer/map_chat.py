"""Relay only the Explorer's small map-chat protocol to its private sidecar."""
import http.client
import json
import os

PREFIX = '/urban-data-explorer/api/chat/'
ROUTES = {'access', 'start', 'account', 'login', 'history', 'turn', 'poll', 'end'}

def chat_request(environ, start_response, route, response):
    enabled = os.environ.get('MAP_CHAT_ENABLED') == '1'
    if route == 'config' and environ['REQUEST_METHOD'] == 'GET':
        return response(start_response, '200 OK', {'enabled': enabled,
            'issuer': os.environ.get('MAP_CHAT_ISSUER', 'https://solid-community-server.tmdt.info/')})
    if not enabled or route not in ROUTES:
        return response(start_response, '404 Not Found', {'error': 'unavailable'})
    if environ['REQUEST_METHOD'] != 'POST':
        return response(start_response, '405 Method Not Allowed', {'error': 'method'})
    if not environ.get('HTTP_AUTHORIZATION') or not environ.get('HTTP_DPOP'):
        return response(start_response, '401 Unauthorized', {'error': 'denied'})
    try:
        size = int(environ.get('CONTENT_LENGTH') or '0')
    except ValueError:
        size = -1
    if not 0 <= size <= 98304:
        return response(start_response, '413 Content Too Large', {'error': 'size'})
    headers = {'Authorization': environ['HTTP_AUTHORIZATION'], 'DPoP': environ['HTTP_DPOP'],
               'Content-Type': environ.get('CONTENT_TYPE', ''),
               'X-Map-Chat-Authority': environ.get('HTTP_HOST', '')}
    if environ.get('HTTP_ORIGIN'):
        headers['Origin'] = environ['HTTP_ORIGIN']
    conn = http.client.HTTPConnection('urban-map-chat', 5182, timeout=22)
    try:
        conn.request('POST', PREFIX+route, environ['wsgi.input'].read(size), headers)
        upstream = conn.getresponse()
        # A completed turn can carry validated GeoJSON and its Python program.
        limit = {'poll': 4 * 1024 * 1024, 'history': 1024 * 1024}.get(route, 131072)
        raw = upstream.read(limit + 1)
        if len(raw) > limit:
            raise ValueError()
        return response(start_response, f'{upstream.status} {upstream.reason}', json.loads(raw))
    except (OSError, ValueError, http.client.HTTPException):
        return response(start_response, '503 Service Unavailable', {'error': 'unavailable'})
    finally:
        conn.close()
