import React from 'react';
import AiBox from './AiBox.jsx';
import SpaceGrid from './SpaceGrid.jsx';
import { WD, parseYmd, dayLabel, hh, spaceStatus } from '../util.js';

export default function MainScreen({ days, spaces, reservations, ready, aiEnabled, sel, notice, nowHour,
  onSel, onOpenForm, onMine, onLogout, empno }) {
  const isToday = sel.date === days[0];
  const min = isToday ? nowHour : 0;
  const statusOf = id => spaceStatus(id, sel, reservations);
  const freeCount = z => spaces.filter(s => s.zone === z && statusOf(s.space_id) === 'free').length;
  const range = (a, b) => Array.from({ length: Math.max(b - a + 1, 0) }, (_, i) => a + i);

  return (
    <section className="screen on" id="main">
      <div className="hdr">
        <div><small>본사 지하 1층 · {empno}</small><h1>주차 예약</h1></div>
        <button className="pill" onClick={onMine}>📅 내 예약</button>
      </div>
      <AiBox aiEnabled={aiEnabled} sel={sel}
        onApply={c => onSel({ date: c.date, start: c.start, end: c.end, ...(c.zone ? { zone: c.zone } : {}), highlight: null })}
        onPick={(id, zone) => { onSel({ zone, highlight: id }); onOpenForm(id); }} />
      {notice && <div className="ai" style={{ background: '#fff4e5' }}><div className="msg" style={{ margin: 0 }}>{notice}</div></div>}
      <div className="body">
        <h3 style={{ marginTop: 4 }}>날짜</h3>
        <div className="dates">
          {days.map(d => { const dt = parseYmd(d); return (
            <button key={d} type="button" className={'d' + (d === sel.date ? ' on' : '')} onClick={() => onSel({ date: d, highlight: null })}>
              <span>{WD[dt.getDay()]}</span><b>{dt.getDate()}</b>
            </button>); })}
        </div>
        <h3>시간</h3>
        <div className="times">
          <div className="sel"><span>시작</span>
            <select aria-label="시작 시각" value={sel.start} onChange={e => onSel({ start: +e.target.value, end: Math.min(+e.target.value + Math.max(sel.end - sel.start, 1), 24), highlight: null })}>
              {range(min, 23).map(h => <option key={h} value={h}>{hh(h)}</option>)}
            </select></div>
          <span>–</span>
          <div className="sel"><span>종료</span>
            <select aria-label="종료 시각" value={sel.end} onChange={e => onSel({ end: +e.target.value, highlight: null })}>
              {range(sel.start + 1, 24).map(h => <option key={h} value={h}>{hh(h)}</option>)}
            </select></div>
        </div>
        <div className="zones">
          {['A', 'B'].map(z => (
            <button key={z} type="button" className={sel.zone === z ? 'on' : ''} onClick={() => onSel({ zone: z })}>
              <b>{z} 구역</b> · 빈 자리 {ready ? freeCount(z) : '…'}
            </button>))}
        </div>
        <div className="legend">
          <span><i style={{ borderColor: 'var(--gen)' }} />일반</span>
          <span><i style={{ borderColor: 'var(--kc)', background: 'var(--kc-bg)' }} />경차</span>
          <span><i style={{ borderColor: 'var(--ev)', background: 'var(--ev-bg)' }} />전기차</span>
          <span><i style={{ borderColor: 'var(--dis)', background: 'var(--dis-bg)' }} />장애인</span>
          <span><i style={{ borderColor: 'transparent', background: 'var(--rsv)' }} />예약됨</span>
          <span><i style={{ borderColor: 'var(--blue)', background: '#dbe8f9' }} />내 예약</span>
        </div>
        <div className="exit"><span>⇥ 출구 · 엘리베이터</span><small>m = 출구까지 거리</small></div>
        <SpaceGrid spaces={spaces} zone={sel.zone} statusOf={statusOf} highlight={sel.highlight} onSelect={onOpenForm} />
        <p style={{ textAlign: 'center', marginTop: 20 }}><button className="back" style={{ fontSize: 14, color: 'var(--mute)' }} onClick={onLogout}>로그아웃</button></p>
      </div>
      <div className="foot"><b>{dayLabel(sel.date)}</b> · {hh(sel.start)}–{hh(sel.end)} · {ready ? '빈 자리를 눌러 예약하세요' : '예약 현황 불러오는 중…'}</div>
    </section>
  );
}
