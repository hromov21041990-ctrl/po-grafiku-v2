import accountClient from '../features/auth/account.js';
import { createAuthActions } from '../features/auth/authActions.js';
import { renderCalendar } from '../features/schedule/Calendar.jsx';
import { hoursForDate } from '../features/schedule/workHours.js';
import { createScheduleApi } from '../features/schedule/scheduleApi.js';
import { createPayrollController } from '../features/payroll/payrollController.js';
import { createPointSettings } from '../features/points/pointSettings.js';
import { renderOwnerPoints, renderPoints } from '../features/points/pointPicker.js';
import { createPointMemberships } from '../features/team/pointMemberships.js';
import { createMemberAccess } from '../features/team/memberAccess.js';
import { createSupportDialog } from '../features/support/supportDialog.js';
import { E } from '../shared/dom.js';
import { iso, add, monday, esc, rub } from '../shared/format.js';
import { validateNewPassword } from '../shared/password.js';
import { initializeUpdateNotice } from './updateNotice.js';
import { readRoute, sectionPath, writeRoute } from './routes.js';

export function initializeWorkspace() {
  let selectedPointId = readPointId();
  let pointRevision = 0;
  let s = null;
  let syncBusy = false;
  let mutateBusy = false;
  let lastSyncAttempt = 0;
  let canCreatePoints = false;
  let ownerPoints = [];
  const { api } = createScheduleApi(() => selectedPointId);
  const {
    applyEmailPassword, authErrorText, copyRecovery, emailReset, initAuthRecovery, isRecovering,
    login, mode, recoverPassword, showCode, showRecovery, showRecoveryPasswordForm,
    signInAfterSignup, signupEmail,
  } = createAuthActions({ api, enter, loadPoints, appNotice });
  const {
    createCalculation, renderMyPay, renderPayroll,
  } = createPayrollController({
    state: {
      get point() { return s; },
      set point(point) { s = point; },
      get pointRevision() { return pointRevision; },
      get saving() { return mutateBusy; },
      set saving(saving) { mutateBusy = saving; },
    },
    api, syncNow, syncLabel, syncClock, appConfirm,
  });
  const { renderMemberAccess, resetMemberAccess } = createMemberAccess(canManageEmployees);
  const { openPointMemberships, closePointMemberships, savePointMemberships } =
    createPointMemberships({
      canManageEmployees,
      refreshMembers: message => Promise.all([renderMemberAccess(message), syncNow(true)]),
    });
  const { closeHelp, openHelp, renderHelpTopics, reset: resetSupport, sendSupportTicket, setHelpSignedIn, setHelpTab } =
    createSupportDialog(() => s, signedIn => {
      E('accountLogoutBtn').classList.toggle('hide', !signedIn);
      E('installAppHeader').classList.toggle('hide', !signedIn);
      E('guestInstall').classList.toggle('hide', signedIn);
    });
  const {
    addJobRoleRow, createPointPayload, initializePointForm, loadPointSettings,
    renderJobRoles, savePointSettings,
  } = createPointSettings({ getPoint: () => s, mutate, appConfirm, appNotice, isSaving: () => mutateBusy });
  const updateAppNow = initializeUpdateNotice();

  function readPointId(){
    try {
      sessionStorage.removeItem('pvz2token');
      return sessionStorage.getItem('pvz2point') || null;
    } catch { return null; }
  }
  function readCabinetSection() {
    try {
      const section = sessionStorage.getItem('pvz2section');
      if (['schedule', 'employees', 'jobs', 'pay', 'settings', 'create'].includes(section)) return section;
    } catch {}
    return 'schedule';
  }
  function selectPoint(id){
    setPointBusy(false);
    selectedPointId = id;
    pointRevision++;
    settleConfirmation(false);
    closeAssignment();
    if (E('jobRoleDialog').open) E('jobRoleDialog').close();
    resetSupport();
    lastSyncAttempt = 0;
    try {
      if (id) sessionStorage.setItem('pvz2point', id);
      else sessionStorage.removeItem('pvz2point');
    } catch {}
  }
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

  function enter(entry, section = 'schedule', replaceRoute = false) {
    E('previewNotice').hidden = true;
    setHelpSignedIn(true);
    selectPoint(entry.company.id);
    s = normalize(entry.company);
    showWorkspace(s.role === 'owner');
    if (canCreatePoints) renderOwnerPoints(ownerPoints, selectedPointId);
    E('pointCodeInfo').querySelector('.point-code-status').textContent = '';
    E('week').value = monday(iso(new Date()));
    E('mobileDays').dataset.week = '';
    showCabinetSection(canCreatePoints ? section : 'schedule', replaceRoute);
    draw();
    syncLabel('Синхронизировано · ' + syncClock(), 'ok');
  }
  function syncClock(){return new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}
  function syncLabel(message,state='ok'){
   const status = E('syncState');
   status.textContent = state === 'error' ? message : '';
   status.hidden = state !== 'error';
  }
  async function syncNow(force=false){
   if(!s||E('app').classList.contains('hide')||syncBusy||mutateBusy)return;
   if(!force&&document.hidden)return;
   if(!force&&Date.now()-lastSyncAttempt<10000)return;
   const revision=pointRevision;
   syncBusy=true;lastSyncAttempt=Date.now();
   if(force)syncLabel('Проверяем изменения…','waiting');
   try{
    const response=await api('load');
    if(revision!==pointRevision||E('app').classList.contains('hide')||mutateBusy)return;
    const latest=normalize(response.company);
    if(Number(latest.version)>Number(s.version)){
     s=latest;draw();
     syncLabel('Обновлено с другого устройства · '+syncClock(),'ok');
     if(!E('assignmentOverlay').classList.contains('hide'))E('status').textContent='График обновился. Проверьте выбранное место перед назначением.';
    }else syncLabel('Синхронизировано · '+syncClock(),'ok');
   }catch(e){
    if(revision!==pointRevision)return;
    const message='Не удалось обновить · '+String(e.message||'Проверьте соединение');
    if(e.status===401){showSignIn();appNotice('Сеанс завершён. Войдите снова.')}
    else if(e.status===403){
     if(await loadPoints(true))appNotice('Доступ к точке изменился. Выберите доступную точку.');
     else if(revision===pointRevision)syncLabel(message,'error');
    }else syncLabel(message,'error');
   }finally{syncBusy=false}
  }
  async function reload(){return syncNow(true)}
  setInterval(()=>{if(s&&!document.hidden)syncNow(false)},20000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncNow(false)});
  window.addEventListener('focus',()=>syncNow(false));
  window.addEventListener('online',()=>syncNow(true));
  function normalize(v){return {...v,schedule:Array.isArray(v.schedule)?v.schedule:[],payments:v.payments&&typeof v.payments==='object'?v.payments:{},jobRoles:Array.isArray(v.jobRoles)?v.jobRoles:[],employeeRoles:v.employeeRoles&&typeof v.employeeRoles==='object'?v.employeeRoles:{}}}
  function moveWeek(n){E('week').value=add(monday(E('week').value||iso(new Date())),7*n);draw()}
  function currentWeek(){E('week').value=monday(iso(new Date()));draw()}
  function mobileJump(id) {
    E(id).scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function assignedJob(employee) {
    return s.jobRoles.find(job => job.id === s.employeeRoles[employee]);
  }

  function updateAssignmentControls(clearError = false) {
    if (!s) return;
    const kind = E('kind').value;
    const fullShift = kind === 'shift';
    for (const [fieldId, inputId] of [['assignmentStartField', 'start'], ['assignmentEndField', 'end']]) {
      E(fieldId).classList.toggle('hide', fullShift);
      E(inputId).disabled = fullShift;
    }
    if (clearError) E('assignmentError').textContent = '';
    const employee = s.employees[Number(E('employee').value)];
    const job = assignedJob(employee);
    const preview = E('assignmentRatePreview');
    if (employee && s.jobRoles.length && !job) {
      preview.textContent = 'Владелец должен указать должность сотрудника в разделе «Сотрудники».';
      return;
    }
    const rates = job || s.rates;
    const rate = rates?.[kind];
    const label = { shift: 'за смену', half: 'за полсмены', hour: 'за час' }[kind];
    preview.textContent = s.role === 'owner' && employee && rate != null ? 'Оплата: ' + rub(rate) + ' ' + label + '.' : '';
  }

  let lastAssignmentTrigger=null;
  let assignmentTarget=null;
  function closeAssignment(){
   const overlay=E('assignmentOverlay');
   if(!overlay)return;
   overlay.classList.add('hide');
   assignmentTarget=null;
   document.body.classList.remove('assignment-open');
   if(lastAssignmentTrigger&&lastAssignmentTrigger.isConnected)lastAssignmentTrigger.focus({preventScroll:true});
   lastAssignmentTrigger=null;
  }
  function setAssignmentHours(date) {
    const hours = hoursForDate(s.config.workHours, date);
    for (const [id, value] of [['start', hours?.opens], ['end', hours?.closes]]) {
      const input = E(id);
      input.min = hours?.opens ?? '';
      input.max = hours?.closes ?? '';
      input.value = value ?? '';
    }
    E('assignmentError').textContent = date && !hours ? 'В выбранный день точка не работает.' : '';
  }

  function chooseShift(date,position){
   if(!s||!['owner','point_admin'].includes(s.role))return;
   if(!hoursForDate(s.config.workHours, date))return;
   if(s.role==='owner' && !s.jobRoles.length && !s.rates)return showCabinetSection('jobs');
   if(s.role==='owner' && !s.employees.length)return showCabinetSection('employees');
   lastAssignmentTrigger=document.activeElement;
   assignmentTarget={date,position};
   E('assignmentContext').textContent=date.split('-').reverse().join('.')+' · Место '+(position+1);
   setAssignmentHours(date);
   updateAssignmentControls();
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
   const workdays=Array.from({length:7},(_,i)=>{
     const hours=s.config.workHours.find(item=>item.day===i);
     return {date:add(from,i),dow:i,open:Boolean(hours),hours};
   });
   const fmt=v=>new Date(v+'T12:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
   E('company').textContent=s.name;
   const formatWeekDate = date => date.split('-').reverse().join('.');
   const firstDay = formatWeekDate(from);
   const lastDay = formatWeekDate(to);
   E('weekRange').textContent = (from.slice(0,4) === to.slice(0,4) ? firstDay.slice(0,5) : firstDay) + ' – ' + lastDay;
   E('sidebarCompany').textContent=s.name;
   E('selectedCode').textContent = s.publicCode || s.code;
   E('copyPointCode').setAttribute('aria-label', 'Скопировать код точки ' + s.name);
   if (canCreatePoints) {
     const point = ownerPoints.find(item => item.id === s.id);
     if (point && point.name !== s.name) {
       point.name = s.name;
       renderOwnerPoints(ownerPoints, s.id);
     }
     E('menuPointName').textContent = s.name;
   }
   const existingEmp=E('employee').value;
   E('employee').innerHTML=s.employees.map((x,i)=>'<option value="'+i+'">'+esc(x)+'</option>').join('');
   if(existingEmp&&E('employee').querySelector('option[value="'+existingEmp+'"]'))E('employee').value=existingEmp;
   updateAssignmentControls();
   renderCalendar({ workdays, all, today, from, settings: s, formatDate: fmt, formatMoney: rub, chooseShift, removeShift });
   if(s.role==='owner'){
    renderPayroll();
    if(E('app').dataset.section==='jobs')renderJobRoles();
   }else renderMyPay();
  }
  async function mutate(action,p){
   if(!s||mutateBusy){if(action==='remove')appNotice('График обновляется или другое изменение ещё сохраняется. Повторите действие.');return}
   mutateBusy=true;let needSync=false,assignmentMessage='';
   if(action==='remove')appNotice('Снимаем смену, проверяем сохранение…');
   const revision=pointRevision;
   try{
    const r=await api(action,{...p,pointId:s.id,expectedVersion:s.version});
    if(revision!==pointRevision)return;
    if(Number(r.company.version)>=Number(s.version))s=normalize(r.company);
    draw();syncLabel('Сохранено и синхронизировано · '+syncClock(),'ok');
    E('status').textContent='Сохранено. Остальные устройства увидят изменение автоматически.';
    if(action==='assign'){E('assignmentError').textContent='';closeAssignment()}
    if(action==='remove')appNotice('Смена снята. Изменение сохранено в графике.');
    if(action==='settings'){
     if(!E('owner').classList.contains('hide') && E('app').dataset.section!=='jobs')showCabinetSection('schedule');
     appNotice('Настройки сохранены.');
    }
    return true;
   }catch(e){
    if(revision!==pointRevision)return;
    const message=String(e.message||'Ошибка сохранения');
    needSync=e.status===401||e.status===403||/изменил|изменился|изменены|занято|назначен|Обновите страницу|не найдена/i.test(message);
    E('status').textContent='Не сохранено: '+message+(needSync?' Загружаем свежий график.':'');
    if(action==='remove')appNotice('Не удалось снять смену: '+message+(needSync?' График обновляется, повторите действие.':''));
    if(action==='assign'){assignmentMessage=message;showAssignmentError(message)}
   }finally{
    mutateBusy=false;
    if(needSync&&revision===pointRevision)await syncNow(true);
    if(assignmentMessage&&revision===pointRevision&&!E('assignmentOverlay').classList.contains('hide'))showAssignmentError(assignmentMessage);
   }
  }
  function showAssignmentError(message){
   const output=E('assignmentError');output.textContent=message;
   output.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  async function saveAssignment(){
   const button=E('assignmentSave');
   if(button.disabled)return;
   if(!s){showAssignmentError('Выберите точку, чтобы изменить смену.');return}
   if(!['owner','point_admin'].includes(s.role)){showAssignmentError('Назначать смены может владелец или администратор.');return}
   if(mutateBusy){showAssignmentError('Сохраняется другое изменение. Дождитесь завершения и нажмите ещё раз.');return}
   if(!assignmentTarget){showAssignmentError('Выберите свободное место в графике.');return}
   const {date,position}=assignmentTarget;
   const employeeIndex=Number(E('employee').value),kind=E('kind').value;
   const hours=hoursForDate(s.config.workHours,date);
   const fullShift=kind==='shift';
   const start=fullShift?hours?.opens:E('start').value,end=fullShift?hours?.closes:E('end').value;
   if(date&&!hours){showAssignmentError('В выбранный день точка не работает.');return}
   if(!date||!start||!end||!Number.isInteger(employeeIndex)||!s.employees[employeeIndex]||!Number.isInteger(position)||position<0||position>=s.config.positions){showAssignmentError('Укажите дату, место, сотрудника и время смены.');return}
   if(start>=end||start<hours.opens||end>hours.closes){showAssignmentError('Время смены должно быть в пределах '+hours.opens+'–'+hours.closes+', окончание — позже начала.');return}
   if(s.jobRoles.length&&!assignedJob(s.employees[employeeIndex])){
    showAssignmentError('Владелец должен указать должность сотрудника в разделе «Сотрудники».');
    return;
   }
   E('assignmentError').textContent='Сохраняем назначение…';
   button.disabled=true;button.textContent='Сохраняем…';
   try{await mutate('assign',{date,position,employeeIndex,kind,...(fullShift?{}:{start,end})})}
   finally{button.disabled=false;button.textContent='Сохранить назначение'}
  }
  async function removeShift(id){
   if(!s){appNotice('Выберите точку, чтобы изменить смену.');return}
   if(!['owner','point_admin'].includes(s.role)){appNotice('Снимать смены могут владелец и администратор точки.');return}
   if(mutateBusy){appNotice('Другое изменение ещё сохраняется. Повторите действие после завершения.');return}
   const shift=(s.schedule||[]).find(x=>x.id===id);
   if(!shift){appNotice('Смена уже изменена на другом устройстве. Обновляем график.');await syncNow(true);return}
   const revision=pointRevision;
   try{
    const agreed=await appConfirm('Снять '+shift.employee+' со смены '+shift.date+' ('+shift.start+'–'+shift.end+')?');
    if(!agreed||revision!==pointRevision)return;
    if(mutateBusy){appNotice('Другое изменение ещё сохраняется. Повторите действие после завершения.');return}
    await mutate('remove',{id});
   }catch(e){appNotice('Не удалось снять смену: '+String(e?.message||'неизвестная ошибка'))}
  }
  function paid(n){mutate('paid',{week:monday(E('week').value),employee:decodeURIComponent(n)})}
  async function changePasswords(){
   if(!s||s.role!=='owner')return;
   const output=E('securityStatus');
   output.textContent='';
   output.classList.remove('error');
   const password=E('newOwnerPassword').value;
   try{
    validateNewPassword(password);
    const {error}=await accountClient.auth.updateUser({password});
    if(error)throw error;
    E('newOwnerPassword').value='';
    output.textContent='Пароль email-аккаунта владельца обновлён.';
   }catch(e){
    output.classList.add('error');
    output.textContent=authErrorText(e);
   }
  }
  async function rotateRecovery(){
    const revision = pointRevision;
    if (!s || !await appConfirm('Создать новый резервный код? Предыдущий перестанет работать.') || revision !== pointRevision) return;
    try {
      const r = await api('security', { rotateRecovery: true, expectedVersion: s.version });
      if (revision !== pointRevision) return;
      s = normalize(r.company);
      showCode('ownerRecoveryResult', r.recoveryCode);
      E('securityStatus').classList.remove('error');
      E('securityStatus').textContent = 'Резервный код обновлён. Сохраните его в надёжном месте.';
    } catch (e) {
      if (revision === pointRevision) E('securityStatus').textContent = e.message;
    }
  }

  function clearPoint() {
    s = null;
    selectPoint(null);
    syncLabel('');
  }

  function canManageEmployees() {
    return canCreatePoints && !E('cabinetEmployees').classList.contains('hide');
  }

  function toggleMenu(open = E('menuToggle').getAttribute('aria-expanded') !== 'true') {
    E('menuToggle').setAttribute('aria-expanded', String(open));
  }

  function showCabinetSection(section, replaceRoute = false) {
    const owner = canCreatePoints;
    if (!owner && section !== 'schedule') return;
    if (!s && !['create', 'employees'].includes(section)) return;
    writeRoute(sectionPath(section, selectedPointId), replaceRoute);
    const schedule = section === 'schedule';
    const editing = section === 'jobs' || section === 'settings';
    const employees = section === 'employees';
    toggleMenu(false);
    E('app').dataset.section = section;
    if (owner) {
      try { sessionStorage.setItem('pvz2section', section); } catch {}
    }
    for (const button of E('cabinetNav').querySelectorAll('[data-section]')) {
      if (button.dataset.section === section) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    if (section !== 'create' && !E('reg').classList.contains('hide')) resetPointForm();
    E('reg').classList.toggle('hide', section !== 'create');
    E('cabinetEmployees').classList.toggle('hide', !employees);
    E('pointHeader').classList.toggle('hide', employees || section === 'create');
    E('calendarSection').classList.toggle('hide', !schedule);
    E('paySection').classList.toggle('hide', section !== 'pay');
    E('myPaySection').classList.toggle('hide', owner);
    E('owner').classList.toggle('hide', !editing);
    E('status').textContent = '';
    E('newOwnerPassword').value = '';
    E('securityStatus').textContent = '';
    E('ownerRecoveryResult').classList.add('hide');
    if (editing) {
      const jobs = section === 'jobs';
      E('settingsTitle').textContent = jobs ? 'Должности и ставки' : 'Настройки точки';
      E('generalSettings').classList.toggle('hide', jobs);
      E('securitySettings').classList.toggle('hide', jobs);
      E('jobSettings').classList.toggle('hide', !jobs);
      E('pointSettingsActions').classList.toggle('hide', jobs);
      loadPointSettings();
    }
    if (employees) renderMemberAccess();
    else resetMemberAccess();
    if (section === 'create') {
      E('cancelPointSetup').classList.toggle('hide', !s);
      E('pointSetupError').textContent = '';
      E('pointSetupTitle').focus();
    }
    if (employees) E('cabinetEmployeesTitle').focus();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function showPointSetup() {
    showCabinetSection('create');
  }

  function showWorkspace(owner) {
    canCreatePoints = owner;
    E('pass').value = '';
    for (const id of ['auth', 'pointPicker']) E(id).classList.add('hide');
    E('app').classList.remove('hide');
    E('ownerMenu').classList.toggle('hide', !owner);
    for (const id of ['backPoints', 'staffMenu', 'mobileNav']) E(id).classList.toggle('hide', owner);
    document.body.classList.add('beta-in-app');
  }

  async function loadPoints(restore = false, signedInResult = null) {
    const revision = ++pointRevision;
    const route = restore ? readRoute() : null;
    setPointBusy(true);
    try {
      const result = signedInResult || await api('emailPoints');
      if (revision !== pointRevision) return false;
      setHelpSignedIn(true);
      const points = result.points;
      const previous = points.find(point => point.id === selectedPointId);
      if (result.canCreate) {
        let section = route?.section || (restore ? readCabinetSection() : 'schedule');
        if (section === 'picker') section = 'schedule';
        ownerPoints = points.filter(point => point.role === 'owner');
        const requested = ownerPoints.find(point => point.id === route?.pointId);
        const denied = route?.pointId && !requested;
        if (ownerPoints.length) {
          const selected = requested || (previous?.role === 'owner' ? previous : ownerPoints[0]);
          const opened = await enterPoint(selected.id, denied ? 'schedule' : section, restore);
          if (opened && denied) appNotice('У вас нет доступа к этой точке.');
          return opened;
        }
        clearPoint();
        showWorkspace(true);
        renderOwnerPoints([], null);
        E('menuPointName').textContent = '';
        showCabinetSection(section === 'employees' ? 'employees' : 'create', restore);
        if (denied) appNotice('У вас нет доступа к этой точке.');
        return true;
      }
      ownerPoints = [];
      const requested = points.find(point => point.id === route?.pointId);
      if (requested) return enterPoint(requested.id, 'schedule', true);
      const denied = route?.pointId && !requested;
      if (restore && !route && previous) return enterPoint(previous.id, 'schedule', true);
      if (restore && !route && points.length === 1) return enterPoint(points[0].id, 'schedule', true);
      clearPoint();
      canCreatePoints = false;
      E('auth').classList.add('hide');
      E('app').classList.add('hide');
      E('pointPicker').classList.remove('hide');
      E('pass').value = '';
      document.body.classList.remove('beta-in-app');
      renderPoints(points);
      writeRoute('/points', restore);
      if (denied) appNotice('У вас нет доступа к этой точке.');
      return true;
    } catch (error) {
      if (revision !== pointRevision) return false;
      if (error.status === 401) showSignIn();
      appNotice(error.message);
      return false;
    } finally {
      if (revision === pointRevision) setPointBusy(false);
    }
  }

  function setPointBusy(busy) {
    E('app').inert = busy;
    E('app').setAttribute('aria-busy', String(busy));
  }

  async function enterPoint(id, section = 'schedule', replaceRoute = false) {
    const revision = ++pointRevision;
    setPointBusy(true);
    try {
      const entry = await api('emailEnter', { pointId: id });
      if (revision !== pointRevision) return false;
      enter(entry, section, replaceRoute);
      return true;
    } catch (error) {
      if (revision !== pointRevision) return;
      E('pointSelect').value = selectedPointId || '';
      if (error.status === 401) showSignIn();
      appNotice(error.message);
      return false;
    } finally {
      if (revision === pointRevision) setPointBusy(false);
    }
  }

  function showSignIn(){
    try { sessionStorage.removeItem('pvz2section'); } catch {}
    setHelpSignedIn(false);
    clearPoint();
    E('pointPicker').classList.add('hide');
    E('app').classList.add('hide');
    document.body.classList.remove('beta-in-app');
    E('auth').classList.remove('hide');
    canCreatePoints = false;
    ownerPoints = [];
    renderOwnerPoints([], null);
    resetMemberAccess();
    E('reg').classList.add('hide');
    resetPointForm();
    mode('staff');
  }
  async function accountLogout(){
    const { error } = await accountClient.auth.signOut();
    if (error) { appNotice(error.message); return; }
    writeRoute('/', true);
    showSignIn();
  }
  function resetPointForm() {
    E('reg').querySelector('form').reset();
    initializePointForm();
  }

  async function register() {
    const submit = E('pointSetupSubmit');
    if (!canCreatePoints || E('reg').classList.contains('hide') || submit.disabled) return;
    const revision = pointRevision;
    submit.disabled = true;
    setPointBusy(true);
    E('pointSetupError').textContent = '';
    try {
      const { point } = await api('emailCreate', createPointPayload());
      if (revision !== pointRevision) return;
      ownerPoints.push(point);
      const opened = await enterPoint(point.id);
      if (opened === false && !E('reg').classList.contains('hide')) await loadPoints();
    } catch (error) {
      if (revision === pointRevision) E('pointSetupError').textContent = error.message;
    } finally {
      if (revision === pointRevision) setPointBusy(false);
      submit.disabled = false;
    }
  }

  async function copyPointCode() {
    const card = E('pointCodeInfo');
    const feedback = card.querySelector('.point-code-status');
    try {
      await navigator.clipboard.writeText(E('selectedCode').textContent);
      feedback.textContent = 'Код скопирован.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(card.querySelector('code'));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      feedback.textContent = 'Код выделен для копирования.';
    }
  }
  E('employee').addEventListener('change',()=>updateAssignmentControls(true));
  E('kind').addEventListener('change',()=>updateAssignmentControls(true));
  initAuthRecovery();
  const loginParams = new URLSearchParams(location.search);
  const staffLoginLink = loginParams.get('role') === 'staff';
  if (staffLoginLink) {
    E('memberLoginName').value = (loginParams.get('login') || '').slice(0, 40);
  }
  initializePointForm();
  mode();
  const initialPointRevision = pointRevision;
  accountClient.auth.getSession().then(async({data,error})=>{
   if(initialPointRevision!==pointRevision)return;
   if(isRecovering())return showRecoveryPasswordForm();
   if(!error)setHelpSignedIn(Boolean(data.session));
   if(error){E('error').textContent=authErrorText(error);return}
   if(data.session && (selectedPointId || !staffLoginLink)) await loadPoints(true);
  });
  window.addEventListener('popstate', () => {
    if (E('auth').classList.contains('hide')) loadPoints(true);
  });


  E('week').addEventListener('change', draw);

  const clicks = {
    copyRecovery: control => copyRecovery(control.dataset.code),
    copyPointCode,
    enterPoint: control => enterPoint(control.dataset.point),
    openPointMemberships,
  };
  const root = document.getElementById('root');
  root.addEventListener('click', event => {
    const control = event.target.closest('[data-schedule-click]');
    if (control && Object.hasOwn(clicks, control.dataset.scheduleClick)) {
      clicks[control.dataset.scheduleClick](control);
    }
  });

  return {
    accountLogout, addJobRoleRow, applyEmailPassword, changePasswords,
    createCalculation, closeAssignment, closeHelp, closePointMemberships,
    currentWeek, emailReset, loadPoints,
    login, mobileJump, mode,
    moveWeek, enterPoint, openHelp, recoverPassword, register,
    renderHelpTopics, renderPayroll, rotateRecovery,
    saveAssignment, savePointMemberships, savePointSettings, sendSupportTicket, setHelpTab,
    settleConfirmation, showCabinetSection, showPointSetup, showRecovery, signInAfterSignup, signupEmail,
    syncNow, toggleMenu, updateAppNow,
  };
}
