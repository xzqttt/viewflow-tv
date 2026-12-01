(()=>{
 const latest=document.getElementById('engineering-latest'),entries=document.getElementById('engineering-entries');
 if(!latest||!entries)return;
 const latestTitle=document.getElementById('engineering-latest-title'),latestDate=document.getElementById('engineering-latest-date');
 let records=[];
 const statuses={plan:['计划已建立','Planned'],implemented:['已实现，待验证','Implemented, verification pending'],verified:['已验证，尚未发包','Verified, APK not yet published'],'deployment-pending':['已验证，待部署','Verified, deployment pending'],released:['已发布','Released']};
 function render(){
  if(!records.length)return;
  const zh=/^zh/i.test(document.documentElement.lang),lang=zh?'zh':'en',index=zh?0:1;
  const current=records[0];
  if(latestTitle)latestTitle.textContent=current.title[lang];
  if(latestDate){latestDate.dateTime=current.date;latestDate.textContent=current.date;}
  latest.textContent=current.detail[lang];entries.replaceChildren();
  for(const item of records){
   const article=document.createElement('article');article.className='engineering-entry';
   const meta=document.createElement('small');meta.textContent=item.date+' · '+statuses[item.status][index]+(item.commit?' · '+item.commit:'');
   const title=document.createElement('h3');title.textContent=item.title[lang];
   const detail=document.createElement('p');detail.textContent=item.detail[lang];
   article.append(meta,title,detail);entries.append(article);
  }
 }
 new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 fetch(new URL('engineering-updates.json',document.baseURI),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('unavailable');return r.json()}).then(data=>{
  if(data.schemaVersion!==1||!Array.isArray(data.entries))throw Error('invalid');
  records=data.entries.filter(item=>item&&/^\d{4}-\d{2}-\d{2}$/.test(item.date)&&Object.hasOwn(statuses,item.status)&&(!item.commit||/^[a-f0-9]{7,40}$/.test(item.commit))&&['zh','en'].every(lang=>typeof item.title?.[lang]==='string'&&typeof item.detail?.[lang]==='string'));render();
 }).catch(()=>{});
})();
