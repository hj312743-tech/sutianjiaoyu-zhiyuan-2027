const plans=require('../data/catalog'),controls=require('../data/controls'),cutoffs=require('../data/cutoffs'),sources=require('../data/sources'),manifest=require('../data/manifest'),rules=require('../config/rules');
const majors=plans.filter(m=>m.planYear===rules.targetYear&&m.plan>0);
const activeById=new Map(majors.map(m=>[m.id,m]));
const categories=controls.map(c=>c.category);
const historical=[];
Object.keys(cutoffs).forEach(year=>cutoffs[year].forEach(row=>{
  if(majors.some(m=>m.collegeCode===row.collegeCode&&m.category===row.category&&m.major===row.major))return;
  let m=historical.find(m=>m.collegeCode===row.collegeCode&&m.category===row.category&&m.major===row.major);
  if(!m){m=Object.assign({},row,{id:'history_'+year+'_'+row.collegeCode+'_'+row.majorCode+'_'+row.category,history:[],planYear:null,requirement:'',language:'不限'});historical.push(m);}
  m.history.push(row);
}));
const queryMajors=majors.concat(historical);
function find(id){return activeById.get(id)||historical.find(m=>m.id===id);}
function control(category,year){const row=controls.find(c=>c.category===category);return row&&row.scores[year]!=null?row.scores[year]:null;}
function subject(category){return rules.categoriesWithChinese.indexOf(category)>=0?'大学语文':'高等数学';}
function eligibility(major,profile){
  if(!profile)return {ok:false,reason:'请先填写成绩与专业大类'};
  const plan=major&&activeById.get(major.id);
  if(!plan||major.planYear!==rules.targetYear)return {ok:false,reason:'该院校专业不在2027年招生计划内'};
  major=plan;
  if(major.category!==profile.category)return {ok:false,reason:'专业大类不一致'};
  if(major.language!=='不限'&&major.language.indexOf(profile.language)<0)return {ok:false,reason:'外语语种不符合2027年计划要求'};
  if(major.requirement){
    const code=String(profile.vocationalCode||'').toUpperCase();
    if(!/^\d{6}[A-Z]?$/.test(code))return {ok:false,reason:'请填写专科专业代码以核对专业限制'};
    const codes=major.requirement.match(/\d{2,6}[A-Z]?/g)||[];
    if(!codes.length)return {ok:false,reason:'专业限制需人工核对，暂不加入模拟'};
    if(!codes.some(prefix=>code.indexOf(prefix)===0))return {ok:false,reason:'专科专业代码不在2027年计划允许范围内'};
  }
  return {ok:true,reason:'符合2027年计划报考条件'};
}
function decorate(m){const a=m.history.find(h=>h.year===2026),b=m.history.find(h=>h.year===2025);return Object.assign({},m,{line2026:a?a.score:'—',line2025:b?b.score:'—',change:a&&b?(a.score-b.score>0?'+':'')+(a.score-b.score):'—',initial:m.college.slice(0,2),hasHistory:m.history.length===2});}
module.exports={majors,queryMajors,controls,cutoffs,sources,manifest,categories,find,control,subject,eligibility,decorate};
