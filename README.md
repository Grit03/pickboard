# pickboard

게이미피케이션 앱의 시각 에셋(앱 아이콘, 마스코트 캐릭터, 배지)을 AI로 생성하고, 팀이 **생성 조건(프롬프트, 시드, 모델)과 함께** 실시간으로 분류하고 투표하는 리뷰 보드입니다.

> 진행 중인 프로젝트입니다. 지금은 스캐폴딩 단계입니다.

## 구조

```
apps/
  web/          Vite + React + TS. 보드 UI
  server/       Express(HTTP) + ws(Yjs 프로토콜 직접 처리) + node:sqlite
packages/
  shared/       web과 server가 함께 쓰는 타입, 상수
  inspector/    Yjs 문서 내부(트래픽, struct, tombstone, state vector)를 보여주는 패널 (npm 배포 예정)
```

## 기술 결정

| 항목            | 선택                         | 이유                                                                   |
| --------------- | ---------------------------- | ---------------------------------------------------------------------- |
| 모노레포        | pnpm workspace               | 패키지 4개 규모라 Turborepo 없이 `--filter`로 충분                     |
| 공유 상태       | Yjs (13.x, 정확한 버전 고정) | 인스펙터가 비공개 내부 구조를 읽기 때문에 버전 고정                    |
| 서버            | Express + `ws`               | HTTP 라우트는 Express, Yjs 바이너리 프로토콜은 `upgrade`에서 직접 처리 |
| 저장소          | `node:sqlite`                | 네이티브 빌드 없이 내장 모듈 사용                                      |
| 개발 중 TS 실행 | Vite, tsx                    | workspace 패키지는 TS 소스를 직접 export해서 빌드 단계 없음            |

## 실행

Node 24 이상, pnpm이 필요합니다.

```bash
pnpm install
pnpm dev
```

- web: http://localhost:5173 (`/api`, `/samples`, `/ws`는 서버로 프록시)
- server: http://localhost:1234
