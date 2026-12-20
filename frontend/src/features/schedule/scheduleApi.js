const API = '/api/schedule';

export function createScheduleApi(getPointId) {
  function requestApi(action,p,signal){
   const pointId=action==='memberLogin' ? null : getPointId();
   return fetch(API,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',signal,
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,...(pointId?{pointId}:{}),...p})});
  }
  function apiConnectionError(action,timedOut){
   const signingIn=['memberLogin','emailPoints','emailEnter'].includes(action);
   if(signingIn)return timedOut?'Не удалось дождаться ответа при входе. Повторите вход. Если ошибка повторится, откройте сайт в Chrome или Safari либо переключитесь между Wi-Fi и мобильным интернетом.':'Не удалось связаться с сервером входа. Проверьте интернет; попробуйте Chrome или Safari либо другую сеть.';
   if(action==='load')return timedOut?'Не удалось загрузить график вовремя. Нажмите «Обновить» и повторите загрузку.':'Нет связи с сервером. Проверьте интернет и обновите график.';
   return timedOut?'Сервер не ответил вовремя. Нажмите «Обновить» и проверьте график перед повторным сохранением.':'Нет связи с сервером. Проверьте интернет и повторите действие.';
  }
  async function api(action,p={}){
   const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
   try{
    let r;
    try{r=await requestApi(action,p,controller.signal)}
    catch{throw Error(apiConnectionError(action,controller.signal.aborted))}
    const v=await r.json().catch(()=>{if(controller.signal.aborted)throw Error(apiConnectionError(action,true));return null});
    if(!r.ok){const e=Error(v?.error||'Сервер временно недоступен ('+r.status+'). Повторите позже.');e.status=r.status;e.code=v?.code;e.employee=v?.employee;throw e}
    if(!v||typeof v!=='object')throw Error('Сервер вернул неполный ответ. Повторите действие.');
    return v;
   }finally{clearTimeout(timeout)}
  }

  return { api };
}
