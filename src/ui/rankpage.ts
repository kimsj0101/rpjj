// 랭킹: 길드 홀의 시상대와 돌판. 메뉴와 게임 안(L)에서 같은 화면을 쓴다.
import { START_JOBS, def } from '../rules/sheet';
import * as R from '../game/rank';
import { sfx } from '../game/sound';
import { styleFrom } from '../view/heroes';
import { itemPic } from '../view/icons';
import type { Doll, Hall } from '../view/hall';
import { el, esc } from './kit';
const doll = (r: R.Rec): Doll => ({ job: r.job, style: styleFrom(r.look.color, r.look.head, r.look.gear) }); void START_JOBS;
let tab: R.Tab = '종합', week = false;
export class RankPage {
  root = el('<section id="rank"><div class="slab"><header><h2>랭킹</h2><div class="seg"></div></header><nav role="tablist"></nav><ol class="scroll"></ol><footer><button type="button" class="back">돌아가기</button><small>함께 논 친구들과 그 친구들의 기록입니다</small></footer></div><div class="tags"></div><aside hidden></aside></section>'); private rows: R.Row[] = []; private one: R.Rec | null = null; private $ = (s: string) => this.root.querySelector(s) as HTMLElement;
  constructor(private hall: Hall, private onBack: () => void) { this.$('.back').onclick = () => { sfx.close(); this.back(); }; hall.setMode('rank'); this.draw(); }
  back() { if (this.one) { this.one = null; this.hall.focus = -1; this.side(); return; } this.root.remove(); this.onBack(); }
  private draw() {
    const nav = this.$('nav'), seg = this.$('.seg'); nav.innerHTML = seg.innerHTML = ''; for (const t of R.TABS) { const b = el<HTMLButtonElement>(`<button type="button" role="tab" aria-selected="${t === tab}">${t}</button>`); b.onclick = () => { tab = t; this.one = null; sfx.ui(); this.draw(); }; nav.append(b); } for (const [t, w] of [['전체 기간', false], ['이번 주', true]] as const) { const b = el<HTMLButtonElement>(`<button type="button" aria-checked="${w === week}">${t}</button>`); b.onclick = () => { week = w; this.one = null; sfx.ui(); this.draw(); }; seg.append(b); }
    this.rows = R.board(tab, week); const me = R.myPid(), ol = this.$('ol'), key = `rpjj.seen.${tab}.${week}`; let old: string[] = []; try { old = JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { old = []; } ol.innerHTML = this.rows.length ? '' : `<li class="none">${tab === '레이드' ? '아직 이긴 레이드가 없어요.<br>고블린 왕이 풍차 언덕에서 기다립니다.' : '아직 새겨진 이름이 없어요.<br>모험을 떠나면 이 돌판에 이름이 올라갑니다.'}</li>`;
    this.rows.slice(0, 50).forEach((r, i) => { const mine = r.recs.some(q => q.pid === me), name = tab === '레이드' ? r.sub.split(', ').slice(1).join(', ') : r.recs[0].name, li = el(`<li class="r${i + 1}${mine ? ' mine' : ''}"><button type="button"><i>${i + 1}</i><b>${esc(name)}</b><small>${esc(tab === '레이드' ? r.sub.split(', ')[0] : r.sub)}</small><span>${r.value}</span></button></li>`); li.firstElementChild!.addEventListener('click', () => this.pick(i)); ol.append(li); const was = old.indexOf(r.key); if (was > i) { li.style.transition = 'none'; li.style.transform = `translateY(${(was - i) * 100}%)`; requestAnimationFrame(() => requestAnimationFrame(() => { li.style.transition = 'transform 1.5s cubic-bezier(.5,.02,.2,1)'; li.style.transform = ''; })); sfx.roll(); } }); localStorage.setItem(key, JSON.stringify(this.rows.map(r => r.key).slice(0, 50)));
    this.podium(); this.side();
  }
  /** 레이드 1등은 파티 전체가 시상대에 오른다(셋까지) */
  private podium() { const top = tab === '레이드' ? (this.rows[0]?.recs ?? []).slice(0, 3) : this.rows.slice(0, 3).map(r => r.recs[0]); this.top = top; this.hall.setRank([0, 1, 2].map(i => (top[i] ? doll(top[i]) : null))); if (top[0]) setTimeout(() => this.hall.greet(0), 500); } private top: R.Rec[] = [];
  private pick(i: number) { const r = this.rows[i].recs.find(q => q.pid === R.myPid()) ?? this.rows[i].recs[0]; if (!r) return; sfx.pick(); this.one = r; const at = this.top.indexOf(r); if (at < 0) { this.top[2] = r; this.hall.setRank([0, 1, 2].map(k => (this.top[k] ? doll(this.top[k]) : null))); this.hall.focus = 2; } else this.hall.focus = at; this.hall.greet(this.hall.focus); this.side(); }
  private side() { const a = this.$('aside'), r = this.one; a.hidden = !r; this.root.classList.toggle('one', !!r); if (!r) { this.podiumBack(); return; } const raids = Object.entries(r.raids); a.innerHTML = `<small>${esc(r.title)}</small><h2>${esc(r.name)}</h2><p>${r.lv}레벨 ${r.job}</p><dl><dt>전투력</dt><dd>${r.power.toLocaleString()}</dd><dt>종합 점수</dt><dd>${R.score(r).toLocaleString()}</dd>${raids.map(([b, q]) => `<dt>${esc(b)}</dt><dd>${R.clock(q.best.ms)}</dd>`).join('')}</dl><ul>${r.look.gear.map(([id, p]) => { const d = def(id); return d ? `<li><img src="${itemPic(id)}" alt=""><span>${d.이름}${p ? ` +${p}` : ''}</span></li>` : ''; }).join('')}</ul>`; }
  private podiumBack() { if (this.rows.length && tab !== '레이드' && this.top[2] && this.top[2] !== this.rows[2]?.recs[0]) this.podium(); }
  tick() { const t = this.$('.tags'); if (this.one) { t.innerHTML = ''; return; } t.innerHTML = this.top.map((r, i) => { if (!r) return ''; const p = this.hall.spot(i, 2.42); return `<div class="p${i}" style="left:${p.x * 100}%;top:${p.y * 100}%"><b>${esc(r.name)}</b><small>${esc(r.title)}</small></div>`; }).join(''); }
}
