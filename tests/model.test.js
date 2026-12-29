const test=require('node:test'),assert=require('node:assert/strict');
const catalog=require('../miniprogram/utils/catalog'),model=require('../miniprogram/utils/model'),score=require('../miniprogram/utils/score');
const profile={mode:'total',total:330,category:'计算机类',language:'英语',uncertainty:10,vocationalCode:'510201'};
const pool=catalog.majors.filter(m=>m.category===profile.category&&m.history.length===2&&catalog.eligibility(m,profile).ok);
const ids=pool.slice(0,6).map(m=>m.id);
test('四级换算、满分边界、总分模式互斥',()=>{
  assert.equal(score.english(425),72);assert.equal(score.english(710),120);
  assert.equal(score.calculate({...profile,total:350,cet:710}).total,350);
  assert.equal(score.calculate({...profile,mode:'subjects',publicScore:120,theory:130,skill:65,cet:425}).total,387);
  assert.equal(score.calculate({...profile,mode:'subjects',language:'日语',publicScore:120,theory:130,skill:65,japanese:82}).total,397);
  for(const value of ['',null,'NaN',-1,501,'350abc',true])assert.throws(()=>score.calculate({...profile,total:value}));
  assert.throws(()=>score.english(711));
});
test('同分同方案重复模拟结果稳定',()=>{
  const a=model.simulate(profile,ids),b=model.simulate(profile,ids);
  assert.equal(a.overall,b.overall);assert.deepEqual(a.results.map(r=>r.probability),b.results.map(r=>r.probability));
  assert.equal(a.iterations,10000);
});
test('分数提升不降低单专业或整套概率',()=>{
  let prev=model.simulate({...profile,total:200},ids);
  for(const total of [250,300,350,400,450]){const next=model.simulate({...profile,total},ids);assert(next.overall>=prev.overall);next.results.forEach((r,i)=>assert(r.probability>=prev.results[i].probability));prev=next;}
});
test('换序只影响顺序命中，整套与单独达线保持不变',()=>{
  const a=model.simulate(profile,ids),b=model.simulate(profile,ids.slice().reverse());
  assert.equal(a.overall,b.overall);
  for(const row of a.results)assert.equal(row.probability,b.results.find(r=>r.id===row.id).probability);
  assert(Math.abs(a.results.reduce((sum,r)=>sum+r.orderedProbability,0)-a.overall)<=.5);
  assert(a.results.some(r=>r.orderedProbability!==b.results.find(s=>s.id===r.id).orderedProbability));
});
test('增加可选志愿不降低整套覆盖率，联合概率不是独立相加',()=>{
  const a=model.simulate(profile,ids.slice(0,3)),b=model.simulate(profile,ids);
  assert(b.overall>=a.overall);assert(b.overall<=100);
  assert(b.overall<=b.results.reduce((sum,r)=>sum+r.probability,0)+.5);
});
test('缺年数据不生成精确概率或整套概率',()=>{
  const missing=catalog.majors.find(m=>m.category===profile.category&&m.history.length<2&&catalog.eligibility(m,profile).ok);
  assert(missing);const result=model.simulate(profile,[ids[0],missing.id]);
  assert.equal(result.overall,null);assert.equal(result.results[1].probability,null);assert(result.results.every(r=>r.orderedProbability===null));
});
test('拒绝异类、重复、空志愿及未接入计划的历史专业',()=>{
  const other=catalog.majors.find(m=>m.category!==profile.category);
  for(const list of [[],[ids[0],ids[0]],[other.id],['unknown']])assert.throws(()=>model.simulate(profile,list));
  const historical=catalog.queryMajors.find(m=>!m.planYear);assert(historical);assert.equal(catalog.eligibility(historical,profile).ok,false);
});
test('专科专业与语种限制不能只看分数绕过',()=>{
  const m=catalog.majors.find(m=>m.category==='医护类(理)'&&m.language==='限英语'&&m.requirement==='520201护理');
  assert.equal(catalog.eligibility(m,{...profile,category:m.category,vocationalCode:'520201'}).ok,true);
  assert.equal(catalog.eligibility(m,{...profile,category:m.category,vocationalCode:'510201'}).ok,false);
  assert.equal(catalog.eligibility(m,{...profile,category:m.category,vocationalCode:''}).ok,false);
  assert.equal(catalog.eligibility(m,{...profile,category:m.category,vocationalCode:'520201',language:'日语'}).ok,false);
});
test('低分不会绕过模拟省控门槛',()=>{const r=model.simulate({...profile,total:0,uncertainty:0},ids);assert.equal(r.overall,0);assert(r.results.every(r=>r.probability===0));});
test('历史数据结构、分值、来源和专业关联可追溯',()=>{
  assert.equal(catalog.majors.length,585);assert.equal(new Set(catalog.majors.map(m=>m.id)).size,585);
  assert.equal(catalog.controls.length,21);assert.equal(catalog.control('新闻传播类',2024),301);
  for(const m of catalog.majors){assert(m.plan>0);assert.equal(m.planYear,2027);for(const h of m.history){assert(h.score>=0&&h.score<=500);assert.equal(h.category,m.category);assert.equal(h.collegeCode,m.collegeCode);assert.equal(h.major.replace(/\s/g,''),m.major.replace(/\s/g,'').replace(/\((医疗保险|卫生事业管理方向)\)$/,''));assert(catalog.sources.some(s=>s.id===h.sourceId));}}
});
