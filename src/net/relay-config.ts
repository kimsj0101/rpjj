// 나중에 중계 서버(TURN)를 쓰기로 하면 여기에 주소만 넣는다.
// 이 파일은 공개된다. 비밀번호나 비밀 열쇠를 적지 말 것(짧게 쓰고 버리는 임시 열쇠를 받아 오는 방식만 안전하다).
export const RELAY: { turnConfig: { urls: string | string[]; username?: string; credential?: string }[] } = { turnConfig: [] };
