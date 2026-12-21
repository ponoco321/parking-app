import React, { useState } from 'react';
import { api } from '../api.js';
import { TYPE_LABEL, dayLabel, hh } from '../util.js';

const EXAMPLES = ['내일 오후 2시부터 3시간, 전기차', '모레 오전 9시부터 6시간, 출구 가까운 자리', '오늘 저녁 7시까지 경차 B구역'];

/** 서버에 Claude 키가 없으면(aiEnabled=false) 아무것도 그리지 않는다. */
export default function AiBox({ aiEnabled, sel, onApply, onPick }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState(null); // { error } | { result }
  if (!aiEnabled) return null;

  async function run(q) {
    q = q.trim(); if (!q || busy) return;
    setBusy(true); setOut({ loading: true });
    try {
      const result = await api.recommend(q, { date: sel.date, start: sel.start, end: sel.end });
      onApply(result.conditions);
      setOut({ result });
    } catch (e) { setOut({ error: e.message }); }
    finally { setBusy(false); }
  }

  const r = out?.result, c = r?.conditions;
  return (
    <div className="ai">
      <label htmlFor="ai-input">말로 입력하면 빈 자리를 추천해요</label>
      <div className="row">
        <input id="ai-input" type="text" value={text} placeholder="예: 내일 오후 2시부터 3시간, 전기차" autoComplete="off"
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) run(text); }} />
        <button onClick={() => run(text)} disabled={busy}>{busy ? '읽는 중…' : '추천'}</button>
      </div>
      <div className="chips">
        {EXAMPLES.map(t => <button key={t} type="button" className="chip" onClick={() => { setText(t); run(t); }}>{t}</button>)}
      </div>
      <div className="aiout">
        {out?.loading && <div className="msg">조건을 읽고 있어요…</div>}
        {out?.error && <div className="msg">{out.error}</div>}
        {r && <>
          <div className="msg">읽은 조건: <b>{dayLabel(c.date)} {hh(c.start)}–{hh(c.end)} ({c.end - c.start}시간){c.type ? ` · ${TYPE_LABEL[c.type]}` : ''}{c.zone ? ` · ${c.zone} 구역` : ''}</b></div>
          {!r.candidates.length && <div className="msg">{c.type ? `${TYPE_LABEL[c.type]} 자리는 이 시간에 비어 있는 곳이 없어요. 시간을 바꿔 다시 말해 보세요.` : '이 시간에 비어 있는 일반 자리가 없어요. 시간이나 구역을 바꿔 보세요.'}</div>}
          {!!r.candidates.length && <>
            {c.typeDefaulted && <div className="msg">유형을 말하지 않아 일반 자리에서 골랐어요.</div>}
            <div className="msg">빈 자리 {r.totalMatches}곳 중 출구에서 가까운 순으로 추천해요.</div>
            {r.candidates.map(s => (
              <button key={s.space_id} type="button" className="rec" onClick={() => onPick(s.space_id, s.zone)}>
                <span className="id">{s.space_id}</span>
                <span className="meta">{s.zone} 구역 · {TYPE_LABEL[s.type]} · 출구까지 {s.distance_m}m</span>
                <span className="go">예약하기 ›</span>
              </button>
            ))}
          </>}
        </>}
      </div>
    </div>
  );
}
