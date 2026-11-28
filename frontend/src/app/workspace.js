import accountClient from '../features/auth/account.js';
import { createAuthActions } from '../features/auth/authActions.js';
import { renderCalendar } from '../features/schedule/Calendar.jsx';
import { createScheduleApi } from '../features/schedule/scheduleApi.js';
import { createPayrollController } from '../features/payroll/payrollController.js';
import { createPointSettings } from '../features/points/pointSettings.js';
import { createMemberAccess } from '../features/team/memberAccess.js';
import { createSupportDialog } from '../features/support/supportDialog.js';
import { E } from '../shared/dom.js';
import { iso, add, monday, esc, rub } from '../shared/format.js';
import { initializeUpdateNotice } from './updateNotice.js';

export function initializeWorkspace() {
  let token = readAppToken();
  let s = null;
  let syncBusy = false;
  let mutateBusy = false;
  let lastSyncAttempt = 0;
  const { api, requestApi } = createScheduleApi(() => token);
  const {
    applyEmailPassword, authErrorText, copyRecovery, emailReset, initAuthRecovery, isRecovering,
    login, mode, recoverPassword, showCode, showRecovery, showRecoveryPasswordForm,
    signupEmail, togglePassword,
  } = createAuthActions({ api, enter, loadPoints, appNotice });
  const {
    changePayrollMode, exportPayroll, monthlyAction, payrollFine, payrollMark,
    previewPayrollFine, renderMyPay, renderPayroll, saveAdvance, saveMonthlyFine,
  } = createPayrollController({
    state: {
      get point() { return s; },
      set point(point) { s = point; },
      get saving() { return mutateBusy; },
      set saving(saving) { mutateBusy = saving; },
    },
    api, draw, syncNow, syncLabel, syncClock, appConfirm, appNotice,
  });
  const {
    clearMemberCredentials, closeMemberCredentials, copyMemberCredentials, copySingleMemberCredential,
    disableMember, issueMember, renderMemberAccess, saveFirstPassword, setMemberRole,
  } = createMemberAccess({ getPoint: () => s, api, enter, appConfirm });
  const { closeHelp, openHelp, renderHelpTopics, reset: resetSupport, sendSupportTicket, setHelpTab } =
    createSupportDialog(() => ({ point: s, token }));
  const {
    addCreateJobRole, addJobRoleRow, createPointPayload, initializePointForm, loadPointSettings,
    renderCreateEmployeeRoles, renderEmployeeRoleMapping, savePointSettings,
  } = createPointSettings({ getPoint: () => s, mutate });
  const updateAppNow = initializeUpdateNotice();

  function readAppToken(){try{return sessionStorage.getItem('pvz2token')||''}catch{return ''}}
  function writeAppToken(value){try{if(value)sessionStorage.setItem('pvz2token',value);else sessionStorage.removeItem('pvz2token')}catch{}}
  let confirmationResolve=null,confirmationFocus=null;
  function appConfirm(message){
   if(confirmationResolve)return Promise.resolve(false);
   confirmationFocus=document.activeElement;E('previewConfirmationText').textContent=message;E('previewConfirmation').classList.remove('hide');E('previewConfirmationCancel').focus();
   return new Promise(resolve=>confirmationResolve=resolve);
  }
  function settleConfirmation(answer){
   const resolve=confirmationResolve;confirmationResolve=null;E('previewConfirmation').classList.add('hide');
   confirmationFocus?.focus?.({preventScroll:true});confirmationFocus=null;if(resolve)resolve(answer);
  }
  function appNotice(message){const box=E('previewNotice');box.textContent=message;box.hidden=false;clearTimeout(appNotice.timer);appNotice.timer=setTimeout(()=>box.hidden=true,7000)}
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&confirmationResolve){e.preventDefault();settleConfirmation(false)}});

  function enter(r){
   token=r.token||token;writeAppToken(token);E('pass').value='';
   if(r.mustChangePassword){
    s=null;
    E('pointPicker').classList.add('hide');E('auth').classList.add('hide');E('app').classList.add('hide');
    E('firstPasswordNew').value='';E('firstPasswordRepeat').value='';E('firstPasswordError').textContent='';
    E('firstPasswordEmployee').textContent=r.employee||'';
    E('firstPasswordOverlay').classList.remove('hide');E('firstPasswordNew').focus();
    return;
   }
   E('firstPasswordOverlay').classList.add('hide');
   s=normalize(r.company);E('auth').classList.add('hide');E('app').classList.remove('hide');document.body.classList.add('beta-in-app');E('week').value=monday(iso(new Date()));E('date').value=iso(new Date());E('mobileDays').dataset.week='';if(s.role==='owner'){loadPointSettings();renderMemberAccess()}E('owner').classList.add('hide');closeAssignment();draw();syncLabel('Синхронизировано · '+syncClock(),'ok')}
  function syncClock(){return new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}
  function syncLabel(message,state='ok'){
   E('syncState').textContent=message;
   E('syncDot').className='sync-dot'+(state==='ok'?'':' '+state);
  }
  async function syncNow(force=false){
   if(!s||!token||E('app').classList.contains('hide')||syncBusy||mutateBusy)return;
   if(!force&&document.hidden)return;
   if(!force&&Date.now()-lastSyncAttempt<10000)return;
   const session=token;
   syncBusy=true;lastSyncAttempt=Date.now();
   if(force)syncLabel('Проверяем изменения…','waiting');
   try{
    const response=await api('load');
    if(session!==token||!s||E('app').classList.contains('hide')||mutateBusy)return;
    const latest=normalize(response.company);
    if(Number(latest.version)>Number(s.version)){
     s=latest;draw();
     syncLabel('Обновлено с другого устройства · '+syncClock(),'ok');
     if(!E('assignmentOverlay').classList.contains('hide'))E('status').textContent='График обновился. Проверьте выбранное место перед назначением.';
    }else syncLabel('Синхронизировано · '+syncClock(),'ok');
   }catch(e){
    if(session===token&&s)syncLabel('Не удалось обновить · '+String(e.message||'Проверьте соединение'),'error');
   }finally{syncBusy=false}
  }
  async function reload(){return syncNow(true)}
  setInterval(()=>{if(s&&token&&!document.hidden)syncNow(false)},20000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncNow(false)});
  window.addEventListener('focus',()=>syncNow(false));
  window.addEventListener('online',()=>syncNow(true));
  function normalize(v){return {...v,schedule:Array.isArray(v.schedule)?v.schedule:[],payments:v.payments&&typeof v.payments==='object'?v.payments:{},jobRoles:Array.isArray(v.jobRoles)?v.jobRoles:[],employeeRoles:v.employeeRoles&&typeof v.employeeRoles==='object'?v.employeeRoles:{}}}
  function moveWeek(n){E('week').value=add(monday(E('week').value||iso(new Date())),7*n);draw()}
  function currentWeek(){E('week').value=monday(iso(new Date()));draw()}
  function toggleSettings(){const el=E('owner');el.classList.toggle('hide');if(!el.classList.contains('hide')){loadPointSettings();renderMemberAccess();el.scrollIntoView({behavior:'smooth',block:'start'})}}
  function navTo(id){
   if(id==='owner'||id==='editNames'){
    if(!s||s.role!=='owner')return;
    if(E('owner').classList.contains('hide')){loadPointSettings();E('owner').classList.remove('hide');renderMemberAccess()}
    const dest=id==='editNames'?E('editNames'):E('owner');
    dest.scrollIntoView({behavior:'smooth',block:'start'});
    return;
   }
   const el=E(id);
   if(el&&!el.classList.contains('hide'))el.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function mobileJump(id){if(id==='owner'&&E('owner').classList.contains('hide'))toggleSettings();else if(E(id)&&!E(id).classList.contains('hide'))E(id).scrollIntoView({behavior:'smooth',block:'start'})}

  function rememberedEmployeeRole(name){
   const roles=Array.isArray(s?.jobRoles)?s.jobRoles:[];
   const valid=new Set(roles.map(x=>x.id));
   const mapped=s?.employeeRoles?.[name]||'';
   if(valid.has(mapped))return mapped;
   const history=(s?.schedule||[]).filter(x=>x.employee===name&&valid.has(x.jobRoleId)).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
   const last=history[0]?.jobRoleId||'';
   if(valid.has(last))return last;
   return roles.length===1?roles[0].id:'';
  }
  function renderRoleSelect(reset=false){
   if(!s)return;
   const sel=E('jobRole'),roles=s.jobRoles||[];
   const who=s.employees[Number(E('employee').value)]||s.employees[0]||'';
   const mapped=rememberedEmployeeRole(who);
   const old=sel.value;
   const changed=reset||sel.dataset.employee!==who||sel.dataset.mapped!==mapped;
   const allowed=s.role==='owner'?roles:roles.filter(r=>r.id===mapped);
   if(!roles.length){
    sel.innerHTML='<option value="">Должности ещё не добавлены</option>';
    sel.disabled=true;sel.dataset.employee=who;sel.dataset.mapped='';
    showRoleRate(reset);return;
   }
   sel.disabled=allowed.length===0;
   sel.innerHTML='<option value="">Выберите должность</option>'+allowed.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+'</option>').join('');
   const wanted=changed?mapped:old;
   sel.value=allowed.some(r=>r.id===wanted)?wanted:'';
   sel.dataset.employee=who;
   sel.dataset.mapped=mapped;
   showRoleRate(reset);
  }
  function showRoleRate(clearError=true){
   if(!s)return;
   const r=(s.jobRoles||[]).find(x=>x.id===E('jobRole').value);
   if(clearError)E('assignmentError').textContent='';
   E('roleRatePreview').textContent=r?(s.role==='owner'?'Ставки должности: '+rub(r.shift)+' за смену, '+rub(r.half??r.shift/2)+' за полсмены или '+rub(r.hour)+' за час.':'Должность: '+r.name):((s.jobRoles||[]).length?'Выберите должность.':'Владелец ещё не добавил должности. Для старых точек пока действует общая ставка.');
  }

  let lastAssignmentTrigger=null;
  function closeAssignment(){
   const overlay=E('assignmentOverlay');
   if(!overlay)return;
   overlay.classList.add('hide');
   document.body.classList.remove('assignment-open');
   if(lastAssignmentTrigger&&lastAssignmentTrigger.isConnected)lastAssignmentTrigger.focus({preventScroll:true});
   lastAssignmentTrigger=null;
  }
  function chooseShift(date,position){
   if(!s||!['owner','admin'].includes(s.role))return;
   lastAssignmentTrigger=document.activeElement;
   E('date').value=date;
   E('position').value=String(position);
   E('assignmentError').textContent='';
   E('start').value=s.config.opens;
   E('end').value=s.config.closes;
   renderRoleSelect(true);
   E('assignmentOverlay').classList.remove('hide');
   document.body.classList.add('assignment-open');
   requestAnimationFrame(()=>E('employee').focus({preventScroll:true}));
  }
  document.addEventListener('keydown',event=>{
   const overlay=E('assignmentOverlay');
   if(!overlay||overlay.classList.contains('hide'))return;
   if(event.key==='Escape'){event.preventDefault();closeAssignment();return}
   if(event.key!=='Tab')return;
   const controls=[...E('assignment').querySelectorAll('button,input,select,textarea,[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);
   if(!controls.length)return;
   if(event.shiftKey&&document.activeElement===controls[0]){event.preventDefault();controls[controls.length-1].focus()}
   else if(!event.shiftKey&&document.activeElement===controls[controls.length-1]){event.preventDefault();controls[0].focus()}
  });

  function draw(){
   if(!s)return;
   const all=Array.isArray(s.schedule)?s.schedule:[];
   const today=iso(new Date());
   const from=monday(E('week').value||today),to=add(from,6);E('week').value=from;
   const workdays=Array.from({length:7},(_,i)=>({date:add(from,i),dow:i,open:s.config.days.includes(i)}));
   const active=workdays.filter(x=>x.open),assigned=all.filter(x=>x.date>=from&&x.date<=to),free=Math.max(0,active.length*s.config.positions-assigned.length);
   const owed=assigned.reduce((a,x)=>a+Number(x.pay||0),0);
   const fmt=v=>new Date(v+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
   E('company').textContent=s.name;
   E('summary').textContent='ID '+(s.publicCode||s.code)+' · '+s.employees.length+' сотрудников · '+s.config.positions+' мест в смене · '+s.config.opens+'–'+s.config.closes;
   E('period').textContent=fmt(from)+' — '+fmt(to)+' · '+assigned.length+' назначений';
   E('sidebarCompany').textContent=s.name;
   E('sidePoints').classList.toggle('hide',E('backPoints').classList.contains('hide')||s.role!=='owner');
   document.querySelectorAll('.owner-only').forEach(el=>el.classList.toggle('hide',s.role!=='owner'));
   E('quickOwed').textContent=rub(owed);
   E('quickSlots').textContent=free+' свободных мест на неделю';
   E('settingsBtn').classList.toggle('hide',s.role!=='owner');
   E('paySection').classList.toggle('hide',s.role!=='owner');
   E('myPaySection').classList.toggle('hide',s.role==='owner');
   E('mobileNav').classList.remove('hide');
   document.body.classList.add('has-mobile-help-nav');
   E('mobileNav').querySelectorAll('button').forEach((el,i)=>{if(i===1)el.classList.remove('hide');if(i===2)el.classList.toggle('hide',s.role!=='owner')});
   if(s.role!=='owner')E('owner').classList.add('hide');
   const existingEmp=E('employee').value,existingPos=E('position').value;
   E('employee').innerHTML=s.employees.map((x,i)=>'<option value="'+i+'">'+esc(x)+'</option>').join('');
   E('position').innerHTML=Array.from({length:s.config.positions},(_,i)=>'<option value="'+i+'">Место '+(i+1)+'</option>').join('');
   if(existingEmp&&E('employee').querySelector('option[value="'+existingEmp+'"]'))E('employee').value=existingEmp;
   renderRoleSelect();
   if(existingPos&&E('position').querySelector('option[value="'+existingPos+'"]'))E('position').value=existingPos;
   if(!E('start').value)E('start').value=s.config.opens;
   if(!E('end').value)E('end').value=s.config.closes;
   E('metrics').innerHTML=
    '<div class="metric featured"><span class="metric-label">Назначено смен</span><strong>'+assigned.length+'</strong><small>На выбранной неделе</small></div>'+
    '<div class="metric"><span class="metric-label">Свободных мест</span><strong>'+free+'</strong><small>Готовы к назначению</small></div>'+
    (s.role==='owner'?'<div class="metric"><span class="metric-label">Начислено за неделю</span><strong>'+rub(owed)+'</strong><small>По запланированным сменам</small></div>':'<div class="metric"><span class="metric-label">Рабочих дней</span><strong>'+active.length+'</strong><small>На выбранной неделе</small></div>')+
    '<div class="metric"><span class="metric-label">Сотрудников</span><strong>'+s.employees.length+'</strong><small>В команде</small></div>';
   renderCalendar({ workdays, all, today, from, settings: s, formatDate: fmt, formatMoney: rub, chooseShift, removeShift });
   if(s.role==='owner')renderPayroll();else renderMyPay();
  }
  async function mutate(action,p){
   if(!s||mutateBusy){if(action==='remove')appNotice('График обновляется или другое изменение ещё сохраняется. Повторите действие.');return}
   mutateBusy=true;let needSync=false,assignmentMessage='';
   if(action==='remove')appNotice('Снимаем смену, проверяем сохранение…');
   const session=token;
   try{
    const r=await api(action,{...p,expectedVersion:s.version});
    if(session!==token||!s)return;
    if(Number(r.company.version)>=Number(s.version))s=normalize(r.company);
    draw();syncLabel('Сохранено и синхронизировано · '+syncClock(),'ok');
    E('status').textContent='Сохранено. Остальные устройства увидят изменение автоматически.';
    if(action==='assign'){E('assignmentError').textContent='';closeAssignment()}
    if(action==='remove')appNotice('Смена снята. Изменение сохранено в графике.');
    if(action==='settings'){E('owner').classList.add('hide');renderMemberAccess()}
   }catch(e){
    if(session!==token)return;
    const message=String(e.message||'Ошибка сохранения');
    needSync=/изменил|изменился|изменены|занято|назначен|Обновите страницу|не найдена/i.test(message);
    E('status').textContent='Не сохранено: '+message+(needSync?' Загружаем свежий график.':'');
    if(action==='remove')appNotice('Не удалось снять смену: '+message+(needSync?' График обновляется, повторите действие.':''));
    if(action==='assign'){assignmentMessage=message;showAssignmentError(message)}
   }finally{
    mutateBusy=false;
    if(needSync&&session===token)await syncNow(true);
    if(assignmentMessage&&session===token&&!E('assignmentOverlay').classList.contains('hide'))showAssignmentError(assignmentMessage);
   }
  }
  function showAssignmentError(message){
   const output=E('assignmentError');output.textContent=message;
   output.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  async function saveAssignment(){
   const button=E('assignmentSave');
   if(button.disabled)return;
   if(!s||!token){showAssignmentError('Сеанс завершён. Войдите снова.');return}
   if(!['owner','admin'].includes(s.role)){showAssignmentError('Назначать смены может владелец или администратор.');return}
   if(mutateBusy){showAssignmentError('Сохраняется другое изменение. Дождитесь завершения и нажмите ещё раз.');return}
   const role=E('jobRole').value,employeeIndex=Number(E('employee').value),position=Number(E('position').value);
   const date=E('date').value,start=E('start').value,end=E('end').value,kind=E('kind').value;
   if(!date||!start||!end||!Number.isInteger(employeeIndex)||!s.employees[employeeIndex]||!Number.isInteger(position)||position<0||position>=s.config.positions){showAssignmentError('Укажите дату, место, сотрудника и время смены.');return}
   if(start>=end||start<s.config.opens||end>s.config.closes){showAssignmentError('Время смены должно быть в пределах '+s.config.opens+'–'+s.config.closes+', окончание — позже начала.');return}
   if(s.jobRoles.length&&!role){
    const who=s.employees[employeeIndex];
    showAssignmentError(s.role==='admin'?'Не определена должность для «'+who+'». Владелец должен назначить сотруднику должность в настройках точки.':'Выберите должность для сотрудника');
    return;
   }
   E('assignmentError').textContent='Сохраняем назначение…';
   button.disabled=true;button.textContent='Сохраняем…';
   try{await mutate('assign',{date,position,employeeIndex,kind,start,end,jobRoleId:role})}
   finally{button.disabled=false;button.textContent='Сохранить назначение'}
  }
  async function removeShift(id){
   if(!s||!token){appNotice('Сеанс завершён. Войдите снова, чтобы изменить смену.');return}
   if(!['owner','admin'].includes(s.role)){appNotice('Снимать смены могут владелец и администратор точки.');return}
   if(mutateBusy){appNotice('Другое изменение ещё сохраняется. Повторите действие после завершения.');return}
   const shift=(s.schedule||[]).find(x=>x.id===id);
   if(!shift){appNotice('Смена уже изменена на другом устройстве. Обновляем график.');await syncNow(true);return}
   try{
    const agreed=await appConfirm('Снять '+shift.employee+' со смены '+shift.date+' ('+shift.start+'–'+shift.end+')?');
    if(!agreed)return;
    if(mutateBusy){appNotice('Другое изменение ещё сохраняется. Повторите действие после завершения.');return}
    await mutate('remove',{id});
   }catch(e){appNotice('Не удалось снять смену: '+String(e?.message||'неизвестная ошибка'))}
  }
  function paid(n){mutate('paid',{week:monday(E('week').value),employee:decodeURIComponent(n)})}
  function logout(){resetSupport();settleConfirmation(false);clearMemberCredentials();E('pointPicker').classList.add('hide');E('firstPasswordOverlay').classList.add('hide');E('firstPasswordNew').value='';E('firstPasswordRepeat').value='';closeAssignment();let old=token;token='';writeAppToken('');s=null;E('app').classList.add('hide');document.body.classList.remove('beta-in-app','has-mobile-help-nav');E('auth').classList.remove('hide');mode(true);if(old)requestApi('logout',{},old).catch(()=>{})}
  async function changePasswords(){
   if(!s||s.role!=='owner')return;
   const password=E('newOwnerPassword').value;
   if(password.length<10){E('securityStatus').textContent='Пароль должен содержать минимум 10 символов.';return}
   try{
    const {error}=await accountClient.auth.updateUser({password});
    if(error)throw error;
    E('newOwnerPassword').value='';
    E('securityStatus').textContent='Пароль email-аккаунта владельца обновлён.';
   }catch(e){E('securityStatus').textContent='Не удалось обновить пароль: '+authErrorText(e)}
  }
  async function rotateRecovery(){if(!await appConfirm('Создать новый резервный код? Предыдущий перестанет работать.'))return;try{const r=await api('security',{rotateRecovery:true,expectedVersion:s.version});s=normalize(r.company);showCode('ownerRecoveryResult',r.recoveryCode);E('securityStatus').textContent='Резервный код обновлён. Сохраните его в надёжном месте.'}catch(e){E('securityStatus').textContent=e.message}}

  let addingPoint=false;
  async function loadPoints(){resetSupport();try{const q=await api('emailPoints');E('auth').classList.add('hide');E('app').classList.add('hide');E('pointPicker').classList.remove('hide');document.body.classList.remove('beta-in-app');E('pointsList').innerHTML=q.points.map(p=>'<button data-schedule-click="enterPoint" data-point="'+esc(p.id)+'">'+esc(p.name)+' · ID '+esc(p.public_code||p.code)+'</button>').join('')||'<p class="muted">Пока нет точек. Создайте первую.</p>'}catch(e){appNotice(e.message)}}
  async function enterPoint(id){try{const q=await api('emailEnter',{pointId:id});enter(q);E('pointPicker').classList.add('hide');E('backPoints').classList.remove('hide')}catch(e){appNotice(e.message)}}
  function showPointSetup(){addingPoint=true;E('pointPicker').classList.add('hide');E('auth').classList.remove('hide');E('authTabs').classList.add('hide');E('emailSignup').classList.add('hide');E('reg').classList.remove('hide');E('signin').classList.add('hide')}
  async function accountLogout(){resetSupport();settleConfirmation(false);clearMemberCredentials();E('firstPasswordOverlay').classList.add('hide');E('firstPasswordNew').value='';E('firstPasswordRepeat').value='';if(accountClient)await accountClient.auth.signOut();token='';s=null;writeAppToken('');E('pointPicker').classList.add('hide');E('app').classList.add('hide');document.body.classList.remove('beta-in-app','has-mobile-help-nav');E('auth').classList.remove('hide');addingPoint=false;mode(true)}
  async function register(){try{const q=await api('emailCreate',createPointPayload());addingPoint=false;await enterPoint(q.point.id)}catch(e){E('error').textContent=e.message}}
  E('employee').addEventListener('change',()=>renderRoleSelect(true));E('kind').addEventListener('change',showRoleRate);
  initAuthRecovery();
  const staffLoginLink=new URLSearchParams(location.search).get('role')==='staff';
  if(staffLoginLink){const params=new URLSearchParams(location.search);E('role').value='staff';E('signinCode').value=(params.get('point')||'').slice(0,32);E('memberLoginName').value=(params.get('login')||'').slice(0,40)}
  initializePointForm();
  mode(true);E('role').onchange=()=>mode(true);
  async function restoreAppSession(){
   if(!token)return false;
   try{enter(await api('load'));return true}catch(e){
    if(e.code==='PASSWORD_CHANGE_REQUIRED'){enter({mustChangePassword:true,employee:e.employee});return true}
    if(e.status===401||e.status===403){writeAppToken('');token=''}else{E('error').textContent=e.message;return true}
    return false;
   }
  }
  if(accountClient)accountClient.auth.getSession().then(async({data,error})=>{
   if(isRecovering())return showRecoveryPasswordForm();
   if(await restoreAppSession())return;
   if(error){E('error').textContent=authErrorText(error);return}
   if(data.session&&!staffLoginLink){loadPoints();return}
  });else restoreAppSession();

  function mobileJumpPayment() {
    mobileJump(s?.role === 'owner' ? 'paySection' : 'myPaySection');
  }

  E('week').addEventListener('change', draw);
  E('payrollMonth').addEventListener('change', renderPayroll);

  const clicks = {
    monthlyAction: control => monthlyAction(control.dataset.operation, control.dataset.employee),
    payrollMark: control => payrollMark(control.dataset.operation, control.dataset.employee),
    copyRecovery: control => copyRecovery(control.dataset.code),
    enterPoint: control => enterPoint(control.dataset.point),
    issueMember,
    setMemberRole,
    disableMember,
  };
  const changes = { saveMonthlyFine, saveAdvance, payrollFine };
  const root = document.getElementById('root');
  root.addEventListener('click', event => {
    const control = event.target.closest('[data-schedule-click]');
    if (control && Object.hasOwn(clicks, control.dataset.scheduleClick)) {
      clicks[control.dataset.scheduleClick](control);
    }
  });
  root.addEventListener('change', event => {
    const control = event.target;
    if (Object.hasOwn(changes, control.dataset.scheduleChange)) {
      changes[control.dataset.scheduleChange](control);
    }
  });
  root.addEventListener('input', event => {
    if (event.target.dataset.scheduleInput === 'previewPayrollFine') previewPayrollFine(event.target);
  });

  return {
    accountLogout, addCreateJobRole, addJobRoleRow, applyEmailPassword, changePasswords,
    changePayrollMode, closeAssignment, closeHelp, closeMemberCredentials, copyMemberCredentials,
    copySingleMemberCredential, currentWeek, emailReset, exportPayroll, loadPoints,
    login, logout, mobileJump, mobileJumpPayment, mode,
    moveWeek, navTo, openHelp, recoverPassword, register,
    renderCreateEmployeeRoles, renderEmployeeRoleMapping, renderHelpTopics, renderPayroll, rotateRecovery,
    saveAssignment, saveFirstPassword, savePointSettings, sendSupportTicket, setHelpTab,
    settleConfirmation, showPointSetup, showRecovery, showRoleRate, signupEmail,
    syncNow, togglePassword, toggleSettings, updateAppNow,
  };
}
