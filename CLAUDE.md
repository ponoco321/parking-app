# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

본사 지하 1층 주차 예약 앱. npm workspaces(`server`, `client`): Express 4 API + `node:sqlite` + React 18(Vite). Node 22.13 이상 필요(내장 SQLite, 네이티브 빌드 없음). 주석·문구·README는 한국어다.

## 명령어

```bash
npm install
cp .env.example .env            # ANTHROPIC_API_KEY는 비워도 동작(말로 예약만 꺼짐)
npm run dev                     # API :3000 + Vite :5173 (/api는 3000으로 프록시)
npm run build && npm start      # 운영: Express가 client/dist까지 서빙
npm test                        # 서버(node:test) → 클라이언트(vitest) 순서

npm test -w server -- test/reservations.test.js          # 서버 파일 하나
node --test --test-name-pattern="겹" server/test/*.test.js  # 서버 이름으로 필터
npx vitest run test/ui.test.jsx -t "이름" --root client   # 클라이언트 파일/이름 필터
```

- 린터·포매터는 없다. 서버 시험은 `--test-concurrency=1`로 돈다.
- `promo/`(소개영상·매뉴얼 생성용 playwright 스크립트)는 워크스페이스가 아니며 앱과 무관하다.

## 구조

- `server/src/app.js`의 `createApp({db, anthropic, model, adminEmpnos, now, staticDir})`가 모든 라우트를 가진다. 의존성(DB, Anthropic 클라이언트, 현재시각 `now`)을 전부 주입받아서 시험이 `:memory:` DB와 고정 시각으로 앱을 띄운다(`server/test/helper.js`의 `setup`). 새 시간 의존 로직은 `new Date()`가 아니라 주입된 `now()`를 쓴다.
- `server/src/index.js`는 부팅만 한다: `.env` 로드, DB 열기, `data/주차면.csv`를 `spaces`에 upsert(자리 정보의 원천은 DB가 아니라 CSV), `TZ=Asia/Seoul` 고정.
- `server/src/recommend.js`: 말로 예약. Claude는 문장에서 **조건 JSON만** 뽑고(`buildPrompt`/`parseModelJson`, zod 검증), 빈 자리 계산·정렬은 `resolve()`가 DB로 직접 한다. 모델에게 자리 선택을 맡기지 않는다.
- `data/2026-10_주차예약.csv`는 헤더만 있는 예약 내보내기 양식이고 앱이 읽지 않는다.

## 예약 불변식 (건드릴 때 주의)

- **겹침 방지의 최종 보장은 DB다.** 예약은 1시간 칸마다 `reservation_slots(space_id,date,hour)`(기본키)에 행을 넣는다. `BEGIN IMMEDIATE` 트랜잭션에서 넣다가 제약 위반(`isConstraintError`)이면 전체 ROLLBACK 후 409. 앱 레벨 사전 조회로 대체하지 않는다.
- 취소는 `reservations.status='cancelled'`로 바꾸고 그 예약의 `reservation_slots`를 삭제해 칸을 비운다(예약 행은 남는다). 가용 계산은 `reservation_slots` 기준이다.
- 본인 예약만 취소(다르면 403 + `cancel_denied` 기록), 지난 예약은 취소 불가, 예약은 오늘부터 7일(`bookableDays`) 안에서만.
- 예약·취소·거부된 시도·로그인은 모두 `audit(db, …)`로 `audit_log`에 남긴다. 새 거부 경로를 만들면 기록도 같이 만든다.
- `GET /api/reservations`는 타인의 이름·차량번호를 내리지 않고 `mine` 플래그만 준다.
- 인증은 사번만 입력하는 쿠키 세션(`sid`, 7일)이다. 비밀번호·명단 확인이 없다는 점은 README에 명시된 알려진 한계다.

## 클라이언트와 데모 모드

- `client/src/api.js`는 `VITE_DEMO=1`이면 서버 대신 `demoApi.js`(브라우저 저장소)를 쓴다. GitHub Pages(`.github/workflows/pages.yml`: main push → `npm test` → 데모 빌드)에는 서버가 없기 때문이다. **서버 규칙(겹침·본인 취소·기록·에러 메시지)을 바꾸면 `demoApi.js`도 같이 맞춘다.** `test/demo.test.jsx`가 데모 쪽을 검증한다.
- 오류는 `errors.js`의 `ApiError(status, message)`로 통일된다. 서버는 `{error: 한국어 문장}`을 주고 화면이 그대로 보여준다.
- 화면 전환은 `App.jsx` 상태로 하며(라우터 없음) 화면은 `components/*Screen.jsx`.
- `handoff/mvp.html`, `handoff/design-*.png`가 화면·흐름의 기준 시안이다.
