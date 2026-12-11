import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search, X } from 'lucide-react';
import catalog from '../../miniprogram/utils/catalog.js';
import workspace from '../state.cjs';
import pickerLayout from '../picker-layout.cjs';

export function Button({ icon: Icon, children, className = '', ...props }) {
  return <button type="button" className={`button ${className}`} {...props}>{Icon && <Icon size={19} />}<span>{children}</span></button>;
}
export function IconButton({ icon: Icon, label, ...props }) {
  return <button type="button" className="icon-button" aria-label={label} title={label} {...props}><Icon size={19} /></button>;
}
export function Select({ label, value, onChange, children, className = '' }) {
  return <label className={`select-field ${className}`}><span>{label}</span><div className="select-wrap"><select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>{children}</select><ChevronDown size={18} /></div></label>;
}
export function Modal({ title, children, onClose, wide = false, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement, overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = ref.current;
    (dialog.querySelector('input, select, button') || dialog).focus();
    const handler = e => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key !== 'Tab') return;
      const items = [...dialog.querySelectorAll('button:not([disabled]), input, select, a[href]')].filter(item => item.getClientRects().length);
      if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items.at(-1)?.focus(); }
      if (!e.shiftKey && document.activeElement === items.at(-1)) { e.preventDefault(); items[0]?.focus(); }
    };
    dialog.addEventListener('keydown', handler);
    return () => { document.body.style.overflow = overflow; dialog.removeEventListener('keydown', handler); previous?.focus(); };
  }, []);
  return <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}><section ref={ref} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className={`modal glass ${wide ? 'wide' : ''} ${className}`}><header className="modal-header"><h2>{title}</h2><IconButton icon={X} label="关闭弹窗" onClick={onClose} /></header>{children}</section></div>;
}

export function Picker({ kind, index, anchor, profile, slots, onChangeProfile, onSelect, onClose }) {
  const [query, setQuery] = useState('');
  const readViewport = () => ({ width: window.visualViewport?.width || window.innerWidth, height: window.visualViewport?.height || window.innerHeight, top: window.visualViewport?.offsetTop || 0, left: window.visualViewport?.offsetLeft || 0 });
  const [viewport, setViewport] = useState(readViewport);
  const ref = useRef(null);
  const majors = catalog.majors.filter(m => m.category === profile.category && workspace.matchesLanguage(m, profile));
  const colleges = [...new Map(majors.map(m => [m.collegeCode, { code: m.collegeCode, name: m.college }])).values()];
  const options = kind === 'college' ? colleges.filter(c => (c.name + c.code).includes(query.trim())) : majors.filter(m => m.collegeCode === slots[index].collegeCode && (m.major + m.majorCode).includes(query.trim()));
  const position = pickerLayout.pickerPosition(anchor, kind, viewport);
  useEffect(() => {
    const previous = document.activeElement, overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (window.innerWidth > 800) ref.current.querySelector('input')?.focus();
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    const updateViewport = () => setViewport(readViewport());
    window.addEventListener('keydown', key); window.addEventListener('resize', updateViewport); window.addEventListener('scroll', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport); window.visualViewport?.addEventListener('scroll', updateViewport);
    return () => {
      window.removeEventListener('keydown', key); window.removeEventListener('resize', updateViewport); window.removeEventListener('scroll', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport); window.visualViewport?.removeEventListener('scroll', updateViewport);
      document.body.style.overflow = overflow; previous?.focus();
    };
  }, []);
  return createPortal(<div className="picker-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}><section ref={ref} className={`picker picker-${kind} glass`} style={position} role="dialog" aria-label={`${'ABCDEFGH'[index]}志愿选择${kind === 'college' ? '院校' : '专业'}`}><div className="picker-search"><Search size={19} /><input aria-label={kind === 'college' ? '搜索院校名称或代码' : '搜索专业名称或代码'} placeholder={kind === 'college' ? '院校名称 / 代码' : '专业名称 / 代码'} value={query} onChange={e => setQuery(e.target.value)} /><IconButton icon={X} label="关闭选择列表" onClick={onClose} /></div>{kind === 'major' && options.some(m => m.requirement) && <label className="picker-code">专科专业代码<input aria-label="专科专业代码" value={profile.vocationalCode} maxLength={7} placeholder="六位代码" onChange={e => onChangeProfile('vocationalCode', e.target.value)} /></label>}<div className="picker-options">{options.map(item => {
    const major = kind === 'major' ? catalog.decorate(item) : null;
    const eligible = major ? catalog.eligibility(major, profile) : { ok: true };
    const duplicate = major && slots.some((s, i) => i !== index && s.id === major.id);
    const selected = kind === 'college' ? slots.some(s => s.collegeCode === item.code) : slots[index].id === item.id;
    return <button type="button" className={`picker-option ${selected ? 'selected' : ''}`} key={item.code || item.id} disabled={!eligible.ok || duplicate} onClick={() => onSelect(item)}><span className="option-label"><strong>{item.name || item.major}</strong>{!eligible.ok && <span className="condition-text">{eligible.reason}</span>}{duplicate && <span className="condition-text">已在其他志愿中选择</span>}</span>{selected && <span className="selected-tag">已选</span>}{major ? <strong className="option-score">{major.line2026}</strong> : <span className="option-code">{item.code}</span>}</button>;
  })}{!options.length && <div className="empty-state">无匹配结果</div>}</div></section></div>, document.body);
}
