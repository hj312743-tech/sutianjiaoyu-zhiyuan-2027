const catalog=require('./catalog'),rules=require('../config/rules'),scores=require('./score');
function hash(str){let h=2166136261;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function random(seed){let a=seed>>>0;return function(){a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
function normal(rng){return Math.sqrt(-2*Math.log(Math.max(rng(),1e-12)))*Math.cos(2*Math.PI*rng());}
function round(n){return Math.round(n*10)/10;}
function estimate(major){const recent=major.history.filter(h=>h.batch==='parallel'&&(h.year===2025||h.year===2026)),latest=recent.find(h=>h.year===2026),older=recent.find(h=>h.year===2025);if(!latest||!older)return null;const mean=latest.score*rules.weights[0]+older.score*rules.weights[1],delta=latest.score-older.score;return {mean:round(mean),sigma:Math.max(rules.minimumSigma,Math.abs(delta)*0.55),delta,latest:latest.score,older:older.score};}
function risk(p){return p>=80?{label:'相对稳妥',tone:'green'}:p>=60?{label:'较有希望',tone:'blue'}:p>=40?{label:'竞争临界',tone:'amber'}:p>=20?{label:'冲刺志愿',tone:'amber'}:{label:'风险较高',tone:'red'};}
function simulate(profile,ids,options={}){
  const score=scores.validateProfile(profile).total;
  if(!Array.isArray(ids)||!ids.length||ids.length>rules.maxPreferences||new Set(ids).size!==ids.length)throw new Error('请添加 1—8 个不重复的志愿');
  const version=options.version||rules.version,estimateMajor=options.estimate||estimate;
  const rows=ids.map(id=>{const major=catalog.find(id),valid=catalog.eligibility(major,profile);if(!valid.ok)throw new Error(valid.reason);return {major,model:estimateMajor(major),hit:0,first:0,rng:random(hash(id+'|'+version))};});
  const missing=rows.some(r=>!r.model),rng=random(hash(version+'|'+profile.category));
  const pressure=options.pressure,pressureRng=pressure?random(hash(version+'|'+profile.category+'|pressure')):null;
  const provinceLatest=catalog.control(profile.category,2026),provinceOlder=catalog.control(profile.category,2025),provinceMean=options.province?options.province.mean:provinceLatest*.65+provinceOlder*.35,provinceSigma=options.province?options.province.sigma:Math.max(8,Math.abs(provinceLatest-provinceOlder)*.55),commonSigma=options.commonSigma==null?rules.commonSigma:options.commonSigma;
  let hitAny=0;
  for(let i=0;i<rules.iterations;i++){
    const market=normal(rng),scoreShock=normal(rng)*Number(profile.uncertainty),provincial=Math.max(0,Math.min(500,provinceMean+market*provinceSigma)),candidate=Math.max(0,Math.min(500,score+scoreShock));let first=-1;
    const pressureDraw=pressure?normal(pressureRng)*pressure.sigma:0,pressureShift=!pressure?0:pressure.mode==='balanced'?pressureDraw:pressure.mode==='increase'?pressure.sigma:pressure.mode==='decrease'?-pressure.sigma:0;
    rows.forEach((row,j)=>{if(!row.model)return;const line=Math.max(provincial,Math.min(500,row.model.mean+market*commonSigma+pressureShift+normal(row.rng)*row.model.sigma));if(candidate>=line){row.hit++;if(first<0)first=j;}});
    if(first>=0){rows[first].first++;hitAny++;}
  }
  const results=rows.map(row=>{const marginal=row.model?round(row.hit/rules.iterations*100):null;return Object.assign(catalog.decorate(row.major),{model:row.model,probability:marginal,orderedProbability:!missing&&row.model?round(row.first/rules.iterations*100):null,probabilityText:marginal==null?'数据不足':marginal<1?'<1%':marginal>99?'>99%':Math.round(marginal)+'%',orderedText:missing?'暂不计算':row.first/rules.iterations*100<1?'<1%':row.first/rules.iterations*100>99?'>99%':Math.round(row.first/rules.iterations*100)+'%',risk:marginal==null?{label:'数据不足',tone:'muted'}:risk(marginal),margin:row.model?round(score-row.model.mean):null,confidence:row.model&&row.model.confidence||'两年度历史参考'});});
  const safe=results.filter(r=>r.probability>=80).length,highRisk=results.filter(r=>r.probability!=null&&r.probability<40).length,suggestions=[];
  if(!safe)suggestions.push('当前缺少相对稳妥的志愿。建议在末位补充历史参考线更低、专业条件相符的选择，再模拟一次。');
  if(highRisk>results.length/2)suggestions.push('冲刺志愿偏多，可保留最想就读的院校，并替换部分志愿，扩大分数覆盖。');
  for(let i=1;i<results.length;i++)if(results[i].probability!=null&&results[i-1].probability!=null&&results[i].probability+15<results[i-1].probability){suggestions.push('部分后位志愿比前位更难达到参考线。如它更符合就读意愿，可上移后重新模拟。');break;}
  if(missing)suggestions.push('部分专业缺少近两年可比数据，暂不计算整套及顺序投档概率。可替换这些专业后重试。');
  if(results.length<rules.maxPreferences)suggestions.push('还有 '+(rules.maxPreferences-results.length)+' 个意向位置可用，可按本人就读意愿补充后再比较。');
  suggestions.push('2027 计划及条件尚未接入，请在新计划公布后逐项复核。模型未按真实录取样本校准，不构成录取承诺。');
  return {modelVersion:version,dataVersion:catalog.manifest.version,iterations:rules.iterations,profile:Object.assign({},profile),score,targetYear:rules.targetYear,results,overall:missing?null:round(hitAny/rules.iterations*100),safe,highRisk,suggestions,provincialReference:round(provinceMean),createdAt:Date.now()};
}
module.exports={estimate,simulate,risk,hash};
