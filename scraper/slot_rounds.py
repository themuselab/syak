"""Keep short scheduled refreshes going through GitHub scheduler jitter."""
import os
import subprocess
import sys
import time
from pathlib import Path


def run(kind, scheduled, call=subprocess.run, clock=time.monotonic, sleep=time.sleep):
    if kind not in ('partner', 'slots', 'metadata'):
        raise ValueError('Unknown refresh type')
    command = (['partner_slots.py'] if kind == 'partner'
               else ['general_shop_refresh.py', kind])
    env = os.environ.copy()
    rounds = 3 if scheduled and kind != 'metadata' else 1
    if rounds > 1:
        env.update(RUN_SECONDS='245', PARTNER_BUDGET_SEC='180')
    for index in range(rounds):
        if index:
            sleep(max(0, started + 300 - clock()))
        started = clock()
        print(f'{kind} round {index+1}/{rounds}', flush=True)
        result = call([sys.executable, *command], cwd=Path(__file__).resolve().parent, env=env)
        if result.returncode:
            return result.returncode
    return 0


if __name__ == '__main__':
    sys.exit(run(sys.argv[1], os.getenv('GITHUB_EVENT_NAME') == 'schedule'))
