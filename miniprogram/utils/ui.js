function toast(message){wx.showToast({title:message,icon:'none',duration:2400});}
function tab(page,index){if(typeof page.getTabBar==='function'&&page.getTabBar())page.getTabBar().setData({selected:index});}
function nav(url){wx.navigateTo({url});}
function trySave(action){try{return action();}catch(error){toast(error.message||'保存失败，请检查设备存储空间');return null;}}
function addPreference(id,done){
  const store=require('./storage'),catalog=require('./catalog'),state=store.read(),major=catalog.find(id);
  if(!state.profile){nav('/pages/score/index');return;}
  const add=()=>{try{store.add(id);toast('已加入意向志愿');if(done)done();}catch(error){toast(error.message);}};
  const check=catalog.eligibility(major,state.profile);
  if(major&&major.requirement&&!check.ok&&check.reason.indexOf('专科专业代码')>=0){
    wx.showModal({title:'专科专业代码',content:String(state.profile.vocationalCode||''),editable:true,placeholderText:'请输入6位专业代码',success:r=>{
      if(!r.confirm)return;
      const profile=Object.assign({},state.profile,{vocationalCode:String(r.content||'').trim().toUpperCase()}),check=catalog.eligibility(major,profile);
      if(!check.ok){toast(check.reason);return;}
      if(trySave(()=>store.write({profile})))add();
    }});
  }else add();
}
module.exports={toast,tab,nav,trySave,addPreference};
