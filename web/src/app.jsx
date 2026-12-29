import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Maximize, Minimize, BookOpen, ChartNoAxesCombined, FolderOpen, LayoutDashboard, ChevronDown, ArrowUp, ArrowDown, GripVertical, X, Check, Save, Download, RotateCcw, Info, ExternalLink, Sparkles, FileText, Trash2 } from 'lucide-react';
import catalog from '../../miniprogram/utils/catalog.js';
import scores from '../../miniprogram/utils/score.js';
import model from '../model.cjs';
import workspace from '../state.cjs';
import branding from '../config.cjs';
import ScoreForm, { CategoryControl, LanguageControl } from './score-form.jsx';
import webSources from '../data/sources.json';
import plans2026 from '../data/plans-2026.json';
import { Button, IconButton, Select, Modal, Picker } from './components.jsx';
import { OriginalViewer, CollegeCards, Controls, schoolOriginal, categoryName } from './references.jsx';
import './styles.css';
import './refinements.css';
import './score-form.css';
import './workspace-layout.css';
import './theme.css';
import './cutoff-history.css';

const { emptySlots, cleanWorkspace, cleanDraft, updateDraftSlots, updateDraftProfile, matchesLanguage, idsFromSlots, moveSlot, getScoreInversions, validateWebProfile, validateWorkspace, exportCsv } = workspace;
const DRAFT_KEY = 'jiangsu-transfer-web-draft-v1', RECORD_KEY = 'jiangsu-transfer-web-records-v1';
const letters = 'ABCDEFGH';
function readStorage(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
const savedDraft = readStorage(DRAFT_KEY, null);
const initial = cleanDraft(savedDraft);
function planNotice(saved, current, fallback) {
  const before = Array.isArray(saved?.slots) ? saved.slots.filter(slot => slot?.id).length : 0;
  const removed = before - idsFromSlots(current.slots).length;
  return removed > 0 ? `已按2027年计划移除 ${removed} 个不符合条件的志愿` : fallback;
}

function Report({ report, onClose, onSave, onPressure }) {
  const reference = report.admissionReference;
  return <Modal title="模拟分析" onClose={onClose} wide>
    <div className="report-overview">
      <div><span>成绩总分</span><strong>{report.score}<span>分</span></strong></div>
      <div><span>志愿数</span><strong>{report.results.length}</strong></div>
      <div className="admission-reference" role="group" aria-label="录取参考"><span>录取参考</span>{reference ? <><strong>{reference.college}</strong><b>{reference.major}</b></> : <strong className="reference-empty">{report.overall == null ? '资料待补充' : '暂无匹配'}</strong>}</div>
    </div>
    <div className="report-toolbar"><Select label="报考压力情景" value={report.pressure.mode} onChange={onPressure}><option value="balanced">综合测算</option><option value="stable">基本持平</option><option value="increase">竞争增加</option><option value="decrease">竞争减少</option></Select></div>
    <div className="table-scroll"><table className="data-table report-table"><thead><tr><th>顺序</th><th>院校</th><th>专业</th><th>达线参考</th><th>顺序录取参考</th><th>参考判断</th></tr></thead><tbody>{report.results.map((r, i) => <tr key={r.id} className={r.id === reference?.id ? 'active' : undefined} aria-label={r.id === reference?.id ? '录取参考志愿' : undefined}><td>{report.preferenceLetters[i]}</td><td>{r.college}</td><td>{r.major}</td><td className="score-cell" title={r.confidence}>{r.probabilityText}</td><td>{r.orderedText}</td><td><span className={`risk ${r.risk.tone}`}>{r.risk.label}</span></td></tr>)}</tbody></table></div>
    {report.overall == null && <p className="report-note">部分专业暂无可匹配的投档记录，整套及顺序录取参考暂不计算。</p>}{report.safe === 0 && <p className="report-note">建议补充相对稳妥的志愿。</p>}
    <div className="modal-actions"><Button icon={Save} className="primary" onClick={onSave}>保存方案</Button><Button onClick={onClose}>调整志愿</Button></div>
  </Modal>;
}
// Match the track as well as the major. Major codes can change between years.
function previousPlan({ collegeCode, category, major }) {
  return plans2026[[collegeCode, category, major].join('|')] ?? 0;
}

function PlanChange({ plan, previous }) {
  const delta = plan - previous;
  const trend = !previous ? 'new' : delta > 0 ? 'expanded' : delta < 0 ? 'reduced' : 'steady';
  const text = !previous ? '新增' : delta > 0 ? `扩招${delta}人` : delta < 0 ? `缩招${-delta}人` : '持平';
  const description = previous ? `2026 年计划 ${previous} 人，2027 年${text}` : '2027 年新增招生计划';
  return <span className={`plan-change ${trend}`} title={description} aria-label={description}>{text}</span>;
}

function MajorDetails({ major, onClose, onOriginal }) {
  const m = catalog.decorate(major);
  return <Modal title={`${m.college} · ${m.major}`} onClose={onClose}><dl className="detail-list"><div><dt>专业代码</dt><dd>{m.majorCode}</dd></div><div><dt>2027 计划</dt><dd>{m.plan} 人 <PlanChange plan={m.plan} previous={previousPlan(m)} /></dd></div><div><dt>2026 计划</dt><dd>{previousPlan(m)} 人</dd></div><div><dt>学费 / 年</dt><dd>{m.tuition ? `${m.tuition.toLocaleString()} 元` : '—'}</dd></div><div><dt>外语要求</dt><dd>{m.language}</dd></div>{m.requirement && <div><dt>专科专业要求</dt><dd>{m.requirement}</dd></div>}{m.note && <div><dt>备注</dt><dd>{m.note}</dd></div>}</dl><div className="modal-actions">{[2026, 2025].map(year => { const entry = schoolOriginal(year, m.collegeCode); return entry && <Button key={year} icon={FileText} onClick={() => onOriginal(entry)}>{year} 原表</Button>; })}</div></Modal>;
}

function CutoffCell({ year, score = '—', plan, previous, change = '—', slot, original, onOpen }) {
  const difference = change === '—' ? null : Number(change);
  const trend = difference > 0 ? 'rising' : difference < 0 ? 'falling' : 'steady';
  const descriptionId = `cutoff-${slot}-${year}`;
  const content = <span className="cutoff-content" id={descriptionId}>
    <span className="cutoff-score">
      <span className="cutoff-year">{year % 100}年</span><strong>{score}</strong>
      {difference != null && <span className={`cutoff-change ${trend}`} title="2026 年较 2025 年的投档分变化">{change}</span>}
    </span>
    {plan != null && <span className="cutoff-meta">
      <span>27计划 {plan}</span>
      <PlanChange plan={plan} previous={previous} />
    </span>}
  </span>;

  return <div className={year < 2026 ? 'line-cell previous' : 'line-cell'} data-year={year}>
    {onOpen ? <button type="button" aria-label={`查看${slot}志愿${year}原表`} aria-describedby={descriptionId} disabled={!original} onClick={() => onOpen(original)}>{content}</button> : content}
  </div>;
}

function App() {
  const [draft, setDraft] = useState(initial);
  const { profile, slots } = draft;
  const scoreInversions = getScoreInversions(slots);
  function setSlots(update) { setDraft(previous => updateDraftSlots(previous, update)); }
  const [tab, setTab] = useState('workspace'), [focus, setFocus] = useState(0);
  const [picker, setPicker] = useState(null), [modal, setModal] = useState(null);
  const [original, setOriginal] = useState(null), [detail, setDetail] = useState(null), [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false), [fullscreen, setFullscreen] = useState(false);
  const [toast, setToast] = useState(() => planNotice(savedDraft, initial, '')), [name, setName] = useState(''), [dragged, setDragged] = useState(null);
  const mainRef = useRef(null);
  useEffect(() => { if (mainRef.current) mainRef.current.scrollTop = 0; }, [tab]);
  const [records, setRecords] = useState(() => {
    const value = readStorage(RECORD_KEY, []);
    return Array.isArray(value) ? value.filter(r => r && typeof r.id === 'string' && typeof r.name === 'string' && r.workspace?.profile && catalog.categories.includes(r.workspace.profile.category)).slice(0, 30).map(r => /^\u76f4\u64ad\u6f14\u793a/.test(r.name) ? { ...r, name: `${categoryName(r.workspace.profile.category)} · ${r.workspace.profile.total}分方案` } : r) : [];
  });
  const persistenceFailed = useRef(false);
  const count = idsFromSlots(slots).length;
  const majors = useMemo(() => catalog.majors.filter(m => m.category === profile.category && matchesLanguage(m, profile)), [profile.category, profile.language]);
  let total = null, error = '', converted = null;
  try { total = validateWebProfile(profile).total; } catch (e) { if (profile.total !== '') error = e.message; }
  if (profile.entryMode === 'subjects') for (const [key, max, label] of [['publicScore', 150, '公共课成绩'], ['theory', 150, '专业理论成绩'], ['skill', 80, '专业实操成绩']]) { if (profile[key] !== '') try { scores.number(profile[key], max, label); } catch (e) { error = e.message; } }
  const foreignValue = profile.language === '日语' ? profile.japanese : profile.cet;
  if (foreignValue !== '') { try { converted = profile.language === '日语' ? scores.number(profile.japanese, 120, '日语折算成绩') : scores.english(profile.cet); } catch (e) { error = e.message; } }
  useEffect(() => {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); }
    catch { if (!persistenceFailed.current) { persistenceFailed.current = true; setToast('本机存储不可用，请导出方案'); } }
    setReport(null);
  }, [draft]);
  useEffect(() => { if (!toast) return; const id = setTimeout(() => setToast(''), 3500); return () => clearTimeout(id); }, [toast]);
  useEffect(() => { const update = () => setFullscreen(Boolean(document.fullscreenElement)); document.addEventListener('fullscreenchange', update); return () => document.removeEventListener('fullscreenchange', update); }, []);
  function updateProfile(key, value) {
    const next = updateDraftProfile(draft, key, value);
    if (['category', 'vocationalCode'].includes(key)) {
      const removed = count - idsFromSlots(next.slots).length;
      if (removed) setToast(`报考条件已更新，移出 ${removed} 个不符合条件的志愿`);
    }
    setDraft(next);
  }
  function selectItem(item) {
    const next = slots.slice();
    if (picker.kind === 'college') {
      const available = majors.filter(m => m.collegeCode === item.code && catalog.eligibility(m, profile).ok && !slots.some((s, i) => i !== picker.index && s.id === m.id));
      next[picker.index] = { collegeCode: item.code, id: available.length === 1 ? available[0].id : '' };
    } else {
      const eligibility = catalog.eligibility(item, profile);
      if (!eligibility.ok) { setToast(eligibility.reason); return; }
      if (slots.some((s, i) => i !== picker.index && s.id === item.id)) { setToast('该专业已在志愿表中'); return; }
      next[picker.index] = { collegeCode: item.collegeCode, id: item.id };
    }
    setSlots(next); setFocus(picker.index); setPicker(null);
  }
  function openPicker(event, index, kind) {
    const rect = event.currentTarget.getBoundingClientRect();
    setFocus(index);
    setPicker({ index, kind, anchor: { left: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width || rect.right - rect.left } });
  }
  function reorder(from, to) { if (from === to || from == null || to < 0 || to >= 8) return; setSlots(old => moveSlot(old, from, to)); setFocus(to); }
  function simulate() {
    try { validateWorkspace(profile, slots); } catch (e) { setToast(e.message); return; }
    setBusy(true);
    setTimeout(() => { try { const result = model.simulate(profile, idsFromSlots(slots)); result.preferenceLetters = slots.flatMap((s, i) => s.id ? [letters[i]] : []); setReport(result); setModal('report'); } catch (e) { setToast(e.message); } finally { setBusy(false); } }, 50);
  }
  function changeReportPressure(pressure) {
    try {
      const result = model.simulate(report.profile, report.results.map(row => row.id), { pressure });
      result.preferenceLetters = report.preferenceLetters;
      setReport(result);
    } catch (e) { setToast(e.message); }
  }
  function requestSave() { try { validateWorkspace(profile, slots); setName(`${categoryName(profile.category)} · ${total}分方案`); setModal('save'); } catch (e) { setToast(e.message); } }
  function saveRecord(event) {
    event.preventDefault(); if (!name.trim()) return;
    const next = [{ id: crypto.randomUUID(), name: name.trim(), createdAt: Date.now(), workspace: { profile: { ...profile }, slots: slots.map(s => ({ ...s })) } }, ...records].slice(0, 30);
    try { localStorage.setItem(RECORD_KEY, JSON.stringify(next)); setRecords(next); setModal(null); setToast('方案已保存'); } catch { setToast('保存失败，请导出方案'); }
  }
  function exportPlan() {
    try { const content = exportCsv(profile, slots), url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8;' })); const link = document.createElement('a'); link.href = url; link.download = `2027江苏专转本志愿方案-${profile.category}-${total}分.csv`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); setToast('志愿表已导出'); } catch (e) { setToast(e.message); }
  }
  async function toggleFullscreen() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { setToast('请在外部浏览器使用全屏'); } }
  const tabs = [{ id: 'workspace', title: '模拟志愿', icon: LayoutDashboard }, { id: 'catalog', title: '历年分数线', icon: ChartNoAxesCombined }, { id: 'controls', title: '省控线', icon: BookOpen }, { id: 'records', title: '我的方案', icon: FolderOpen }];
  return <div className="app">
    <header className="app-header"><div className="header-inner">
      <button type="button" className="brand" aria-label="返回模拟志愿" onClick={() => setTab('workspace')}>
        <img className="brand-icon" src="/favicon.png" alt="苏天教育" width="32" height="32" />
        <h1>{branding.DISPLAY_TITLE}</h1>
      </button>
      <CategoryControl profile={profile} onChange={updateProfile} />
      <LanguageControl profile={profile} onChange={updateProfile} />
      <div className="header-tools"><IconButton icon={Info} label="数据说明" onClick={() => setModal('data')} /><IconButton icon={fullscreen ? Minimize : Maximize} label={fullscreen ? '退出全屏' : '全屏'} onClick={toggleFullscreen} /></div>
    </div></header>
    <main ref={mainRef} className="main">{tab === 'workspace' && <><ScoreForm profile={profile} foreignValue={foreignValue} converted={converted} onChange={updateProfile} />{error && <p className="input-error" role="alert">{error}</p>}
      <section className="glass preference-panel" aria-label="志愿表"><div className="preference-table">{slots.map((slot, index) => {
        const letter = letters[index];
        const major = catalog.find(slot.id);
        const cutoff = major ? catalog.decorate(major) : null;
        const cutoff2024 = major ? model.historyFor(major).find(row => row.year === 2024)?.score : undefined;
        const college = majors.find(m => m.collegeCode === slot.collegeCode);
        const openOriginal = major ? setOriginal : undefined;

        return <div className={`preference-row preference-columns ${focus === index ? 'focused' : ''} ${dragged === index ? 'dragging' : ''} ${scoreInversions[index] ? 'score-inversion' : ''}`} key={index}
          onClick={() => setFocus(index)}
          onDragOver={e => { if (dragged != null) e.preventDefault(); }}
          onDrop={e => { e.preventDefault(); reorder(dragged, index); setDragged(null); }}>
          <div className="rank-cell">
            <span className="drag-handle" draggable title="拖动排序" onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(index)); setDragged(index); }} onDragEnd={() => setDragged(null)}><GripVertical size={18} /></span>
            <span className="rank">{letter}</span>
          </div>
          <button type="button" aria-label={`${letter}志愿选择院校`} className={`slot-picker ${college ? 'filled' : ''}`} onClick={e => openPicker(e, index, 'college')}>
            <span>{college?.college || '选择院校'}</span><ChevronDown size={17} />
          </button>
          <div className="major-cell">
            <button type="button" aria-label={`${letter}志愿选择专业`} className={`slot-picker ${major ? 'filled' : ''}`} disabled={!college} onClick={e => openPicker(e, index, 'major')}>
              <span>{major?.major || '选择专业'}</span><ChevronDown size={17} />
            </button>
            {major && <IconButton icon={Info} label={`${letter}志愿专业条件`} onClick={() => setDetail(major)} />}
          </div>
          <CutoffCell year={2026} slot={letter} score={cutoff?.line2026} plan={cutoff?.plan} previous={major && previousPlan(major)} change={cutoff?.change}
            original={major && schoolOriginal(2026, major.collegeCode)} onOpen={openOriginal} />
          <div className="historical-cutoffs">
            <CutoffCell year={2025} slot={letter} score={cutoff?.line2025}
              original={major && schoolOriginal(2025, major.collegeCode)} onOpen={openOriginal} />
            <CutoffCell year={2024} slot={letter} score={cutoff2024}
              original={major && cutoff2024 != null && schoolOriginal(2024, major.collegeCode)} onOpen={openOriginal} />
          </div>
          <div className="row-actions">
            <IconButton icon={ArrowUp} label={`上移${letter}志愿`} disabled={index === 0} onClick={e => { e.stopPropagation(); reorder(index, index - 1); }} />
            <IconButton icon={ArrowDown} label={`下移${letter}志愿`} disabled={index === 7} onClick={e => { e.stopPropagation(); reorder(index, index + 1); }} />
            <IconButton icon={X} label={`移除${letter}志愿`} disabled={!slot.collegeCode} onClick={e => { e.stopPropagation(); setSlots(old => old.map((s, i) => i === index ? { collegeCode: '', id: '' } : s)); }} />
          </div>
        </div>;
      })}</div><div className="plan-actions"><IconButton icon={RotateCcw} label="清空志愿" disabled={!slots.some(s => s.collegeCode)} onClick={() => setModal('clear')} /><span className="selected-count">已选 <strong>{count}</strong> / 8</span><div className="plan-action-buttons"><Button icon={Download} disabled={!count} onClick={exportPlan}>导出</Button><Button icon={Save} disabled={!count} onClick={requestSave}>保存方案</Button><Button icon={Sparkles} className="primary" disabled={!count || total == null || Boolean(error) || busy} onClick={simulate}>{busy ? '计算中…' : '模拟分析'}</Button></div></div></section></>}
      {tab === 'catalog' && <CollegeCards onOpen={setOriginal} initialCategory={profile.category} />}
      {tab === 'controls' && <Controls category={profile.category} onOpen={setOriginal} onCategory={value => { updateProfile('category', value); setTab('workspace'); }} />}
      {tab === 'records' && <section className="records-grid">{records.map(record => { const value = cleanWorkspace(record.workspace); return <article className="record-card glass" key={record.id}><div className="record-heading"><FileText size={25} /><h2>{record.name}</h2><IconButton icon={Trash2} label={`删除${record.name}`} onClick={() => setModal({ deleteRecord: record.id })} /></div><div className="record-summary"><span>{categoryName(value.profile.category)}</span><strong>{value.profile.total || '—'} 分</strong><span>{idsFromSlots(value.slots).length} 个志愿</span></div><Button onClick={() => { setDraft(cleanDraft(value)); setFocus(0); setTab('workspace'); setToast(planNotice(record.workspace, value, '方案已载入')); }}>载入方案</Button></article>; })}{!records.length && <div className="glass empty-state"><FolderOpen size={34} /><p>暂无保存方案</p><Button className="primary" onClick={() => setTab('workspace')}>填写志愿</Button></div>}</section>}
    <footer className="workspace-nav glass"><nav aria-label="主导航">{tabs.map(t => <button type="button" key={t.id} aria-label={t.title} aria-current={tab === t.id ? 'page' : undefined} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}><t.icon size={19} /><span>{t.title}</span></button>)}</nav></footer>
      <small className="site-credit">@苏天教育科技有限公司</small>
    </main>
    {picker && <Picker {...picker} profile={profile} slots={slots} onChangeProfile={updateProfile} onSelect={selectItem} onClose={() => setPicker(null)} />}
    {original && <OriginalViewer key={`${original.year}-${original.code || original.name}`} entry={original} onClose={() => setOriginal(null)} />}
    {detail && !original && <MajorDetails major={detail} onClose={() => setDetail(null)} onOriginal={setOriginal} />}
    {modal === 'report' && report && <Report report={report} onClose={() => setModal(null)} onSave={requestSave} onPressure={changeReportPressure} />}
    {modal === 'save' && <Modal title="保存方案" onClose={() => setModal(null)}><form onSubmit={saveRecord}><label className="form-label">方案名称<input aria-label="方案名称" value={name} maxLength={48} onChange={e => setName(e.target.value)} required /></label><div className="modal-actions"><Button onClick={() => setModal(null)}>取消</Button><button type="submit" className="button primary"><Save size={19} />保存</button></div></form></Modal>}
    {modal === 'clear' && <Modal title="清空志愿" onClose={() => setModal(null)}><p>确认清空当前志愿表？</p><div className="modal-actions"><Button onClick={() => setModal(null)}>取消</Button><Button className="primary" onClick={() => { setSlots(emptySlots()); setFocus(0); setModal(null); }}>确认清空</Button></div></Modal>}
    {modal?.deleteRecord && <Modal title="删除方案" onClose={() => setModal(null)}><p>确认删除此方案？</p><div className="modal-actions"><Button onClick={() => setModal(null)}>取消</Button><Button className="primary" onClick={() => { const next = records.filter(r => r.id !== modal.deleteRecord); try { localStorage.setItem(RECORD_KEY, JSON.stringify(next)); setRecords(next); setModal(null); } catch { setToast('删除失败，请检查存储权限'); } }}>确认删除</Button></div></Modal>}
    {modal === 'conditions' && <Modal title="报考条件" onClose={() => setModal(null)}><div className="conditions-form"><Select label="外语语种" value={profile.language} onChange={value => updateProfile('language', value)}><option>英语</option><option>日语</option></Select><label className="form-label">专科专业代码<input aria-label="专科专业代码" value={profile.vocationalCode} placeholder="六位代码" maxLength={7} onChange={e => updateProfile('vocationalCode', e.target.value)} /></label></div><div className="modal-actions"><Button className="primary" onClick={() => setModal(null)}>完成</Button></div></Modal>}
    {modal === 'data' && <Modal title="数据说明" onClose={() => setModal(null)}><dl className="detail-list"><div><dt>专业计划</dt><dd>2027 年普通在校生计划</dd></div><div><dt>计划变化</dt><dd>2027 年与 2026 年同校、同专业、同报考类别的计划人数之差。2026 年含原建档立卡专项。</dd></div><div><dt>分数变化</dt><dd>2026 年与 2025 年的投档分之差</dd></div><div><dt>院校投档线</dt><dd>2022—2026 年官方原表</dd></div><div><dt>省控线</dt><dd>2022—2026 年</dd></div><div><dt>四级换算</dt><dd>四级成绩 × 17%，四舍五入取整，最高 120 分</dd></div><div><dt>成绩总分</dt><dd>包含外语折算成绩</dd></div><div><dt>模拟依据</dt><dd>历年趋势、分数波动与已知招生规模</dd></div><div><dt>报考压力</dt><dd>基于历年波动的升降情景，非实际报考人数预测</dd></div></dl><div className="source-links">{webSources.filter(s => /^cutoffs/.test(s.id) || s.id === 'plans2027' || s.id === 'plans2026').sort((a, b) => b.id.localeCompare(a.id)).map(s => <a key={s.id} href={s.url} target="_blank" rel="noreferrer">{s.title}<ExternalLink size={17} /></a>)}</div></Modal>}
    {toast && <div className="toast" role="status"><Check size={20} /><span>{toast}</span><IconButton icon={X} label="关闭提示" onClick={() => setToast('')} /></div>}
  </div>;
}
createRoot(document.getElementById('root')).render(<App />);
