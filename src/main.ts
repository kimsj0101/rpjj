import './ui/style.css';
import { hasPublicKey, remembered, verify } from './dev/key';
import { Game, type Options } from './game/game';
import { KEYS } from './game/input';
import { music } from './game/music';
import * as R from './game/rank';
import { type Char, newChar } from './game/save';
import { sfx, wake } from './game/sound';
import { inlineJudge, workerJudge } from './net/judge';
import { type Profile, Session } from './net/session';
import type { Transport } from './net/transport';
import type { Job } from './rules/data';
import { SLOTS as GEAR } from './rules/sheet';
import { el, store, textures } from './ui/kit';
import { Menu, type Mode, readInvite } from './ui/menu';
import { hooks, textSize } from './ui/settings';
declare const __VERSION__: string;
/** 시험용 기능(자동 싸움, 시연, 콘솔에서 들여다보기)은 개발 서버와 시험판 빌드에만 있다. 공개판에는 없다 */
const TEST = import.meta.env.DEV || import.meta.env.MODE === 'testing';
const q = new URLSearchParams(location.search), canvas = document.getElementById('c') as HTMLCanvasElement, ui = document.getElementById('ui')!;
/** 혼자 놀 때: 아무와도 연결하지 않는다 */
const alone = (): Transport => ({ id: 'me', send() {}, leave() {}, onJoin() {}, onLeave() {}, onData() {}, onProblem() {} });
const newCode = () => [...crypto.getRandomValues(new Uint8Array(24))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
async function lineupPage() { const m = await import('./view/lineup'), c = await m.lineup(canvas, q); if (q.get('still')) return; ui.insertAdjacentHTML('beforeend', '<div class="bar"><button data-k="sil">그림자만 보기</button><button data-k="run">달리기</button><button data-k="turn">돌려 보기</button></div>'); ui.querySelectorAll('button').forEach(b => (b.onclick = () => (c as unknown as Record<string, () => void>)[b.dataset.k!]())); }
async function main() {
  textSize(); textures(); if (TEST && q.get('view') === 'lineup') return lineupPage();
  const opt: Options = { quality: (TEST && q.get('q')) || store('quality', '높음'), box: TEST && q.has('box'), bot: TEST && q.has('bot'), demo: TEST && q.has('demo'), dev: TEST }; ui.innerHTML = '<div id="load"><div><i></i><p>불러오는 중</p></div></div>'; const load = document.getElementById('load')!, tell = (t: string, sub = '') => { load.querySelector('p')!.innerHTML = t + (sub ? `<small>${sub}</small>` : ''); load.classList.remove('off'); }, g = new Game(canvas, opt); await g.load(t => tell(t)); g.run(); let sign = await remembered(), session: Session | null = null, menu: Menu | null = null; const invite = readInvite(location.hash); load.classList.add('off'); await R.init();
  hooks.key = s => { sign = s; if (menu) menu.key = !!s; if (session) { session.sign = s; session.selfDev = !!s || TEST; if (s) g.unlockDev(); session.recheck(); } };
  const begin = async (mode: Mode, c: Char, slot: number, skip: boolean, code = invite?.code ?? '') => {
    wake(); music.wake(); const pf: Profile = { name: c.name, job: c.job, lv: c.lv, xp: c.xp, color: c.color, head: c.head, gear: GEAR.map(k => c.sheet.gear[k]).filter(i => !!i).map(i => [i!.id, i!.mark ? 5 : i!.plus]), place: c.place, pid: R.myPid(), dv: !!c.dress && !!sign, tag: !!sign && store('devtag', '1') === '1' }; let net: Transport = alone(), link: string | null = null;
    if (mode !== 'solo') { tell(mode === 'make' ? '방을 여는 중' : '친구의 방을 찾는 중'); const k = mode === 'join' ? code : newCode(); try { const { openTrystero } = await import('./net/trystero'); net = await openTrystero(k, mode === 'join'); } catch (e) { console.error(e); tell('연결을 시작하지 못했어요', '인터넷 연결을 확인하고 새로고침해 주세요'); return; } const at = '#' + k + (mode === 'make' ? '~' + encodeURIComponent(c.name) : location.hash.includes('~') ? location.hash.slice(location.hash.indexOf('~')) : ''); history.replaceState(null, '', location.pathname + location.search + at); link = location.href.replace(/[?][^#]*/, ''); } else history.replaceState(null, '', location.pathname + location.search);
    const s = (session = new Session(net, pf, mode !== 'join', q.has('inline') ? inlineJudge : workerJudge, __VERSION__, 2500, { sheet: structuredClone(c.sheet), progress: { ...c.progress } })); s.verify = verify; const dev = () => { s.sign = sign; s.selfDev = !!sign || TEST; if (sign) g.unlockDev(); s.recheck(); };
    const enter = () => { load.classList.add('off'); const first = !g.hud as boolean; if (first) { g.start(s, c, slot, skip); g.hud.setRoom(link); g.win.onRank = () => menu?.ranking(); g.win.onTitle = () => void g.quit().then(() => { history.replaceState(null, '', location.pathname + location.search); location.reload(); }); g.onLeave = why => { sessionStorage.setItem('rpjj.note', why); void g.quit().then(() => { history.replaceState(null, '', location.pathname); location.reload(); }); }; keys(g, () => menu?.ranking()); if (mode === 'make') { void navigator.clipboard?.writeText(link!).then(() => g.hud.toast('친구 부르는 링크를 복사했어요. 친구에게 보내세요.'), () => g.hud.toast('P를 누르면 친구 부르는 링크가 있어요.')); } } dev(); };
    s.onOldVersion = () => { const t = '친구와 게임 버전이 달라요. 둘 다 새로고침하세요.'; if (g.hud) g.hud.toast(t); else tell(t); }; if (mode === 'join') { s.onHost = enter; s.onNoRoom = () => tell('친구의 방에 닿지 못했어요', '친구가 방을 열고 있는지 확인해 주세요. 회사나 학교 인터넷이면 막힐 수 있어요.<br>휴대폰 인터넷으로 바꾸거나 다른 친구가 방을 열어 보세요. 계속 찾는 중입니다.'); } else enter();
    if (TEST) { if (q.has('bot')) g.pilot = Game.bot(); Object.assign(window, { __s: s }); document.title = 'ready'; }
  };
  if (TEST) Object.assign(window, { __g: g, __sfx: sfx, __music: music });
  if (TEST && q.has('auto')) { const c = newChar(q.get('name') ?? '시험', (q.get('job') as Job) ?? '검사', q.get('color') ?? '#a8262e', +(q.get('head') ?? 0)); if (!q.has('fresh')) { c.progress = { n: +(q.get('n') ?? 3), s: 0, c: 0, stage: +(q.get('stage') ?? 0) }; c.lv = +(q.get('lv') ?? 1); } await begin(invite ? 'join' : q.get('auto') === 'make' ? 'make' : 'solo', c, 3, false); if (q.has('demo')) (await import('./game/demo')).demo(g, q.get('demo')!); return; }
  const note = sessionStorage.getItem('rpjj.note') ?? ''; sessionStorage.removeItem('rpjj.note'); menu = new Menu(g, invite, (m, c, slot, skip) => void begin(m, c, slot, skip, menu!['invite' as never] ? (menu as unknown as { invite: { code: string } }).invite.code : ''), note); menu.key = !!sign; if (TEST) Object.assign(window, { __m: menu }); if (TEST) document.title = 'ready'; void hasPublicKey; void el;
}
/** 게임 안의 글쇠 */
function keys(g: Game, rank: () => void) {
  const W = { [KEYS.가방]: 'bag' }; void W; g.input.onMiddle = () => g.ping(); g.input.onPad = k => { if (g.cine) { if (k === 'ok') g.skip(); return; } if (k === 'talk') { if (g.win.blocks) g.win.close(); else if (g.player.down) g.giveUp(); else { g.input.hold = true; setTimeout(() => (g.input.hold = false), 2400); g.use(true); g.use(false); } } else if (k === 'ok' && g.hud.talking) g.hud.next(); else if (k === 'pot') g.potion(); else if (k === 'menu') g.win.toggle('pause'); else if (k === 'map') g.win.toggle('map'); else if (k === 'emo') g.win.toggle('emo'); };
  g.input.onKey = k => {
    if (k === 'F10') { g.dev?.toggle(); return true; } if (document.body.classList.contains('inrank')) { if (k === 'Escape' || k === KEYS.랭킹) rank(); return true; } if (g.freeCam) return false; if (g.cine) { if (k === 'Space' || k === 'Escape' || k === 'Enter') g.skip(); return true; } if (g.hud.talking) { if ([KEYS['말 걸기'], 'Space', 'Enter'].includes(k)) g.hud.next(); return true; }
    if (g.win.now === 'emo' && /^Digit[1-8]$/.test(k)) { g.win.close(); const n = +k.slice(5) - 1; void import('./view/icons').then(m => g.emote(n, m.EMOS[n].act)); return true; }
    if (k === 'Escape') { if (g.win.blocks) g.win.close(); else g.win.open('pause'); return true; } const w = { [KEYS.가방]: 'bag', [KEYS.기술창]: 'skill', [KEYS.퀘스트]: 'quest', [KEYS.지도]: 'map', [KEYS.파티]: 'party', [KEYS['감정 표현']]: 'emo' }[k]; if (w && !['raid', 'win', 'photo'].includes(g.win.now ?? '')) { g.win.toggle(w as 'bag'); return true; } if (k === KEYS.랭킹) { if (!g.raid?.who.includes(g.session.me)) { g.win.close(); rank(); } return true; } if (g.win.blocks) return true;
    if (k === KEYS.채팅) { g.hud.openChat(); return true; } if (k === KEYS['말 걸기']) { if (g.player.down) { g.giveUp(); return true; } if (g.near && !g.near.hold) { g.use(false); return true; } return false; } if (k === KEYS.물약) { g.potion(); return true; } if (k === KEYS['위치 알리기']) { g.ping(); return true; } return false; };
}
void main();
