import client from '../auth/account.js';
import { mount as mountSupport } from '../support/support.js';

export function initializeServiceAdmin() {
  const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=v=>v?new Date(v).toLocaleString('ru-RU',{timeZone:'Asia/Yekaterinburg',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'Нет данных';
  const attemptDate = new Intl.DateTimeFormat('ru-RU', {
    timeZone:'Asia/Yekaterinburg', day:'2-digit', month:'2-digit',
    hour:'2-digit', minute:'2-digit', second:'2-digit',
  });
  const loginKinds = { owner:'Владелец', member:'Сотрудник' };
  const loginOutcomes = { success:'Успешный вход', rejected:'Вход отклонён', rate_limited:'Превышен лимит', error:'Ошибка сервера' };
  let data=null,busy=false,requestVersion=0;
  $('month').value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Yekaterinburg',year:'numeric',month:'2-digit'}).format(new Date());
  let supportInbox=null;
  function clearDashboard(){supportInbox?.reset();requestVersion++;data=null;$('dashboard').classList.add('hidden');for(const id of ['metrics','chart','points','insight','loginAttempts'])$(id).replaceChildren()}
  function showLogin() {
    clearDashboard();
    $('loginPanel').classList.remove('hidden');
    $('status').textContent = '';
  }
  async function load() {
    if (busy) return;
    busy = true;
    const version = ++requestVersion;
    $('refresh').disabled = $('month').disabled = $('export').disabled = true;
    $('status').textContent = 'Загружаем статистику…';
    try {
      const auth = await client.adminAccess();
      if (version !== requestVersion) return;
      if (auth.error) throw auth.error;
      if (auth.data !== true) { showLogin(); return; }
      $('loginPanel').classList.add('hidden');
      const month = $('month').value;
      if (!/^\d{4}-\d{2}$/.test(month)) throw Error('Выберите месяц');
      const response = await client.adminDashboard(month);
      if (version !== requestVersion) return;
      if (response.error) throw response.error;
      data = response.data;
      render();
      renderLoginAttempts(data.login_attempts ?? []);
      $('dashboard').classList.remove('hidden');
      $('status').textContent = '';
      await supportInbox?.load();
    } catch (error) {
      if (version !== requestVersion) return;
      showLogin();
      $('status').textContent = error.status === 403 ? 'Сеанс завершён. Войдите снова.' : 'Не удалось загрузить статистику. ' + error.message;
      $('status').classList.add('error');
    } finally {
      busy = false;
      $('refresh').disabled = $('month').disabled = false;
      $('export').disabled = !data;
    }
  }
  function render(){const points=data.points,total=k=>points.reduce((n,p)=>n+Number(p[k]||0),0);$('status').classList.remove('error');
  const metrics=[['Аккаунты в сервисе',data.accounts,'Владельцы и участники'],['Аккаунты владельцев',data.owners,'Неподтверждённых: '+data.unconfirmed],['Точки',points.length],['Сотрудники',total('employees'),'Записи в командах всех точек'],['Личные доступы',total('member_accounts'),'Из них администраторов: '+total('admins')],['Новые аккаунты',data.new_accounts,'За выбранный месяц']];
  $('metrics').innerHTML=metrics.map(([label,value,note],i)=>'<div class="metric '+(!i?'accent':'')+'"><span>'+esc(label)+'</span><b>'+esc(value)+'</b>'+(note?'<small>'+esc(note)+'</small>':'')+'</div>').join('');
  $('insight').textContent='Сотрудников без действующего личного доступа: '+Math.max(0,total('employees')-total('member_accounts'))+'.';
  $('updated').textContent='Обновлено '+date(data.updated_at);const max=Math.max(1,...data.registrations.map(x=>x.count));
  $('chart').setAttribute('aria-label','Регистрации по дням: '+data.registrations.map(x=>x.day+': '+x.count).join(', '));
  $('chart').innerHTML=data.registrations.map(x=>'<div class="bar" title="'+esc(x.day+': '+x.count)+'"><span>'+(x.count||'')+'</span><i style="height:'+Math.max(3,x.count/max*95)+'px"></i><small>'+Number(x.day.slice(-2))+'</small></div>').join('');renderPoints()}
  function filtered(){const q=$('search').value.trim().toLocaleLowerCase('ru');return (data?.points||[]).filter(p=>(p.name+' '+p.public_code).toLocaleLowerCase('ru').includes(q))}
  function renderPoints(){
    const points = filtered();
    $('pointCount').textContent = 'Показано ' + points.length + ' из ' + data.points.length;
    $('points').innerHTML = points.map(p =>
      '<tr><td><b>' + esc(p.name) + '</b><small>ID ' + esc(p.public_code || '—') + '</small></td>' +
      '<td>' + p.employees + '</td><td>' + p.member_accounts + '<small>Администраторов: ' +
      p.admins + '</small></td></tr>'
    ).join('') || '<tr><td colspan="3">Точки не найдены</td></tr>';
  }
  function renderLoginAttempts(attempts) {
    $('loginAttempts').innerHTML = attempts.map(entry =>
      '<tr><td>' + esc(attemptDate.format(new Date(entry.createdAt))) +
      '</td><td>' + esc(loginKinds[entry.loginKind]) +
      '</td><td>' + esc(entry.identifier || '—') +
      '</td><td>' + esc(entry.pointCode || '—') +
      '</td><td>' + esc(entry.ipAddress) +
      '</td><td>' + esc(loginOutcomes[entry.outcome]) + '</td></tr>'
    ).join('') || '<tr><td colspan="6">Попыток входа пока нет.</td></tr>';
  }
  $('refresh').onclick=load;$('month').onchange=load;$('search').oninput=()=>data&&renderPoints();
  $('export').onclick=()=>{if(!data)return;const rows=[['Точка','ID','Сотрудники','Личные доступы','Администраторы'],...filtered().map(p=>[p.name,p.public_code,p.employees,p.member_accounts,p.admins])];const csv='\ufeff'+rows.map(row=>row.map(v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"').join(';')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='По_графику_сводка_'+data.month+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  $('loginForm').onsubmit = async event => {
    event.preventDefault();
    $('loginBtn').disabled = true;
    $('loginError').textContent = '';
    try {
      const result = await client.signInServiceAdmin($('adminLogin').value, $('password').value);
      if (result.error) throw result.error;
      $('password').value = '';
      await load();
    } catch (error) {
      $('loginError').textContent = error.message;
    } finally {
      $('loginBtn').disabled = false;
    }
  };
  $('adminLogout').onclick = async () => {
    $('adminLogout').disabled = true;
    try {
      const result = await client.signOutServiceAdmin();
      if (result.error) throw result.error;
      showLogin();
    } catch (error) {
      $('status').textContent = error.message;
    } finally {
      $('adminLogout').disabled = false;
    }
  };
  supportInbox = mountSupport({root: $('supportInbox'), admin: true, context: async () => {
    const { data: allowed, error } = await client.adminAccess();
    if (error) throw error;
    if (allowed !== true) {
      showLogin();
      throw Error('Войдите в панель сервиса.');
    }
    return { scope: 'service-admin' };
  }});
  load();
}
