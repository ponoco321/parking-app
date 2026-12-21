import React from 'react';
import { TYPE, TYPE_LABEL } from '../util.js';

export default function SpaceGrid({ spaces, zone, statusOf, highlight, onSelect }) {
  return (
    <div className="grid" id="grid">
      {spaces.filter(s => s.zone === zone).map(sp => {
        const st = statusOf(sp.space_id);
        const cls = 'sp ' + (st === 'free' ? TYPE[sp.type] || 'gen' : st) + (highlight === sp.space_id ? ' hl' : '');
        return (
          <button key={sp.space_id} type="button" className={cls} data-space={sp.space_id}
            disabled={st === 'rsv'} aria-label={st === 'rsv' ? `${sp.space_id} 이미 예약됨` : undefined}
            onClick={() => { if (st === 'free') onSelect(sp.space_id); }}>
            <b>{sp.space_id}</b>
            <em>{st === 'rsv' ? '예약됨' : st === 'mine' ? '내 예약' : TYPE_LABEL[sp.type] || sp.type}</em>
            <small>{sp.distance_m}m</small>
          </button>
        );
      })}
    </div>
  );
}
