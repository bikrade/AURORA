#!/bin/sh
set -efu
umask 022

fail() { printf '%s\n' "Connected startup refused: $1" >&2; exit 1; }
valid_uuid() { [ "${#1}" -eq 36 ] && printf '%s\n' "$1" | grep -Eq '^[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}$' && [ "$1" != "00000000-0000-0000-0000-000000000000" ]; }
valid_host() {
    case "$1" in *[!a-z0-9.-]*) return 1 ;; esac
    printf '%s\n' "$1" | grep -Eq '^[a-z]([a-z0-9-]{0,61}[a-z0-9])?(\.internal)?\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.swedencentral\.azurecontainerapps\.io$'
}

web_root="${CONNECTED_WEB_ROOT:-/usr/share/nginx/html}"
api_config="${CONNECTED_NGINX_API_CONFIG:-/etc/nginx/connected/api.conf}"
tenant="${CONNECTED_TENANT_ID:-}"
client="${CONNECTED_CLIENT_ID:-}"
scope="${CONNECTED_SCOPE:-}"
revision="${CONTAINER_APP_REVISION:-}"
host="${CONNECTED_API_HOST:-}"
allowlist="${CONNECTED_API_ALLOWED_HOSTS:-}"

rm -f "$web_root/runtime.json" "$web_root/runtime.json.next"

if [ -n "$tenant$client$scope" ]; then
    valid_uuid "$tenant" || fail "CONNECTED_TENANT_ID must be a nonzero tenant UUID."
    valid_uuid "$client" || fail "CONNECTED_CLIENT_ID must be a nonzero public SPA UUID."
    case "$scope" in *[!A-Za-z0-9:/._-]*) fail "CONNECTED_SCOPE contains unsafe characters." ;; esac
    printf '%s\n' "$scope" | grep -Eq '^api://[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}/[A-Za-z][A-Za-z0-9._-]{0,79}$' || fail "CONNECTED_SCOPE must be one delegated API scope."
    [ "${#scope}" -le 128 ] || fail "CONNECTED_SCOPE is too long."
    case "$revision" in *[!a-z0-9-]*) fail "CONTAINER_APP_REVISION contains unsafe characters." ;; esac
    printf '%s\n' "$revision" | grep -Eq '^[a-z][a-z0-9-]*--[a-z0-9][a-z0-9-]*$' || fail "CONTAINER_APP_REVISION must identify the serving Azure revision."
    [ "${#revision}" -le 100 ] || fail "CONTAINER_APP_REVISION is too long."
fi

if [ -n "$host" ]; then
    valid_host "$host" || fail "CONNECTED_API_HOST must be an Azure Container Apps hostname in Sweden Central, without scheme, path or port."
    [ -n "$allowlist" ] || fail "CONNECTED_API_ALLOWED_HOSTS must explicitly allow the API hostname."
    case ",$allowlist," in *,,*) fail "The API allowlist contains an empty entry." ;; esac
    old_ifs="$IFS"
    IFS=,
    for allowed in $allowlist; do valid_host "$allowed" || fail "Every allowlist entry must be an exact Container Apps hostname."; done
    IFS="$old_ifs"
    case ",$allowlist," in *",$host,"*) ;; *) fail "CONNECTED_API_HOST is not explicitly allowlisted." ;; esac
    cat > "$api_config" <<EOF
location ^~ /api/ {
    proxy_pass https://$host;
    proxy_set_header Host $host;
    proxy_set_header Authorization \$http_authorization;
    proxy_set_header Cookie "";
    proxy_set_header X-Forwarded-Proto https;
    proxy_http_version 1.1;
    proxy_ssl_server_name on;
    proxy_ssl_name $host;
    proxy_ssl_verify on;
    proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;
    proxy_connect_timeout 5s;
    proxy_read_timeout 20s;
    proxy_next_upstream off;
    proxy_redirect off;
    proxy_hide_header Set-Cookie;
}
EOF
else
    [ -z "$allowlist" ] || fail "An API allowlist without CONNECTED_API_HOST is incomplete."
    printf '%s\n' 'location ^~ /api/ { default_type application/json; return 503 '"'"'{"detail":"Connected API is not configured. No fallback or command replay occurred."}'"'"'; }' > "$api_config"
fi

if [ -n "$tenant$client$scope" ]; then
    printf '{"tenantId":"%s","clientId":"%s","scope":"%s","revision":"%s","environment":"connected"}\n' \
        "$tenant" "$client" "$scope" "$revision" > "$web_root/runtime.json.next"
    mv "$web_root/runtime.json.next" "$web_root/runtime.json"
fi
