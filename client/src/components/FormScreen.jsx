import React, { useState } from 'react';
import { TYPE, TYPE_LABEL, dayLabel, hh, store } from '../util.js';

const NOTES = {
  경차: ['', '경차 전용 자리예요. 경차로 등록된 차량만 이용할 수 있어요.'],
  EV: ['ev', '전기차 충전 자리예요. 전기차만 이용할 수 있어요.'],
  장애인: ['dis', '장애인 전용 자리예요. 장애인 주차표지가 있는 차량만 이용할 수 있어요.'],
};

export default function FormScreen({ space, spacesInZone, sel, onBack, onConfirm }) {
  const me = store.get();
  const [name, setName] = useState(me?.name || '');
  const [plate, setPlate] = useState(me?.plate || '');
  const [save, setSave] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const t = TYPE[space.type] || 'gen';
  const idx = spacesInZone.findIndex(s => s.space_id === space.space_id);

  async function submit() {
    setErr('');
    if (!name.trim()) return setErr('이름을 입력해 주세요.');
    if (!plate.trim()) return setErr('차량번호를 입력해 주세요.');
    setBusy(true);
    const msg = await onConfirm({ name: name.trim(), plate: plate.trim() });
    setBusy(false);
    if (msg) return setErr(msg);
    if (save) store.set({ name: name.trim(), plate: plate.trim() }); else store.clear();
  }

  return (
    <section className="screen on" id="form">
      <div className="sub"><button className="back" onClick={onBack} aria-label="뒤로">‹</button><h2>예약 정보 입력</h2></div>
      <div className="body">
        <div className="sumcard">
          <div>
            <div><span className="id">{space.space_id}</span>{space.type !== '일반' && <span className={'badge ' + t}>{TYPE_LABEL[space.type]} 전용</span>}</div>
            <p>{dayLabel(sel.date)}</p>
            <p>{hh(sel.start)}–{hh(sel.end)} · {sel.end - sel.start}시간</p>
            <p className="s">지하 1층 · {space.zone} 구역 · 출구까지 {space.distance_m}m</p>
          </div>
          <div className="mini">{Array.from({ length: 20 }, (_, i) => <i key={i} className={i === idx ? 'on' : ''} />)}</div>
        </div>
        {NOTES[space.type] && <div className={'note ' + NOTES[space.type][0]}><span>ⓘ</span><span>{NOTES[space.type][1]}</span></div>}
        <label className="f" htmlFor="f-name">이름</label>
        <input className="in" id="f-name" value={name} onChange={e => setName(e.target.value)} placeholder="이름" autoComplete="off" maxLength={30} />
        <label className="f" htmlFor="f-plate">차량번호</label>
        <input className="in" id="f-plate" value={plate} onChange={e => setPlate(e.target.value)} placeholder="예: 12가 3456" autoComplete="off" maxLength={20} />
        <p className="hint">입차할 때 번호판 인식에 쓰여요</p>
        <label className="chk"><input type="checkbox" checked={save} onChange={e => setSave(e.target.checked)} /> 다음에도 이 정보 사용</label>
        <div className="err" role="alert">{err}</div>
      </div>
      <div className="bar">
        <button className="btn" style={{ flex: '0 0 36%' }} onClick={onBack}>다시 고르기</button>
        <button className="btn p" onClick={submit} disabled={busy}>{busy ? '확인 중…' : '예약 확정'}</button>
      </div>
    </section>
  );
}
