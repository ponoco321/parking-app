# 본사 지하 1층 주차 예약

React(Vite) 프런트 + Express API + SQLite. 화면과 흐름은 `handoff/mvp.html`, `handoff/design-*.png`와 같습니다.

## 실행
Node.js 22.13 이상이 필요합니다(내장 `node:sqlite` 사용, 별도 네이티브 빌드 없음).

```bash
npm install
cp .env.example .env     # 필요하면 값 수정
npm run dev              # API http://localhost:3000, 화면 http://localhost:5173
npm run build && npm start   # 운영: Express가 client/dist까지 함께 서빙(http://localhost:3000)
npm test                 # 서버 19개 + 화면 5개
```

자리 정보는 `data/주차면.csv`에서 서버가 시작할 때 읽어 DB에 반영합니다. DB 파일은 `server/parking.db`(`DB_PATH`로 변경).

## 규칙이 지켜지는 방식
| 규칙 | 구현 |
|---|---|
| 겹치는 예약 금지 | 예약이 차지하는 1시간 칸을 `reservation_slots(space_id,date,hour)` 기본키로 저장. 같은 트랜잭션에서 넣다가 중복이면 전체 롤백 후 409. 동시 요청·여러 서버에서도 하나만 성공 |
| 본인 예약만 취소 | 세션 사번과 예약의 사번이 다르면 403. 지난 예약은 취소 불가 |
| 기록 | `audit_log`에 로그인, 예약, 취소, 거부된 시도(겹침·타인 취소)를 사번·시각과 함께 저장. `GET /api/audit`는 본인 기록만, `ADMIN_EMPNOS`의 사번은 전체 |
| 말로 예약 | 서버가 Claude API로 조건만 읽고, 빈 자리 계산은 DB로 직접 함. `ANTHROPIC_API_KEY`가 없으면 `/api/config`가 `aiEnabled:false`를 주고 화면에서 입력창이 사라짐. 키는 서버 `.env`에만 있음 |

## 보안 한계 (꼭 읽어 주세요)
- 로그인은 **사번만** 입력합니다. 비밀번호도, 사번 명단 확인도 없습니다. 사번을 아는 사람은 누구나 그 사번으로 들어가 그 사람의 예약을 보고 취소할 수 있습니다. 사내망 안에서만 쓰고, 외부에 열기 전에 SSO나 비밀번호를 붙이세요.
- 예약 목록 API는 다른 사람의 이름·차량번호를 내려주지 않지만, 서버 DB 파일에는 모두 저장됩니다.
- 말로 예약은 사번당 분당 10회로 제한됩니다.

## GitHub Pages 데모
Pages는 정적 파일만 올릴 수 있어서 서버(Express)·DB를 돌릴 수 없습니다. 그래서 `main`에 push하면 GitHub Actions가 테스트를 돌린 뒤 **데모 모드**로 화면을 빌드해 올립니다(`VITE_DEMO=1`).

- 데모는 서버 대신 브라우저 저장소를 씁니다(`client/src/demoApi.js`). 규칙(겹침 금지, 본인만 취소, 기록)은 같게 흉내 냅니다.
- 예약은 **그 브라우저에만** 저장됩니다. 다른 사람과 공유되지 않습니다.
- 겹침·타인 취소를 시험하려면 탭을 두 개 열어 서로 다른 사번으로 로그인하세요(로그인은 탭마다 따로입니다).
- 기록은 개발자 도구 콘솔에서 `__parkingAudit()`로 봅니다.
- 말로 예약(Claude)은 서버 키가 필요해 데모에서는 꺼져 있습니다.
- 진짜 서버 동작(동시 예약 방지, 실제 Claude 호출)은 위의 "실행" 방법으로 확인하세요.
