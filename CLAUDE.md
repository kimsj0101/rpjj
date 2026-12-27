# RPJJ 규칙

친구 다섯이 링크로 만나 노는 판타지 액션 RPG. three.js + TypeScript + Vite, 서버 없음, 깃허브 페이지.
전체 설계서는 주인이 따로 가지고 있다(「RPJJ 전체 설계서」). 어긋난 곳에 대한 결정은 `설계_검토.md`.

## 꼭 지킬 것
- 단계마다 멈추고 확인받는다(지금 1단계까지 만듦): 0 증명 → 1 처음 30분 → 2 다섯 직업과 숲 → 3 용의 산과 마왕. 뒤 단계의 것을 미리 만들지 않는다.
- **깃허브에 올리는 것은 주인이 하라고 할 때만.** 올리기 전에 `npm run check`.
- 비밀 열쇠(`개발자열쇠/`), 비밀번호, 개인 정보를 코드나 깃에 넣지 않는다. 게임에는 공개 열쇠만.
- 가입이나 결제가 필요한 것은 비교만 해 주고 기다린다.
- 기존 게임의 이름, 캐릭터, 몬스터, 화면을 베끼지 않는다. 자료는 다시 나눠 줘도 되는 것(CC0 등)만 쓰고 `CREDITS.md`에 적는다.
- 친구의 레벨이나 장비를 줄이거나 지우는 기능을 만들지 않는다. 진짜 돈, 매일 숙제도 없다.
- 보고는 구현함 / 안 함 / 테스트함 / 못 함으로 솔직하게.

## 그림
- 밝은 손그림 애니메이션 배경 느낌. 뿌연 회색, 과한 빛 번짐, 화면을 덮는 효과 금지. 친구의 효과는 옅게.
- 캐릭터는 6.5~7등신, 화면 높이의 약 1/7. 얼굴은 투구, 두건, 가면, 모자로 가린다. 그림자만 봐도 직업을 알 수 있어야 한다.
- 화면 글은 한 번에 두 줄까지.

## 코드
- `src/rules` 게임 규칙(화면을 모른다) / `src/net` 연결 / `src/view` 그림 / `src/game` 조작과 진행 / `src/dev` 개발자 모드 / `src/ui` 화면 글. rules는 view를 부르지 않는다.
- 숫자는 모두 `data/*.json`. 코드에 숫자를 박지 않는다.
- 방장 = 심판(`World`). Web Worker에서 돌아 방장이 다른 창을 봐도 멈추지 않는다. 피해는 심판이, 피했는지는 맞는 사람이 정한다.
- 방장이 나가면 임기(term)가 하나 오르고 순서대로 이어받는다. 상태는 약 1.8초마다 모두에게 저장본으로 간다.
- 시험용 기능(`?auto ?bot ?box ?demo`, `window.__g/__s`)은 개발 서버와 `build:test`에만 있다. 공개판에 넣지 않는다.

- 화면이 바뀌는 순서: `ui/menu.ts`(제목 → 메뉴 → 길드 홀 → 만들기 → 이야기) → `main.ts`의 `begin` → `game/game.ts`의 `start`. 큰길 퀘스트 다섯 개는 `data/quests.json`, 장면은 `game/scenes.ts`, 말은 `game/talk.ts`.
- 소리와 음악은 파일 없이 `game/sound.ts`, `game/music.ts`가 만든다. 화면 글의 나무, 종이, 돌, 천 결은 `ui/kit.ts`의 `textures()`가 그린다.
- 개발자 기능을 쓰면 개발자 저장으로 옮겨지고 랭킹에서 빠진다. 새 기능을 더할 때도 `markDev()`를 부른다.

## 확인하는 법
- `npm test` 규칙과 연결 / `npm run build` 형 검사와 빌드 / `npm run check` 비밀 검사
- `npm run build:test` 뒤 `DIST=dist-test PORT=4174 node tools/serve-pages.mjs` 를 켜고: `tools/party-test.mjs`(진짜 연결 다섯 명), `hidden-test.mjs`(가려진 탭), `fps.mjs`, `village-walk.mjs`, `soak-test.mjs 30`. 연결만 여러 번: 개발 서버를 켜고 `tools/join-test.mjs 40 3`
- 개발 서버를 켜고(5188): `tools/play-test.mjs 검사 a`(새 모험가부터 첫 레이드까지 진짜 글쇠로), `dev-test.mjs`(개발자 단추 모두), `sound-test.mjs`(소리 모두), `look.mjs`(여러 장면 찍기). 공개판은 `npm run build`, `npm run pages` 뒤 `public-test.mjs`. `play-test`가 도는 동안 `src`를 고치면 화면이 새로고침되어 시험이 깨진다.
- 그림이 바뀌면 `tools/shot.mjs`, `tools/film.mjs`로 찍어 과정을 모르는 심사 에이전트에게 보이고 가장 나쁜 셋을 고친다. 스스로 합격시키지 않는다.
