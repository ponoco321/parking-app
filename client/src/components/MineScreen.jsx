import React, { useState } from 'react';
import { TYPE, TYPE_LABEL, dayLabel, hh, parseYmd } from '../util.js';

export default function MineScreen({ items, spaces, today, justBooked, onBack, onNew, onView, onCancel }) {
  const [tab, setTab] = useState('up');
  const [asking, setAsking] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const up = items.filter(r => !r.ended), past = items.filter(r => r.ended).reverse();
  const list = tab === 'up' ? up : past;

  async function doCancel() {
    setBusy(true);
    const msg = await onCancel(asking);
    setBusy(false);
    if (msg) setErr(msg); else { setAsking(null); setErr(''); }
  }

  return (
    <section className="screen on" id="mine">
      <div className="sub"><button className="back" onClick={onBack} aria-label="뒤로">‹</button><h2>내 예약</h2></div>
      <div className="body">
        {justBooked && <div className="okbar"><span>✔</span><span>{justBooked} 예약이 확정되었어요</span></div>}
        <div className="tabs">
          <button className={tab === 'up' ? 'on' : ''} onClick={() => setTab('up')}>예정된 예약 {up.length}</button>
          <button className={tab === 'past' ? 'on' : ''} onClick={() => setTab('past')}>지난 예약</button>
        </div>
        {!list.length && <div className="empty">{tab === 'up' ? '예정된 예약이 없어요' : '지난 예약이 없어요'}</div>}
        {list.map(r => {
          const sp = spaces.find(s => s.space_id === r.space_id) || { type: '일반', zone: r.space_id[0] };
          const diff = Math.round((parseYmd(r.date) - parseYmd(today)) / 864e5);
          return (
            <div className="card" key={r.id}>
              <div className="top">
                <div><span className="id">{r.space_id}</span>{sp.type !== '일반' && <span className={'badge ' + (TYPE[sp.type] || 'gen')}>{TYPE_LABEL[sp.type]}</span>}</div>
                {tab === 'up' && <span className="when">{diff <= 0 ? '오늘' : diff === 1 ? '내일' : `${diff}일 후`}</span>}
              </div>
              <p>{dayLabel(r.date)} · {hh(r.start_hour)}–{hh(r.end_hour)}</p>
              <p className="s">지하 1층 · {sp.zone} 구역 · {r.plate}</p>
              {tab === 'up' && <div className="acts">
                <button className="btn sm" onClick={() => onView(r, sp.zone)}>배치도에서 보기</button>
                <button className="btn sm d" onClick={() => { setErr(''); setAsking(r); }}>예약 취소</button>
              </div>}
            </div>);
        })}
      </div>
      <div className="bar"><button className="btn o" onClick={onNew}>＋ 새 예약하기</button></div>

      <div className={'modal' + (asking ? ' on' : '')}>
        {asking && <div className="box">
          <h4>{asking.space_id} 예약을 취소할까요?</h4>
          <p>{err || `${dayLabel(asking.date)} ${hh(asking.start_hour)}–${hh(asking.end_hour)} 예약이 삭제되고, 다른 사람이 이 자리를 예약할 수 있게 돼요.`}</p>
          <div className="acts">
            <button className="btn sm" onClick={() => setAsking(null)}>닫기</button>
            <button className="btn sm d" disabled={busy} onClick={doCancel}>예약 취소</button>
          </div>
        </div>}
      </div>
    </section>
  );
}
