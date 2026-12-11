const KEY='transfer-simulator-v1';
function blank(){return {profile:null,preferences:[],records:[]};}
function read(){try{const data=wx.getStorageSync(KEY);if(!data||typeof data!=='object')return blank();return {profile:data.profile||null,preferences:Array.isArray(data.preferences)?data.preferences.slice(0,8):[],records:Array.isArray(data.records)?data.records.slice(0,30):[]};}catch(_){return blank();}}
function write(patch){const data=Object.assign(read(),patch);wx.setStorageSync(KEY,data);return data;}
function add(id){const catalog=require('./catalog'),state=read(),check=catalog.eligibility(catalog.find(id),state.profile);if(!check.ok)throw new Error(check.reason);if(state.preferences.indexOf(id)>=0)throw new Error('已在意向志愿中');if(state.preferences.length>=require('../config/rules').maxPreferences)throw new Error('最多添加 8 个志愿');return write({preferences:state.preferences.concat(id)});}
module.exports={read,write,add,KEY};
