const rules=require('../config/rules');
function number(value,max,label){if(value===''||value==null||typeof value==='boolean'||!/^\d+(\.\d{1,2})?$/.test(String(value)))throw new Error('请填写有效的'+label);const n=Number(value);if(!Number.isFinite(n)||n<0||n>max)throw new Error(label+'须在 0—'+max+' 分之间');return n;}
function english(value){return Math.min(rules.foreignMax,Math.round(number(value,rules.cetMax,'四级最高成绩')*(rules.englishRate*100)/100));}
function calculate(form){
  if(form.mode==='total')return {total:number(form.total,rules.totalMax,'预估总分'),mode:'total',components:null};
  if(form.mode!=='subjects')throw new Error('成绩填写模式无效');
  const publicScore=number(form.publicScore,rules.publicMax,'公共课成绩'),theory=number(form.theory,rules.theoryMax,'专业基础理论成绩'),skill=number(form.skill,rules.skillMax,'操作技能成绩');
  const foreign=form.language==='日语'?number(form.japanese,rules.foreignMax,'日语官方折算成绩'):english(form.cet);
  return {total:Math.round((publicScore+theory+skill+foreign)*100)/100,mode:'subjects',components:{publicScore,theory,skill,foreign}};
}
function validateProfile(profile){const catalog=require('./catalog');if(!profile||catalog.categories.indexOf(profile.category)<0)throw new Error('请选择报考专业大类');if(['英语','日语'].indexOf(profile.language)<0)throw new Error('请选择有效的外语语种');if([0,5,10,15].indexOf(Number(profile.uncertainty))<0)throw new Error('成绩波动设置无效');return calculate(profile);}
module.exports={number,english,calculate,validateProfile};
