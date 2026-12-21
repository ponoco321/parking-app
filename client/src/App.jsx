import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, DEMO } from './api.js';
import { bookableDays, normalize } from './util.js';
import LoginScreen from './components/LoginScreen.jsx';
import MainScreen from './components/MainScreen.jsx';
import FormScreen from './components/FormScreen.jsx';
import MineScreen from './components/MineScreen.jsx';

const POLL_MS = 5000;

export default function App() {
  const days = useMemo(() => bookableDays(), []);
  const [boot, setBoot] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [empno, setEmpno] = useState(null);
  const [spaces, setSpaces] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [ready, setReady] = useState(false);
  const [mine, setMine] = useState([]);
  const [view, setView] = useState('main');
  const [formSpace, setFormSpace] = useState(null);
  const [justBooked, setJustBooked] = useState(null);
  const [notice, setNotice] = useState('');
  const [sel, setSel] = useState(() => {
    const h = new Date().getHours();
    const start = Math.min(Math.max(h + 1, 9), 22);
    return { date: days[0], start, end: Math.min(start + 2, 24), zone: 'A', highlight: null };
  });
  const selRef = useRef(sel); selRef.current = sel;

  const loggedOut = useCallback(() => { setEmpno(null); setView('main'); setReady(false); }, []);
  const guard = useCallback(e => { if (e.status === 401) loggedOut(); return e; }, [loggedOut]);

  // 처음: 설정과 로그인 상태
  useEffect(() => {
    (async () => {
      try { setAiEnabled((await api.config()).aiEnabled); } catch { /* 기본값 false */ }
      try { setEmpno((await api.me()).empno); } catch { /* 비로그인 */ }
      setBoot(true);
    })();
  }, []);

  // 로그인 후: 자리 목록
  useEffect(() => { if (empno) api.spaces().then(setSpaces).catch(guard); }, [empno, guard]);

  const refresh = useCallback(async () => {
    try { setReservations(await api.reservations(selRef.current.date)); setReady(true); } catch (e) { guard(e); }
  }, [guard]);
  const loadMine = useCallback(async () => { try { setMine(await api.mine()); } catch (e) { guard(e); } }, [guard]);

  // 날짜가 바뀌면 다시 읽고, 5초마다 다른 사람의 예약을 반영
  useEffect(() => {
    if (!empno) return;
    refresh();
    const t = setInterval(refresh, POLL_MS);
    return () => clearInterval(t);
  }, [empno, sel.date, refresh]);

  const patchSel = useCallback(p => { setNotice(''); setSel(s => normalize({ ...s, ...p })); }, []);

  async function login(value) {
    try { const r = await api.login(value); setEmpno(r.empno); return ''; } catch (e) { return e.message; }
  }
  async function logout() { try { await api.logout(); } catch { /* 무시 */ } setMine([]); loggedOut(); }

  function openForm(id) { setFormSpace(spaces.find(s => s.space_id === id)); setView('form'); }
  async function openMine() { setJustBooked(null); await loadMine(); setView('mine'); }

  async function confirm({ name, plate }) {
    const s = selRef.current;
    try {
      await api.reserve({ space_id: formSpace.space_id, date: s.date, start_hour: s.start, end_hour: s.end, name, plate });
    } catch (e) {
      guard(e);
      if (e.status === 409) { setNotice(`${formSpace.space_id}는 방금 다른 분이 예약했어요. 다른 자리를 골라 주세요.`); await refresh(); setView('main'); return ''; }
      return e.message;
    }
    setJustBooked(formSpace.space_id);
    await Promise.all([loadMine(), refresh()]);
    setView('mine');
    return '';
  }

  async function cancel(r) {
    try { await api.cancel(r.id); } catch (e) { guard(e); return e.message; }
    await Promise.all([loadMine(), refresh()]);
    return '';
  }

  const banner = DEMO && <div className="demo">데모 모드 · 예약은 이 브라우저에만 저장돼요. 탭마다 다른 사번으로 로그인해 겹침·타인 취소를 시험해 보세요. (말로 예약은 서버 키가 필요해 꺼져 있어요)</div>;
  if (!boot) return <div id="app" />;
  if (!empno) return <div id="app">{banner}<LoginScreen onLogin={login} /></div>;

  return (
    <div id="app">
      {banner}
      {view === 'main' && (
        <MainScreen days={days} spaces={spaces} reservations={reservations} ready={ready} aiEnabled={aiEnabled}
          sel={sel} notice={notice} nowHour={new Date().getHours()} empno={empno}
          onSel={patchSel} onOpenForm={openForm} onMine={openMine} onLogout={logout} />
      )}
      {view === 'form' && formSpace && (
        <FormScreen key={formSpace.space_id} space={formSpace} spacesInZone={spaces.filter(s => s.zone === formSpace.zone)} sel={sel}
          onBack={() => setView('main')} onConfirm={confirm} />
      )}
      {view === 'mine' && (
        <MineScreen items={mine} spaces={spaces} today={days[0]} justBooked={justBooked}
          onBack={() => { setJustBooked(null); setView('main'); }} onNew={() => { setJustBooked(null); setView('main'); }}
          onCancel={cancel}
          onView={(r, zone) => { patchSel({ date: r.date, start: r.start_hour, end: r.end_hour, zone, highlight: r.space_id }); setView('main'); }} />
      )}
    </div>
  );
}
