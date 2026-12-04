#!/usr/bin/env bash
set -Eeuo pipefail

frontend_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
cd "$frontend_dir"
root=$(dirname "$frontend_dir")
artifacts="$frontend_dir/e2e-artifacts"
mkdir -p "$artifacts"

mode=${1:-integrated}
if [[ "$mode" != integrated && "$mode" != interface ]]; then
    echo "Uso: $0 [integrated|interface]" >&2
    exit 2
fi

work=$(mktemp -d)
stack_started=false
ssr_pid=
collect() {
    status=$?
    trap - EXIT
    [[ -z "$ssr_pid" ]] || kill "$ssr_pid" 2>/dev/null || true
    if "$stack_started"; then
        "${compose[@]}" ps -a > "$artifacts/compose-ps.log" 2>&1 || true
        "${compose[@]}" logs --no-color > "$artifacts/compose.log" 2>&1 || true
        if ! "${compose[@]}" down --volumes --remove-orphans; then status=1; fi
    fi
    rm -rf -- "$work"
    exit "$status"
}
trap collect EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

await_http() {
    local url=$1 deadline=$((SECONDS + 180))
    while ! curl --silent --fail --max-time 5 --output /dev/null "$url"; do
        if [[ -n "$ssr_pid" ]] && ! kill -0 "$ssr_pid" 2>/dev/null; then
            cat "$artifacts/ssr.log" >&2
            return 1
        fi
        if (( SECONDS >= deadline )); then
            echo "Serviço não ficou disponível: $url" >&2
            return 1
        fi
        sleep 2
    done
}

if [[ "$mode" == integrated ]]; then
    python3 scripts/e2e/compare-schemas.py "$root/backend/contratos/notificacoes" \
        "$root/ms-notifications/src/main/resources/contratos/notificacoes"
    for repo in frontend backend ms-notifications; do
        sha=$(git -C "$root/$repo" rev-parse HEAD)
        printf '%s %s\n' "$repo" "$sha"
    done > "$artifacts/commits.txt"
    cat "$artifacts/commits.txt"

    export E2E_PROJECT="flowsla-e2e-${work##*.}"
    E2E_PROJECT=${E2E_PROJECT,,}
    export E2E_ENV_FILE="$work/stack.env"
    export E2E_RABBITMQ_DIR="$work/rabbitmq"
    mkdir "$E2E_RABBITMQ_DIR"
    cp "$root/backend/infra/rabbitmq/"{enabled_plugins,rabbitmq.conf,topologia.json,generate_definitions.py} "$E2E_RABBITMQ_DIR/"
    # O gerador do Compose preenche este arquivo antes de iniciar o RabbitMQ.
    touch "$E2E_RABBITMQ_DIR/definitions.json"
    cp "$root/backend/.envs/.env.dev.example" "$E2E_ENV_FILE"
    sed -i "s/^ENVIRONMENT=.*/ENVIRONMENT=$E2E_PROJECT/; s/^JPA_SHOW_SQL=.*/JPA_SHOW_SQL=false/" "$E2E_ENV_FILE"
    set -a
    source "$E2E_ENV_FILE"
    set +a
    compose=(docker compose --project-name "$E2E_PROJECT" --env-file "$E2E_ENV_FILE"
        -f "$root/backend/infra/docker-compose.yml" -f "$root/backend/infra/docker-compose.dev.yml"
        -f "$frontend_dir/scripts/e2e/compose.yaml" --profile ms)
    stack_started=true
    "${compose[@]}" up -d --build --wait --wait-timeout 240 backend-app ms-notificacoes
    await_http http://localhost:8080/actuator/health
    await_http http://localhost:8081/realms/flowsla/.well-known/openid-configuration
    await_http http://localhost:8082/actuator/health/readiness
    await_http http://localhost:8025/api/v1/info
fi

npm run build
PORT=4200 node dist/frontend/server/server.mjs > "$artifacts/ssr.log" 2>&1 &
ssr_pid=$!
await_http http://localhost:4200/
if [[ "$mode" == interface ]]; then
    npx playwright test --project interface
elif [[ "${E2E_BASE:-develop}" == main ]]; then
    npx playwright test --project chromium --project firefox --project webkit
else
    npx playwright test --project chromium
fi
