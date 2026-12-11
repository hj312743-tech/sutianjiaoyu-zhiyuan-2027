import React, { useState } from 'react';
import { FileText, Search, ExternalLink, ZoomOut, ZoomIn, ChevronLeft, ChevronRight } from 'lucide-react';
import originals from '../data/originals.json';
import sources from '../data/sources.json';
import controls from '../data/controls.json';
import emblems from '../data/emblems.json';
import collegeOriginals from '../data/college-originals.json';
import categoryOriginals from '../data/category-originals.json';
import { Button, IconButton, Select, Modal } from './components.jsx';

export const schoolOriginal = (year, code) => collegeOriginals[year]?.find(school => school.code === code);
export const categoryName = value => value.replace('(', '（').replace(')', '）');
const years = Object.keys(collegeOriginals).sort((a, b) => b - a);

export function OriginalViewer({ entry, onClose }) {
  const isCutoff = Boolean(entry.code || entry.category);
  const [full, setFull] = useState(Boolean(entry.full));
  const [page, setPage] = useState(isCutoff && entry.pages?.[0] ? entry.pages[0] - 1 : 0);
  const [zoom, setZoom] = useState(1);
  const doc = originals.find(d => d.id === `${isCutoff ? 'cutoffs' : 'controls'}${entry.year}`);
  const source = sources.find(s => s.id === doc?.id);
  const image = isCutoff && !full ? entry.image : doc?.pages?.[page];
  const paginated = (!isCutoff || full) && doc?.pages?.length > 1;
  const title = `${entry.year}年 ${categoryName(entry.name)}${isCutoff ? '投档线' : ''}`;
  return <Modal title={title} onClose={onClose} wide className="original-modal">
    <div className="original-toolbar">
      <div className="segmented">{isCutoff && <>
        <button type="button" className={!full ? 'active' : ''} onClick={() => { setFull(false); setZoom(1); }}>{entry.category ? '大类汇总' : '院校原表'}</button>
        <button type="button" className={full ? 'active' : ''} onClick={() => { setFull(true); setZoom(1); }}>完整原表</button>
      </>}</div>
      <div className="document-zoom">
        <IconButton icon={ZoomOut} label="缩小原文" disabled={zoom <= .75} onClick={() => setZoom(z => Math.max(.75, z - .25))} />
        <span>{Math.round(zoom * 100)}%</span>
        <IconButton icon={ZoomIn} label="放大原文" disabled={zoom >= 2} onClick={() => setZoom(z => Math.min(2, z + .25))} />
      </div>
      {source && <a className="button" href={source.url} target="_blank" rel="noreferrer"><ExternalLink size={18} />官方发布</a>}
    </div>
    <div className="original-paper">
      {doc?.table ? <table className="official-html-table" style={{ width: `${zoom * 100}%` }}>
        <caption>2023年江苏省普通高校“专转本”选拔考试录取工作分数线</caption>
        <thead><tr>{doc.table[0].map((cell, i) => <th key={i}>{cell}</th>)}</tr></thead>
        <tbody>{doc.table.slice(1).map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
      </table> : <img src={image} alt={`${title}${full || !isCutoff ? ` 第${page + 1}页` : entry.category ? '分数降序表' : '官方原表'}`} style={{ width: `${zoom * 100}%` }} />}
    </div>
    {paginated && <div className="document-pagination">
      <IconButton icon={ChevronLeft} label="原文上一页" disabled={page === 0} onClick={() => setPage(p => p - 1)} />
      <span>{page + 1} / {doc.pages.length}</span>
      <IconButton icon={ChevronRight} label="原文下一页" disabled={page === doc.pages.length - 1} onClick={() => setPage(p => p + 1)} />
    </div>}
  </Modal>;
}

export function CollegeCards({ onOpen, initialCategory }) {
  const [view, setView] = useState('college');
  const [year, setYear] = useState('2026'), [school, setSchool] = useState(''), [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [category, setCategory] = useState(initialCategory || controls[0].category);
  const schools = collegeOriginals[year];
  const rows = schools.filter(row => (!school || row.code === school) && (row.name + row.code).includes(appliedKeyword));
  const categoryEntry = categoryOriginals[year].find(row => row.category === category);
  return <section className="catalog-page">
    <div className="catalog-view-switch segmented" role="group" aria-label="投档线查询方式">
      <button type="button" className={view === 'college' ? 'active' : ''} aria-pressed={view === 'college'} onClick={() => setView('college')}>按院校</button>
      <button type="button" className={view === 'category' ? 'active' : ''} aria-pressed={view === 'category'} onClick={() => setView('category')}>按大类</button>
    </div>
    <form className={`glass catalog-filters ${view === 'category' ? 'category-filters' : ''}`} onSubmit={e => { e.preventDefault(); setAppliedKeyword(keyword.trim()); }}>
      <Select label="年份" value={year} onChange={value => { setYear(value); setSchool(''); setKeyword(''); setAppliedKeyword(''); }}>{years.map(y => <option value={y} key={y}>{y} 年</option>)}</Select>
      {view === 'college' ? <>
        <Select label="学校" value={school} onChange={setSchool}><option value="">全部院校</option>{schools.map(s => <option value={s.code} key={s.code}>{s.name}</option>)}</Select>
        <label className="search-field"><Search size={20} /><input aria-label="搜索学校名称或代码" value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="院校名称 / 代码" /></label>
        <button type="submit" className="button primary"><Search size={19} />查询</button>
      </> : <>
        <Select label="专业大类" value={category} onChange={setCategory}>{categoryOriginals[year].map(row => <option value={row.category} key={row.category}>{categoryName(row.category)}</option>)}</Select>
        <Button icon={FileText} onClick={() => onOpen({ ...categoryEntry, full: true })}>完整原表</Button>
      </>}
    </form>
    {view === 'college' ? <><div className="college-grid">{rows.map(school => <button type="button" className="school-card glass" key={`${school.year}-${school.code}`} aria-label={`查看${school.year}年${school.name}投档线`} onClick={() => onOpen(school)}>
      <div className="school-icon emblem"><img src={emblems[school.name].asset} alt={`${school.name}校徽`} loading="lazy" decoding="async" /></div>
      <div className="school-card-content"><h2>{school.name}</h2><div><span>{school.year} 年</span><span>院校代码 {school.code}</span></div></div>
      <div className="school-card-footer"><span><FileText size={18} />投档分数线</span><span>{school.rows} 个专业</span></div>
    </button>)}</div>
    {!rows.length && <div className="glass empty-state"><Search size={30} /><p>无匹配院校</p></div>}</> : <section className="glass category-lines" aria-label="专业大类投档线">
      <div className="panel-toolbar"><h2>{year}年 {categoryName(category)}投档线</h2><span>投档分数 ↓</span></div>
      <div className="category-paper"><img key={categoryEntry.image} src={categoryEntry.image} alt={`${year}年${categoryName(category)}投档线，按分数从高到低排列，共${categoryEntry.rows}个专业`} decoding="async" /></div>
    </section>}
  </section>;
}

export function Controls({ category, onCategory, onOpen }) {
  const [year, setYear] = useState('2026');
  return <section className="glass controls-panel">
    <div className="panel-toolbar"><h2>省控线</h2><div className="control-tools">
      <select aria-label="省控线原表年份" value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select>
      <Button icon={FileText} onClick={() => onOpen({ year, name: '省控线' })}>查看原表</Button>
    </div></div>
    <div className="table-scroll"><table className="data-table"><thead><tr><th>专业大类</th>{years.map(y => <th key={y}>{y} 年</th>)}<th>操作</th></tr></thead><tbody>{controls.map(row => <tr className={row.category === category ? 'active' : ''} key={row.category}>
      <td>{categoryName(row.category)}</td>{years.map(y => <td key={y} className={y === '2026' ? 'score-cell' : ''}>{row.scores[y] ?? '—'}{row.notes?.[y] && <span className="control-score-note">（{row.notes[y]}）</span>}</td>)}
      <td><Button onClick={() => onCategory(row.category)}>选择此大类</Button></td>
    </tr>)}</tbody></table></div>
  </section>;
}
