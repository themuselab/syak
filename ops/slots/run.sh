#!/bin/bash
set -euo pipefail
cd /opt/syak-slots/current
cid=$(docker ps --filter name=ecs-syak-backend --format '{{.ID}}' | head -1)
test -n "$cid"
port=$(docker port "$cid" 3000/tcp | awk -F: '/^0.0.0.0:/{print $NF;exit}')
[[ $port =~ ^[0-9]+$ ]]
export API_BASE_URL="http://127.0.0.1:$port/api/v1"
INTERNAL_API_KEY=$(docker exec "$cid" node -e 'process.stdout.write(process.env.INTERNAL_API_KEY||"")')
test -n "$INTERNAL_API_KEY"
export INTERNAL_API_KEY PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
export PARTNER_LIMIT=50 PARTNER_BUDGET_SEC=150 BATCH_LIMIT=180 RUN_SECONDS=390
exec setpriv --reuid=syakslots --regid=syakslots --clear-groups --no-new-privs /bin/bash -c '
  python3 partner_slots.py && python3 general_shop_refresh.py slots
'
