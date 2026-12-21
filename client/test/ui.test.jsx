import React from 'react';
import { test, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import AiBox from '../src/components/AiBox.jsx';
import SpaceGrid from '../src/components/SpaceGrid.jsx';
import { spaceStatus, normalize } from '../src/util.js';

afterEach(cleanup);
const sel = { date: '2030-01-02', start: 9, end: 12, zone: 'A' };

test('aiEnabled가 false이면 말로 입력하는 창이 화면에 없다', () => {
  const { container } = render(<AiBox aiEnabled={false} sel={sel} onApply={() => {}} onPick={() => {}} />);
  expect(container.innerHTML).toBe('');
  expect(screen.queryByPlaceholderText(/내일 오후 2시/)).toBeNull();
});

test('aiEnabled가 true이면 입력창이 보인다', () => {
  render(<AiBox aiEnabled={true} sel={sel} onApply={() => {}} onPick={() => {}} />);
  expect(screen.getByPlaceholderText(/내일 오후 2시/)).toBeTruthy();
});

const spaces = [
  { space_id: 'A01', zone: 'A', type: '장애인', distance_m: 4 },
  { space_id: 'A02', zone: 'A', type: '일반', distance_m: 7 },
];
const reservations = [{ space_id: 'A01', date: sel.date, start_hour: 10, end_hour: 11, mine: false }];

test('예약된 칸은 눌러도 예약 화면으로 넘어가지 않는다', () => {
  const onSelect = vi.fn();
  render(<SpaceGrid spaces={spaces} zone="A" highlight={null} onSelect={onSelect}
    statusOf={id => spaceStatus(id, sel, reservations)} />);
  const taken = screen.getByLabelText('A01 이미 예약됨');
  expect(taken.disabled).toBe(true);
  fireEvent.click(taken);
  expect(onSelect).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('A02').closest('button'));
  expect(onSelect).toHaveBeenCalledWith('A02');
});

test('끝 시각과 시작 시각이 맞닿는 예약은 겹침이 아니다', () => {
  const r = [{ space_id: 'A02', date: sel.date, start_hour: 12, end_hour: 14, mine: false }];
  expect(spaceStatus('A02', sel, r)).toBe('free');
  expect(spaceStatus('A02', { ...sel, end: 13 }, r)).toBe('rsv');
});

test('내 예약은 mine, 오늘이면 지난 시각은 고를 수 없게 보정', () => {
  const mine = [{ space_id: 'A02', date: sel.date, start_hour: 9, end_hour: 10, mine: true }];
  expect(spaceStatus('A02', sel, mine)).toBe('mine');
  const now = new Date(2030, 0, 2, 15, 30);
  expect(normalize({ date: '2030-01-02', start: 9, end: 10 }, now)).toMatchObject({ start: 15, end: 16 });
  expect(normalize({ date: '2030-01-03', start: 9, end: 10 }, now)).toMatchObject({ start: 9, end: 10 });
});
