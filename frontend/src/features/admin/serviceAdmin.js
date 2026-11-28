import client from '../auth/account.js';
import { mount as mountSupport } from '../support/support.js';

export function initializeServiceAdmin() {
  const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=v=>v?new Date(v).toLocaleString('ru-RU',{timeZone:'Asia/Yekaterinburg',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'Нет данных';
  let data=null,busy=false,requestVersion=0;
  $('month').value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Yekaterinburg',year:'numeric',month:'2-digit'}).format(new Date());
  let supportInbox=null;
  function clearDashboard(){supportInbox?.reset();requestVersion++;data=null;$('dashboard').classList.add('hidden');for(const id of ['metrics','chart','points','insight'])$(id).replaceChildren()}
  async function load(){if(busy)return;busy=true;const version=++requestVersion;$('refresh').disabled=true;$('month').disabled=true;$('export').disabled=true;$('status').textContent='Загружаем статистику…';
  try{if(!client)throw Error('Не загрузился модуль авторизации. Обновите страницу.');const {data:{session},error:authError}=await client.auth.getSession();if(authError)throw authError;if(!session){clearDashboard();$('loginPanel').classList.remove('hidden');$('status').textContent='';return}
  $('loginPanel').classList.add('hidden');const month=$('month').value;if(!/^\d{4}-\d{2}$/.test(month))throw Error('Выберите месяц');
  const response=await client.adminDashboard(month);if(response.error)throw response.error;if(version!==requestVersion)return;data=response.data;render();$('dashboard').classList.remove('hidden');$('status').textContent='';await supportInbox?.load();
  }catch(e){clearDashboard();$('status').textContent=e.code==='42501'?'Этому аккаунту недоступна панель сервиса. Войдите в приложение под аккаунтом владельца сервиса.':('Не удалось загрузить статистику: '+e.message);$('status').classList.add('error')}
  finally{busy=false;$('refresh').disabled=false;$('month').disabled=false;$('export').disabled=!data}}
  function render(){const points=data.points,total=k=>points.reduce((n,p)=>n+Number(p[k]||0),0);$('status').classList.remove('error');
  const metrics=[['Аккаунты в сервисе',data.owners+total('member_accounts'),'Владельцы + действующие личные доступы'],['Аккаунты владельцев',data.owners,'Неподтверждённых: '+data.unconfirmed],['Точки',points.length,'С входами за 7 дней: '+data.active_points_7d],['Сотрудники',total('employees'),'Записи в командах всех точек'],['Личные доступы',total('member_accounts'),'Из них администраторов: '+total('admins')],['Новые аккаунты',data.new_accounts,'За выбранный месяц']];
  $('metrics').innerHTML=metrics.map(([label,value,note],i)=>'<div class="metric '+(!i?'accent':'')+'"><span>'+esc(label)+'</span><b>'+esc(value)+'</b><small>'+esc(note)+'</small></div>').join('');
  $('insight').textContent='Сотрудников без действующего личного доступа: '+Math.max(0,total('employees')-total('member_accounts'))+'.';
  $('updated').textContent='Обновлено '+date(data.updated_at);const max=Math.max(1,...data.registrations.map(x=>x.count));
  $('chart').setAttribute('aria-label','Регистрации по дням: '+data.registrations.map(x=>x.day+': '+x.count).join(', '));
  $('chart').innerHTML=data.registrations.map(x=>'<div class="bar" title="'+esc(x.day+': '+x.count)+'"><span>'+(x.count||'')+'</span><i style="height:'+Math.max(3,x.count/max*95)+'px"></i><small>'+Number(x.day.slice(-2))+'</small></div>').join('');renderPoints()}
  function filtered(){const q=$('search').value.trim().toLocaleLowerCase('ru');return (data?.points||[]).filter(p=>(p.name+' '+p.public_code).toLocaleLowerCase('ru').includes(q))}
  function renderPoints(){$('pointCount').textContent='Показано '+filtered().length+' из '+data.points.length;$('points').innerHTML=filtered().map(p=>{const active=p.last_login&&Date.parse(data.updated_at)-Date.parse(p.last_login)<7*86400000;return '<tr><td><b>'+esc(p.name)+'</b><small>ID '+esc(p.public_code||'—')+'</small></td><td>'+p.employees+'</td><td>'+p.member_accounts+'<small>Администраторов: '+p.admins+'</small></td><td>'+date(p.last_login)+'<small><span class="pill '+(active?'':'quiet')+'">'+(active?'Вход за 7 дней':'Нет недавнего входа')+'</span></small></td></tr>'}).join('')||'<tr><td colspan="4">Точки не найдены</td></tr>'}
  $('refresh').onclick=load;$('month').onchange=load;$('search').oninput=()=>data&&renderPoints();
  $('export').onclick=()=>{if(!data)return;const rows=[['Точка','ID','Сотрудники','Личные доступы','Администраторы','Последний вход'],...filtered().map(p=>[p.name,p.public_code,p.employees,p.member_accounts,p.admins,p.last_login||''])];const csv='\ufeff'+rows.map(row=>row.map(v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"').join(';')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='По_графику_сводка_'+data.month+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  $('loginForm').onsubmit=async e=>{e.preventDefault();$('loginBtn').disabled=true;$('loginError').textContent='';try{if(!client)throw Error('Не загрузился модуль авторизации');const {error}=await client.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)throw error;$('password').value='';await load()}catch(e){$('loginError').textContent='Не удалось войти. Проверьте email и пароль.'}finally{$('loginBtn').disabled=false}};
  client?.auth.onAuthStateChange(event=>{if(event==='SIGNED_IN'){clearDashboard();setTimeout(load,0)}if(event==='SIGNED_OUT'){clearDashboard();$('loginPanel').classList.remove('hidden');$('status').textContent='Войдите снова.'}});
  supportInbox=mountSupport({root:$('supportInbox'),admin:true,context:async()=>{const {data:{session}}=await client.auth.getSession();if(!session)throw Error('Войдите в панель сервиса.');return {scope:session.user.id}},active:()=>!$('dashboard').classList.contains('hidden')});
  load();
}
