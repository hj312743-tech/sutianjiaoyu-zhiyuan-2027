import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import catalog from '../../miniprogram/utils/catalog.js';
import controls from '../data/controls.json';
import { Select } from './components.jsx';
import { categoryName } from './references.jsx';

function HeaderSelect({ label, value, text, onChange, children }) {
  return <label className="header-select">
    <span aria-hidden="true">{text}</span>
    <ChevronDown size={14} aria-hidden="true" />
    <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>{children}</select>
  </label>;
}

export function CategoryControl({ profile, onChange }) {
  const [year, setYear] = useState('2026');
  const reference = controls.find(row => row.category === profile.category);
  const years = Object.keys(reference.scores).sort((a, b) => b - a);
  return <div className="header-category">
    <HeaderSelect label="专业大类" value={profile.category} text={categoryName(profile.category)} onChange={value => onChange('category', value)}>
      {catalog.categories.map(category => <option value={category} key={category}>{categoryName(category)}</option>)}
    </HeaderSelect>
    <div className="header-control">
      <HeaderSelect label="省控线年份" value={year} text={`${year}省控线`} onChange={setYear}>
        {years.map(value => <option key={value} value={value}>{value}省控线</option>)}
      </HeaderSelect>
      <strong aria-label={`${year}省控线分数`}>{reference.scores[year]}</strong>
      {reference.notes?.[year] && <span className="header-control-note">{reference.notes[year]}</span>}
    </div>
  </div>;
}

export function LanguageControl({ profile, onChange }) {
  return <div className="header-language"><span>语种</span><Select label="外语语种" value={profile.language} onChange={value => onChange('language', value)}>{['英语', '日语'].map(language => <option key={language}>{language}</option>)}</Select></div>;
}

function SubjectInput({ label, ariaLabel, field, value, onChange }) {
  return <label className="score-input score-subject"><span>{label}</span><div className="score-input-box"><input aria-label={ariaLabel} type="text" inputMode="decimal" autoComplete="off" enterKeyHint="next" maxLength={6} value={value} onChange={event => onChange(field, event.target.value)} /></div></label>;
}

export default function ScoreForm({ profile, foreignValue, converted, onChange }) {
  const japanese = profile.language === '日语';
  const publicSubject = catalog.subject(profile.category);
  return <section className="glass score-form" aria-label="分数"><div className="score-toolbar">
    <label className="score-input score-foreign"><span>{japanese ? '日语' : '四级'}</span><div className="score-input-box"><input aria-label={japanese ? '日语折算成绩' : '四级成绩'} type="text" inputMode={japanese ? 'decimal' : 'numeric'} autoComplete="off" enterKeyHint="next" maxLength={6} value={foreignValue} onChange={event => onChange(japanese ? 'japanese' : 'cet', event.target.value)} /><span className="converted-score" aria-label="外语折算"><span>折算</span><strong>{converted ?? '—'}</strong></span></div></label>
    <SubjectInput label={publicSubject === '大学语文' ? '语文' : '高数'} ariaLabel={`${publicSubject}成绩`} field="publicScore" value={profile.publicScore} onChange={onChange} />
    <SubjectInput label="理论" ariaLabel="专业理论成绩" field="theory" value={profile.theory} onChange={onChange} />
    <SubjectInput label="实操" ariaLabel="专业实操成绩" field="skill" value={profile.skill} onChange={onChange} />
    <label className="score-input score-total" title="分项填写完整后自动合计，也可直接填写总分"><span>总分</span><div className="score-input-box"><input aria-label="成绩总分" type="text" inputMode="decimal" autoComplete="off" enterKeyHint="done" maxLength={6} value={profile.total} onChange={event => onChange('total', event.target.value)} /><span>分</span></div></label>
  </div></section>;
}
