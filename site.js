(function(){'use strict';
 const $=id=>document.getElementById(id),original=new WeakMap();document.querySelectorAll('[data-zh]').forEach(el=>original.set(el,el.innerHTML));
 const stored=(()=>{try{return localStorage.getItem('viewflow-site-language')}catch(_){return null}})();let language=stored==='zh'||stored==='en'?stored:/^zh/i.test(navigator.language)?'zh':'en',device='tv',releases=[],loadFailed=false;
 const words={en:{buildLabel:'Current test baseline',archiveLabel:'Available archived build',current:'Use this test baseline · one APK for phone and TV',failed:'Could not refresh releases. The last known build is still available below.',empty:'No release records are available right now.',latest:'CURRENT TEST BASELINE',get:'Test this baseline ↗',archive:'Archived build ↗',tv:['Download the APK, or get the ZIP with the full test guide.','Transfer the APK to your TV using its file manager or a trusted installer.','Follow the TV’s installation prompts, then open ViewFlow.','Use directional keys and OK. Back reveals website controls; CH+/CH− scroll a website.'],phone:['Download and open the APK on your Android phone.','Follow Android’s prompts for installation from your browser or file manager.','Open ViewFlow and choose Let’s Go. Touch the search field to begin.','For an update, install the newer APK over the previous build to retain local data.']},zh:{buildLabel:'当前测试基线',archiveLabel:'可用历史版本',current:'请统一使用此测试基线 · 手机与电视使用同一个 APK',failed:'暂时无法刷新版本，下面仍可下载最近已知版本。',empty:'当前没有可展示的版本记录。',latest:'当前测试基线',get:'测试此基线 ↗',archive:'历史版本（仅供回溯）↗',tv:['下载 APK，或获取包含完整验收说明的 ZIP。','通过电视文件管理器或可信安装方式，将 APK 传入电视。','按电视系统提示安装，随后打开 ViewFlow。','用方向键和 OK 操作；Back 呼出网页控制，CH+/CH− 翻页。'],phone:['在 Android 手机上下载并打开 APK。','按系统提示，允许当前浏览器或文件管理器安装应用。','打开 ViewFlow，选择 Let’s Go，触摸搜索框开始输入。','更新时用新版 APK 覆盖安装，保留原有本地数据。']}};
 const serviceOrigin=document.documentElement.dataset.serviceOrigin||'';
 function route(id,kind){return serviceOrigin+'/api/download?build='+encodeURIComponent(id)+'&kind='+kind}
 function renderSteps(){const list=$('install-steps');list.replaceChildren();words[language][device].forEach(text=>{const item=document.createElement('li');item.textContent=text;list.appendChild(item)});for(const value of ['tv','phone']){const tab=$('tab-'+value);tab.setAttribute('aria-selected',String(value===device));tab.tabIndex=value===device?0:-1}list.setAttribute('aria-labelledby','tab-'+device)}
 function legacyDownloadId(release){
  return typeof release.downloadId==='string'&&/^[a-f0-9]{40}$/.test(release.downloadId)?release.downloadId:null;
 }
 function currentRelease(){
  return releases.find(release=>fastDownloadUrl(release)||legacyDownloadId(release));
 }
 function renderReleases(){
  const list=$('release-list'),current=currentRelease();
  list.replaceChildren();
  if(!releases.length){
   const message=document.createElement('p');
   message.className='releases-error';
   message.textContent=words[language].empty;
   list.appendChild(message);
   return;
  }
  for(const release of releases){
   const article=document.createElement('article'),meta=document.createElement('div');
   article.className='release';
   meta.className='release-meta';
   const date=document.createElement('time');
   date.dateTime=release.publishedAt;
   date.textContent=new Intl.DateTimeFormat(language==='zh'?'zh-CN':'en',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(release.publishedAt));
   const build=document.createElement('code');
   build.textContent=release.build;
   meta.append(date,build);
   if(release===current){
    const badge=document.createElement('span');
    badge.className='release-badge';
    badge.textContent=words[language].latest;
    meta.appendChild(badge);
   }
   const content=document.createElement('div'),heading=document.createElement('h3'),changes=document.createElement('ul');
   content.className='release-content';
   heading.textContent=release.title[language]||release.title.en;
   for(const change of release.changes[language]||release.changes.en){
    const item=document.createElement('li');
    item.textContent=change;
    changes.appendChild(item);
   }
   content.append(heading,changes);
   article.append(meta,content);
   const id=legacyDownloadId(release);
   if(release===current||id){
    const link=document.createElement('a');
    link.href=release===current&&fastDownloadUrl(release)?'#download':serviceOrigin+'/download.html?build='+id+'&lang='+language;
    link.textContent=words[language][release===current?'get':'archive'];
    article.appendChild(link);
   }
   list.appendChild(article);
  }
 }
 function fastDownloadUrl(latest){
  const fast=latest.fastDownload;
  if(!fast||!Number.isSafeInteger(fast.bytes)||fast.bytes<=0)return null;
  if(fast.transport!==undefined&&fast.transport!=='binary')return null;
  const filename='ViewFlow-TV-'+latest.build+(fast.transport==='binary'?'.bin':'.apk');
  let url;
  try{url=new URL(fast.apk)}catch(_){return null}
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||!url.pathname.endsWith('/'+filename))return null;
  return url;
 }
 function artifactUrl(url,extension){
  return url.href.replace(/\.(apk|bin)$/,'.'+extension);
 }
 function renderFastDownload(latest,url){
  const button=$('fast-download'),size=$('fast-download-size');
  if(!url)return;
  button.href=latest.fastDownload.transport==='binary'?artifactUrl(url,'zip'):url.href;
  button.textContent=language==='zh'?'极速下载 APK':'Fast APK download';
  size.textContent=latest.build+' · '+new Intl.NumberFormat(language,{maximumFractionDigits:1}).format(latest.fastDownload.bytes/1048576)+' MiB';
  size.hidden=false;
 }
 let downloading=false;
 async function downloadBinary(event){
  const latest=currentRelease(),url=latest&&fastDownloadUrl(latest);
  if(!url||latest.fastDownload.transport!=='binary'||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  if(downloading)return;
  downloading=true;
  const size=$('fast-download-size'),zh=language==='zh';
  size.textContent=zh?'正在下载并校验 APK…':'Downloading and checking APK…';
  try{
   const checksum=btoa(String.fromCharCode(...latest.sha256.match(/../g).map(byte=>parseInt(byte,16))));
   const response=await fetch(url,{credentials:'omit',integrity:'sha256-'+checksum});
   if(!response.ok)throw Error('Download failed');
   const apk=await response.blob();
   if(apk.size!==latest.fastDownload.bytes)throw Error('Incomplete APK');
   const objectUrl=URL.createObjectURL(new Blob([apk],{type:'application/vnd.android.package-archive'}));
   const link=document.createElement('a');
   link.href=objectUrl;
   link.download='ViewFlow-TV-'+latest.build+'.apk';
   document.body.append(link);
   link.click();
   link.remove();
   setTimeout(()=>URL.revokeObjectURL(objectUrl),60000);
   renderFastDownload(latest,url);
  }catch(_){
   size.textContent=zh?'APK 下载失败，请使用下方完整 ZIP。':'APK download failed. Use the complete ZIP below.';
  }finally{
   downloading=false;
  }
 }
 for(const id of ['fast-download','apk-download'])$(id).addEventListener('click',downloadBinary);
 function render(){document.documentElement.lang=language==='zh'?'zh-CN':'en';document.documentElement.classList.toggle('zh',language==='zh');document.title=language==='zh'?'ViewFlow TV Browser｜让网络世界在大屏展开':'ViewFlow TV Browser — Your web, on the big screen.';document.querySelectorAll('[data-zh]').forEach(el=>{if(language==='zh')el.textContent=el.dataset.zh;else el.innerHTML=original.get(el)});document.querySelectorAll('[data-alt-zh]').forEach(el=>{if(!el.dataset.altEn)el.dataset.altEn=el.alt;el.alt=language==='zh'?el.dataset.altZh:el.dataset.altEn});$('locale').textContent=language==='zh'?'EN':'中文';$('locale').setAttribute('aria-label',language==='zh'?'Switch website to English':'切换网站为中文');$('release-state').textContent=words[language][loadFailed?'failed':'current'];document.querySelector('.build-label>span').textContent=words[language][loadFailed?'archiveLabel':'buildLabel'];const latest=currentRelease();if(latest){const fast=fastDownloadUrl(latest);renderFastDownload(latest,fast);$('latest-build').textContent=latest.build;$('latest-sha').textContent=latest.sha256;for(const [name,kind] of [['apk','apk'],['zip','zip'],['guide','notes']])$(name+'-download').href=fast?(kind==='apk'?$('fast-download').href:artifactUrl(fast,kind==='notes'?'md':kind)):route(latest.downloadId,kind)}renderSteps();renderReleases()}
 function validRelease(r){return r&&/^\d{14}$/.test(r.build)&&/^[a-f0-9]{64}$/.test(r.sha256)&&Number.isFinite(Date.parse(r.publishedAt))&&r.title&&typeof r.title.en==='string'&&r.changes&&Array.isArray(r.changes.en)&&r.changes.en.every(x=>typeof x==='string')&&(!r.changes.zh||Array.isArray(r.changes.zh)&&r.changes.zh.every(x=>typeof x==='string'))}
 $('locale').addEventListener('click',()=>{language=language==='zh'?'en':'zh';try{localStorage.setItem('viewflow-site-language',language)}catch(_){}render()});for(const value of ['tv','phone']){const tab=$('tab-'+value);tab.addEventListener('click',()=>{device=value;renderSteps()});tab.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();device=event.key==='Home'?'tv':event.key==='End'?'phone':device==='tv'?'phone':'tv';renderSteps();$('tab-'+device).focus()})}render();fetch('releases.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Release list unavailable');return r.json()}).then(data=>{if(data.schemaVersion!==1||!Array.isArray(data.releases))throw Error('Invalid release list');releases=data.releases.filter(validRelease).sort((a,b)=>b.build.localeCompare(a.build)).slice(0,12);if(!currentRelease())throw Error('No downloadable release');render()}).catch(()=>{loadFailed=true;render()});
})();
