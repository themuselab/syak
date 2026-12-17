# SYAK 예약 수집 운영

현재 GitHub 호스팅 러너에서 수집한다. AWS_SLOT_WORKER=false이고 EC2 타이머는 비활성 상태다. 5분 간격으로 예약하며, 실행 중인 작업은 취소하지 않는다. 한 작업은 최대 3회 확인하고 오류가 나면 중단한다. 아래는 AWS 예비 환경을 다시 사용할 때만 적용한다.

서울 리전 ECS EC2 호스트에서 syak-slots.timer가 10분마다 하나의 작업을 실행한다. 활성 작업과 겹친 회차는 건너뛴다. 각 작업은 파트너 수집 후 일반 매장을 순차 처리하고 기존 요청 예산과 중단 신호를 공유한다. 컨테이너가 교체된 경우에만 새 연결로 한 번 재시도한다.

## 호스트 교체 및 수집 코드 변경

- Amazon Linux 2023 호스트에서 Python 3.9 이상, Docker, setpriv, 전용 시스템 사용자 syakslots가 필요하다.
- 저장소의 scraper/*.py와 이 디렉터리의 run.sh를 /opt/syak-slots/새버전/ 안에 두고 api/catalog-suppressions.json을 /opt/syak-slots/api/에 둔다. .env는 복사하지 않는다. 파일은 root 소유로 유지한다.
- /opt/syak-slots/current 심볼릭 링크를 새 버전으로 전환한다. 두 systemd 단위를 /etc/systemd/system에 설치하고 systemctl daemon-reload를 실행한다.
- systemctl start syak-slots.service로 한 회차를 검증한다. journalctl -u syak-slots.service에서 updated, deferred, reason, source_status를 확인한다. 공유 중단 상태에서는 재요청하지 않는다.
- systemctl enable --now syak-slots.timer를 실행하고 GitHub Actions 저장소 변수 AWS_SLOT_WORKER를 true로 설정한다. 타이머 실행 여부와 DB 갱신 시각은 별도로 확인한다.
- 호스트 교체 시 자동 재설치되지 않는다. 복구 중에는 기존 타이머와 작업이 중지됐는지 확인한 후 AWS_SLOT_WORKER를 false로 돌리면 예약 수집 일정이 GitHub Actions로 복귀한다. PARTNER_BOOKING_ENABLED도 true여야 파트너 작업이 실행된다.
