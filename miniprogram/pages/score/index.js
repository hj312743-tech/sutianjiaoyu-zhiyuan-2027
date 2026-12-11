const catalog=require('../../utils/catalog'),store=require('../../utils/storage'),score=require('../../utils/score'),ui=require('../../utils/ui');
Page({
data:{categories:catalog.categories,languages:['英语','日语'],languageLabels:['英语四级','日语成绩'],categoryIndex:0,languageIndex:0,form:{category:'财经类',language:'英语',mode:'total',total:'',cet:'',japanese:'',vocationalCode:'',uncertainty:10},foreignDisplay:'—',error:''},
onLoad(){
  const old=store.read().profile;
  if(old){
    const form=Object.assign({},this.data.form,old);
    if(form.mode==='subjects'){try{form.total=String(score.calculate(form).total);}catch(_){form.total='';}}
    form.mode='total';
    this.setData({form,categoryIndex:Math.max(0,catalog.categories.indexOf(form.category)),languageIndex:form.language==='日语'?1:0});
  }
  this.recalculate();
},
change(e){const key=e.currentTarget.dataset.key;if(['total','cet','japanese'].indexOf(key)<0)return;this.setData({['form.'+key]:e.detail.value,error:''});this.recalculate();},
category(e){const i=Number(e.detail.value);if(!catalog.categories[i])return;const language=catalog.categories[i]==='日语类'?'日语':'英语';this.setData({categoryIndex:i,'form.category':catalog.categories[i],'form.language':language,languageIndex:language==='日语'?1:0,error:''});this.recalculate();},
language(e){const i=Number(e.detail.value);if(!this.data.languages[i])return;this.setData({languageIndex:i,'form.language':this.data.languages[i],error:''});this.recalculate();},
recalculate(){let foreignDisplay='—';const form=this.data.form,value=form.language==='日语'?form.japanese:form.cet;if(value!==''){try{foreignDisplay=form.language==='英语'?score.english(value):score.number(value,120,'日语折算分');}catch(_){}}this.setData({foreignDisplay});},
save(){try{
  const form=Object.assign({},this.data.form,{mode:'total'});
  score.validateProfile(form);
  const value=form.language==='日语'?form.japanese:form.cet;
  if(value!==''){if(form.language==='英语')score.english(value);else score.number(value,120,'日语折算分');}
  const old=store.read(),keep=old.preferences.filter(id=>catalog.eligibility(catalog.find(id),form).ok);
  const commit=()=>{if(ui.trySave(()=>store.write({profile:form,preferences:keep})))wx.switchTab({url:'/pages/colleges/index'});};
  if(keep.length<old.preferences.length)wx.showModal({title:'更新志愿',content:'有 '+(old.preferences.length-keep.length)+' 个志愿不符合当前报考条件，将移出本次方案。',success:r=>{if(r.confirm)commit();}});else commit();
}catch(error){this.setData({error:error.message});ui.toast(error.message);}}
});