export function initializeUpdateNotice() {
  const CURRENT_BUILD='2026-10-21-admin-remove-feedback-1';
  let lastUpdateCheck=0;
  async function checkAppUpdate(force=false){
   if(!force&&Date.now()-lastUpdateCheck<30000)return;
   lastUpdateCheck=Date.now();
   const notice=document.getElementById('updateNotice');
   if(!notice)return;
   try{
    const url=new URL('/app-version.json',location.origin);
    url.searchParams.set('check',String(Date.now()));
    const response=await fetch(url.toString(),{cache:'no-store'});
    if(!response.ok)return;
    const data=await response.json();
    notice.hidden=!(typeof data.build==='string'&&data.build!==CURRENT_BUILD);
   }catch(error){notice.hidden=true}
  }
  function updateAppNow(){
   const notice=document.getElementById('updateNotice');
   if(notice)notice.hidden=true;
   const url=new URL(location.href);
   url.searchParams.set('updated',String(Date.now()));
   location.replace(url.toString());
  }
  window.addEventListener('pageshow',()=>checkAppUpdate(true));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkAppUpdate()});

  return updateAppNow;
}
