#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p .local/nginx
conf=deploy/nginx.conf
# The panel's Nginx build includes Lua even for a static server.
if [ -f /www/server/nginx/lib/lua/resty/core.lua ] && nginx -V 2>&1 | grep -q lua_nginx_module; then
    conf=.local/nginx/preview.conf
    sed '/^http {/a\    lua_package_path "/www/server/nginx/lib/lua/?.lua;;";' deploy/nginx.conf > "$conf"
fi
preview_nginx() {
    nginx -p "$PWD/" -c "$conf" -e "$PWD/.local/nginx/error.log" "$@"
}
case "${1:-start}" in
  check) preview_nginx -t ;;
  start)
    test -s dist/index.html || { echo "Run npm run build first." >&2; exit 1; }
    preview_nginx -t
    preview_nginx
    echo "http://127.0.0.1:4180/" ;;
  stop) preview_nginx -s quit ;;
  *) echo "Usage: sh tools/preview.sh [check|start|stop]" >&2; exit 1 ;;
esac
