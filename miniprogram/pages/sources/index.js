const originals=require('../../data/originals'),ui=require('../../utils/ui');
Page({
data:{groups:[2026,2025,2024].map(year=>({year,documents:originals.filter(d=>d.year===year)})),document:null,pageIndex:0,currentImage:'',loaded:false,error:''},
onLoad(options){if(!options.id)return;const document=originals.find(d=>d.id===options.id);if(!document)return;this.setData({document,currentImage:document.pages[0]});wx.setNavigationBarTitle({title:document.year+'年'+document.title});},
open(e){const id=e.currentTarget.dataset.id;if(originals.some(d=>d.id===id))ui.nav('/pages/sources/index?id='+id);},
loaded(){this.setData({loaded:true,error:''});},
failed(){this.setData({loaded:false,error:'原文加载失败'});},
turn(e){const pageIndex=this.data.pageIndex+Number(e.currentTarget.dataset.direction),document=this.data.document;if(pageIndex<0||pageIndex>=document.pages.length)return;this.setData({pageIndex,currentImage:document.pages[pageIndex],loaded:false,error:''});},
preview(){const path=wx.env.USER_DATA_PATH+'/original-preview.png';wx.getFileSystemManager().copyFile({srcPath:this.data.currentImage,destPath:path,success:()=>wx.previewImage({current:path,urls:[path],fail:()=>ui.toast('原文打开失败')}),fail:()=>ui.toast('原文打开失败')});}
});
