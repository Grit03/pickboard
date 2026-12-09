# pickboard

게이미피케이션 앱의 시각 에셋(앱 아이콘, 마스코트 캐릭터, 배지)을 AI로 생성하고, 팀이 **생성 조건(프롬프트, 시드, 모델)과 함께** 실시간으로 분류하고 투표하는 리뷰 보드입니다.

> 진행 중인 프로젝트입니다. 현재는 **스캐폴딩 단계**로, 패키지 구조와 개발 환경만 갖춰져 있습니다.

## 프로젝트 구조

```
pickboard/
├─ apps/
│  ├─ web/            Vite + React + TS. 보드 UI
│  └─ server/         Express(HTTP) + ws(Yjs 프로토콜 직접 처리) + node:sqlite
├─ packages/
│  ├─ shared/         web과 server가 함께 쓰는 타입, 상수
│  └─ inspector/      Yjs 문서 내부(트래픽, struct, tombstone, state vector)를 보여주는 패널 (npm 배포 예정)
├─ tsconfig.base.json 모든 패키지가 상속하는 공통 TS 설정
└─ pnpm-workspace.yaml
```

### 패키지별 현재 상태

| 패키지               | 현재 구현된 것                                                                                                            | 다음 작업                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `apps/web`           | Vite 공식 CLI(`react-ts` 템플릿)로 생성한 기본 화면. `/api`, `/samples`, `/ws` 요청을 서버로 프록시                       | WebSocket 연결, 카드 보드                     |
| `apps/server`        | `GET /api/health`, `/samples` 정적 파일 서빙, `/ws/:docName` upgrade 처리. Yjs room 연결 자리는 `TODO(Day 1)`로 비어 있음 | room 관리, sync/awareness 처리, SQLite 영속화 |
| `packages/shared`    | 비어 있는 진입점 (workspace 연결만 완료)                                                                                  | 카드 타입, 커스텀 메시지 번호                 |
| `packages/inspector` | 비어 있는 진입점, `yjs`, `y-protocols`, `react`를 peerDependencies로 설정                                                 | 지표 수집 코어, React 패널                    |

## 기술 결정

| 항목            | 선택                          | 이유                                                                               |
| --------------- | ----------------------------- | ---------------------------------------------------------------------------------- |
| 모노레포        | pnpm workspace                | 패키지 4개 규모라 Turborepo 없이 `--filter`로 충분                                 |
| 웹              | Vite + React                  | Vite 공식 CLI로 생성                                                               |
| 공유 상태       | Yjs                           | 별도 상태 관리 라이브러리 없이 Y.Doc을 스토어로 쓰고 `useSyncExternalStore`로 연결 |
| 서버            | Express 5 + `ws`              | HTTP 라우트는 Express, Yjs 바이너리 프로토콜은 `upgrade` 이벤트에서 직접 처리      |
| 저장소          | `node:sqlite`                 | 네이티브 빌드 없이 Node 내장 모듈 사용                                             |
| 개발 중 TS 실행 | Vite, tsx                     | workspace 패키지는 TS 소스를 직접 export해서 개발 중 빌드 단계 없음                |
| TypeScript      | 7.0.x                         | Vite 템플릿 기본값에 맞춰 전체 패키지 통일                                         |
| 린트 / 포맷     | oxlint (web), Prettier (루트) | oxlint는 Vite 템플릿 기본값                                                        |

### 버전 고정

- **`yjs`는 web, server, inspector 모두 `13.6.33`으로 정확히 고정**했습니다. 인스펙터가 Yjs의 비공개 내부 구조(`doc.store`)를 읽기 때문에, 버전이 바뀌면 동작이 깨질 수 있습니다. 14 버전은 아직 RC라서 13.x 안정 버전을 씁니다.
- `packages/inspector`의 peerDependencies도 `yjs: ~13.6.33`으로 범위를 좁게 잡았습니다.

### pnpm 빌드 스크립트 승인

pnpm은 기본적으로 의존성의 설치 스크립트 실행을 막습니다. `tsx`가 의존하는 `esbuild`는 설치 스크립트가 필요해서 `pnpm-workspace.yaml`에서 명시적으로 허용했습니다.

```yaml
allowBuilds:
  esbuild: true
```

## 실행

Node 24 이상(`node:sqlite` 사용), pnpm이 필요합니다.

```bash
pnpm install
pnpm dev        # web과 server를 함께 실행
pnpm typecheck  # 전체 패키지 타입 체크
```

| 대상   | 주소                  | 비고                                                                                        |
| ------ | --------------------- | ------------------------------------------------------------------------------------------- |
| web    | http://localhost:5173 | 5173이 사용 중이면 Vite가 다음 포트(5174 등)를 자동으로 사용. 프록시는 포트와 상관없이 동작 |
| server | http://localhost:1234 | `PORT` 환경 변수로 변경 가능                                                                |

### 개발 프록시

웹은 같은 origin으로 요청하고, Vite dev server가 아래 경로를 서버로 넘깁니다. 그래서 개발 중 CORS 설정이 필요 없습니다.

| 경로           | 용도                          |
| -------------- | ----------------------------- |
| `/api/*`       | HTTP API (생성 요청, 통계 등) |
| `/samples/*`   | mock 생성 결과 이미지         |
| `/ws/:docName` | Yjs 문서 동기화 WebSocket     |

## 라이선스

MIT
