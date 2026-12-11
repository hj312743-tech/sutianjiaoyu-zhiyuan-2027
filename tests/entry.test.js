const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const store=require('../miniprogram/utils/storage'),catalog=require('../miniprogram/utils/catalog'),ui=require('../miniprogram/utils/ui');
function setup(state={profile:null,preferences:[],records:[]}){
  let saved=structuredClone(state),route='',modalCount=0,response={confirm:true,content:'510201'};
  global.wx={getStorageSync:()=>saved,setStorageSync:(_,value)=>{saved=structuredClone(value);},navigateTo:r=>{route=r.url;},switchTab:r=>{route=r.url;},showToast(){},showModal:options=>{modalCount++;options.success(response);}};
  global.Page=p=>{global.testPage=p;};
  const file=require.resolve('../miniprogram/pages/score/index');delete require.cache[file];require(file);
  const p=global.testPage;p.data=structuredClone(p.data);p.setData=function(patch){for(const [key,value]of Object.entries(patch)){const keys=key.split('.');let target=this.data;while(keys.length>1)target=target[keys.shift()];target[keys[0]]=value;}};p.onLoad({});
  return {p,route:()=>route,modals:()=>modalCount,respond:r=>{response=r;}};
}
function input(p,key,value){p.change({currentTarget:{dataset:{key}},detail:{value}});}
test('统一表单的四级折算不重复计入已含外语的总分，错误四级分阻止保存',()=>{
  const r=setup();input(r.p,'total','330');input(r.p,'cet','425');
  assert.equal(r.p.data.foreignDisplay,72);r.p.save();assert.equal(store.read().profile.total,'330');assert.equal(r.route(),'/pages/colleges/index');
  const invalid=setup();input(invalid.p,'total','330');input(invalid.p,'cet','711');invalid.p.save();assert.match(invalid.p.data.error,/710/);assert.equal(store.read().profile,null);
});
test('既有分科资料转换成总分，保留专业代码与历史记录',()=>{
  const r=setup({profile:{category:'计算机类',language:'英语',mode:'subjects',cet:'425',publicScore:'110',theory:'100',skill:'60',vocationalCode:'510201',uncertainty:10},preferences:[],records:[{id:'old'}]});
  assert.equal(r.p.data.form.total,'342');assert.equal(r.p.data.form.mode,'total');r.p.save();assert.equal(store.read().profile.vocationalCode,'510201');assert.equal(store.read().records[0].id,'old');
});
test('添加受限专业时收集代码，取消或不符合条件时保留原方案',()=>{
  const code='520201',major=catalog.majors.find(m=>m.requirement&&catalog.eligibility(m,{category:m.category,language:'英语',vocationalCode:code}).ok);
  assert(major);
  const base={profile:{category:major.category,language:'英语',total:330,mode:'total',uncertainty:10},preferences:[],records:[]};
  const cancel=setup(base);cancel.respond({confirm:false});ui.addPreference(major.id);assert.equal(cancel.modals(),1);assert.equal(store.read().preferences.length,0);
  const invalid=setup(base);invalid.respond({confirm:true,content:'999999'});ui.addPreference(major.id);assert.equal(store.read().preferences.length,0);assert.equal(store.read().profile.vocationalCode,undefined);
  const valid=setup(base);valid.respond({confirm:true,content:code});ui.addPreference(major.id);assert.equal(valid.modals(),1);assert.deepEqual(store.read().preferences,[major.id]);assert.equal(store.read().profile.vocationalCode,code);
  const corrected=setup({...base,profile:{...base.profile,vocationalCode:'999999'}});corrected.respond({confirm:true,content:code});ui.addPreference(major.id);assert.equal(corrected.modals(),1);assert.equal(store.read().profile.vocationalCode,code);
});
test('未填写成绩时，添加志愿直接进入成绩表单',()=>{const r=setup();ui.addPreference(catalog.majors[0].id);assert.equal(r.route(),'/pages/score/index');assert.equal(store.read().preferences.length,0);});
test('原文放大使用可预览的本地文件，复制失败时不打开预览器',()=>{
  let copied,previewed=null;global.wx={env:{USER_DATA_PATH:'wxfile://usr'},getFileSystemManager:()=>({copyFile:options=>{copied=options;options.success();}}),previewImage:options=>{previewed=options;},showToast(){}};
  let p;global.Page=value=>{p=value;};const file=require.resolve('../miniprogram/pages/sources/index');delete require.cache[file];require(file);p.data.currentImage='/assets/originals/cutoffs-2026-01.png';p.preview();
  assert.equal(copied.srcPath,p.data.currentImage);assert.deepEqual(previewed.urls,['wxfile://usr/original-preview.png']);
  previewed=null;global.wx.getFileSystemManager=()=>({copyFile:options=>options.fail()});p.preview();assert.equal(previewed,null);
});
test('官方原文全部位于主包，资料与运行代码可在无联网接口时使用',()=>{
  const root=path.resolve(__dirname,'../miniprogram'),docs=require('../miniprogram/data/originals');
  assert.equal(docs.length,5);assert.equal(docs.reduce((n,d)=>n+d.pages.length,0),23);
  for(const doc of docs)for(const page of doc.pages){const bytes=fs.readFileSync(path.join(root,page));assert.equal(bytes.subarray(1,4).toString(),'PNG');}
  for(const doc of docs.filter(d=>d.format==='image')){const image=fs.readFileSync(path.join(root,doc.pages[0]));assert.equal(require('node:crypto').createHash('sha256').update(image).digest('hex'),doc.sha256);assert.deepEqual(image,fs.readFileSync(path.resolve(root,'../data/raw',path.basename(doc.pages[0]))));}
  const config=require('../project.config.json');let size=0;
  function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name),relative=path.relative(root,file).split(path.sep).join('/');if(config.packOptions.ignore.some(rule=>relative===rule.value||rule.type==='folder'&&relative.startsWith(rule.value+'/')))continue;if(entry.isDirectory())walk(file);else size+=fs.statSync(file).size;}}
  walk(root);assert(size<2*1024*1024,'main package source budget: '+size);
  for(const name of ['score','colleges','sources','plan','report','records','detail'])assert(!/wx\.(request|downloadFile|cloud)\b/.test(fs.readFileSync(path.join(root,'pages',name,'index.js'),'utf8')));
});
