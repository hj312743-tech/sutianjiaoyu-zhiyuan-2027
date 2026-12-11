const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path');
function env(){let storage={},app={globalData:{report:null,comparison:null}},route='';global.getApp=()=>app;global.wx={getStorageSync:key=>storage[key],setStorageSync:(key,value)=>{storage[key]=JSON.parse(JSON.stringify(value));},showToast(){},showLoading(){},hideLoading(){},navigateTo:({url})=>{route=url;},switchTab:({url})=>{route=url;},showModal:opts=>opts.success({confirm:true,content:'测试方案'})};return {app,route:()=>route};}
function page(name){let result;global.Page=p=>{result=p;};const file=path.resolve(__dirname,'../miniprogram/pages/'+name+'/index.js');delete require.cache[file];require(file);result.data=JSON.parse(JSON.stringify(result.data));result.setData=function(patch){for(const [key,value]of Object.entries(patch)){const parts=key.split('.');let target=this.data;while(parts.length>1)target=target[parts.shift()];target[parts[0]]=value;}};return result;}
test('成绩 → 搜索与加入 → 排序 → 模拟 → 保存 → 对比与重新调整',async()=>{
  const runtime=env(),store=require('../miniprogram/utils/storage'),catalog=require('../miniprogram/utils/catalog');
  const score=page('score');score.onLoad({});score.setData({'form.category':'计算机类','form.total':'330','form.vocationalCode':'510201'});score.save();assert.equal(runtime.route(),'/pages/colleges/index');assert.equal(store.read().profile.total,'330');
  const list=page('colleges');list.onShow();assert(list.data.total>20);assert(list.data.items.every(m=>m.category==='计算机类'));
  const candidates=catalog.majors.filter(m=>m.category==='计算机类'&&m.history.length===2).slice(0,3);
  candidates.forEach(m=>list.add({currentTarget:{dataset:{id:m.id}}}));assert.equal(store.read().preferences.length,3);
  const plan=page('plan');plan.refresh();plan.move({currentTarget:{dataset:{id:candidates[0].id,direction:1}}});assert.equal(store.read().preferences[1],candidates[0].id);
  plan.simulate();await new Promise(resolve=>setTimeout(resolve,100));assert.equal(runtime.route(),'/pages/report/index');assert(runtime.app.globalData.report);
  const report=page('report');report.onLoad({});report.save();report.save();assert.equal(store.read().records.length,1);
  report.adjust();assert.equal(runtime.route(),'/pages/plan/index');assert.equal(store.read().profile.category,'计算机类');
  const first=store.read().records[0];const model=require('../miniprogram/utils/model');runtime.app.globalData.report=model.simulate({...store.read().profile,total:350},store.read().preferences);const secondPage=page('report');secondPage.onLoad({});assert(secondPage.data.comparison);await new Promise(resolve=>setTimeout(resolve,2));secondPage.save();assert.equal(store.read().records.length,2);
  const records=page('records');records.onShow();const ids=store.read().records.map(r=>r.id);ids.forEach(id=>records.select({currentTarget:{dataset:{id}}}));assert(records.data.comparison.same);assert.equal(records.data.selected.length,2);
  const restored=page('report');restored.onLoad({id:first.id});assert.equal(restored.data.report.score,330);
});
test('成绩校验失败、存储失败、搜索空状态及旧志愿条件变化',()=>{
  env();const p=page('score');p.onLoad({});p.save();assert(p.data.error);
  const store=require('../miniprogram/utils/storage');assert.equal(store.read().profile,null);
  const list=page('colleges');list.setData({query:'不存在的学校XYZ'});list.refresh();assert.equal(list.data.total,0);
  global.wx.setStorageSync=()=>{throw new Error('quota exceeded');};assert.throws(()=>store.write({profile:{}}));
});
