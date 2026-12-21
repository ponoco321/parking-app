import React, { useState } from 'react';

export default function LoginScreen({ onLogin }) {
  const [empno, setEmpno] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    const msg = await onLogin(empno.trim());
    setBusy(false);
    if (msg) setErr(msg);
  }

  return (
    <section className="screen on" id="login">
      <div className="hdr"><div><small>본사 지하 1층</small><h1>주차 예약</h1></div></div>
      <form className="body" onSubmit={submit}>
        <label className="f" htmlFor="empno" style={{ marginTop: 8 }}>사번</label>
        <input className="in" id="empno" value={empno} onChange={e => setEmpno(e.target.value)} placeholder="예: E1001" autoComplete="username" autoFocus maxLength={12} />
        <p className="hint">사번을 입력하면 내 예약을 보고 취소할 수 있어요.</p>
        <div className="err" role="alert">{err}</div>
        <button className="btn p" style={{ width: '100%', marginTop: 8 }} disabled={busy || !empno.trim()}>{busy ? '확인 중…' : '시작하기'}</button>
      </form>
    </section>
  );
}
