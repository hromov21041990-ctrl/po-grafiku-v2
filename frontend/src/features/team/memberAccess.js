import { E } from '../../shared/dom.js';
import { esc } from '../../shared/format.js';

export function createMemberAccess({ getPoint, api, enter, appConfirm }) {
  async function renderMemberAccess(){
   if(getPoint()?.role!=='owner')return;
   const root=E('memberAccessRows');root.textContent='Загрузка доступов…';
   try{
    const r=await api('memberList');
    if(getPoint()?.role!=='owner')return;
    const known=new Map((r.members||[]).map(m=>[m.employee_name,m]));
    root.innerHTML=getPoint().employees.map(name=>{
     const member=known.get(name),suggested=member?.login||memberLoginSuggestion(name),status=member?(member.active?'Доступ активен · ':'Доступ отключён · ')+'Логин для входа: '+member.login+(member.must_change_password?' · Ожидает смены временного пароля':''):'Личный логин ещё не создан — выдайте доступ';
     return '<div class="mapping-row" style="grid-template-columns:1fr;gap:8px">'+
      '<b>'+esc(name)+'</b><small style="font-size:13px;color:#0F2D3D;overflow-wrap:anywhere">'+esc(status)+'</small><div style="display:flex;flex-wrap:wrap;gap:7px;align-items:center">'+
      '<label style="width:100%">Логин для входа<input data-member-login data-employee="'+esc(name)+'" value="'+esc(suggested)+'" data-default="'+esc(suggested)+'" autocomplete="off" autocapitalize="none" spellcheck="false" minlength="3" maxlength="40" aria-label="Логин '+esc(name)+'"></label>'+
      '<select data-employee="'+esc(name)+'" aria-label="Права '+esc(name)+'" style="width:auto;min-width:160px">'+
      '<option value="staff" '+(!member||member.role==='staff'?'selected':'')+'>Сотрудник</option>'+
      '<option value="admin" '+(member?.role==='admin'?'selected':'')+'>Администратор</option></select>'+
      '<button type="button" class="small" data-employee="'+esc(name)+'" data-login="'+esc(member?.login||'')+'" data-schedule-click="issueMember">'+(member?'Новый пароль → показать':'Выдать логин и пароль')+'</button>'+
      (member?'<button type="button" class="small" data-employee="'+esc(name)+'" data-schedule-click="setMemberRole">Сохранить роль</button>':'')+
      (member?.active?'<button type="button" class="small" data-employee="'+esc(name)+'" data-schedule-click="disableMember">Отключить</button>':'')+
      '</div></div>';
    }).join('');
   }catch(e){root.textContent='Не удалось загрузить доступы: '+e.message}
  }
  function memberLoginSuggestion(name){
   const translit={'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'sch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya'};
   const value=Array.from(name.toLowerCase().normalize('NFKC')).map(c=>translit[c]??(/[a-z0-9]/.test(c)?c:'.')).join('').replace(/\.+/g,'.').replace(/^\.+|\.+$/g,'').slice(0,36).replace(/\.+$/,'');
   return value.length>=3?value:'user.'+(value||'member');
  }
  async function saveFirstPassword(){
   const btn=E('firstPasswordSave'),output=E('firstPasswordError'),p=E('firstPasswordNew').value,confirmation=E('firstPasswordRepeat').value;
   if(btn.disabled)return;
   output.textContent='';
   if(p.length<10||p.length>128){output.textContent='Пароль должен содержать от 10 до 128 символов';return}
   if(p!==confirmation){output.textContent='Пароли не совпадают';return}
   btn.disabled=true;btn.textContent='Сохраняем…';
   try{const response=await api('memberChangePassword',{newPassword:p});E('firstPasswordNew').value='';E('firstPasswordRepeat').value='';enter(response)}
   catch(e){output.textContent=String(e.message||e)}
   finally{btn.disabled=false;btn.textContent='Сохранить и войти'}
  }
  function showMemberCredentials(employee,credentials){
   if(!credentials||typeof credentials.login!=='string'||!credentials.login||typeof credentials.password!=='string'||!credentials.password)throw Error('Сервер не вернул логин или новый пароль. Проверьте доступ и обратитесь в поддержку.');
   const overlay=E('memberCredentialsOverlay');
   E('memberCredentialsName').textContent=employee;
   const point = getPoint();
   E('memberCredentialPoint').value=String(point?.publicCode||point?.code||'');
   E('memberCredentialLogin').value=credentials.login;
   E('memberCredentialPassword').value=credentials.password;
   E('memberCredentialCopyStatus').textContent='';
   E('memberManualCopy').classList.add('hide');E('memberManualCopyText').value='';
   overlay.classList.remove('hide');
   document.body.classList.add('member-credentials-open');
   E('copyAllMemberCredentials').focus({preventScroll:true});
  }
  async function closeMemberCredentials(){
   const overlay=E('memberCredentialsOverlay');
   if(!overlay||overlay.classList.contains('hide'))return;
   if(!await appConfirm('Вы уже сохранили данные для входа? После закрытия новый пароль нельзя будет посмотреть снова.'))return;
   clearMemberCredentials();
  }
  function clearMemberCredentials(){
   E('memberCredentialsOverlay').classList.add('hide');
   document.body.classList.remove('member-credentials-open');
   for(const id of ['memberCredentialPoint','memberCredentialLogin','memberCredentialPassword','memberManualCopyText'])E(id).value='';
   E('memberManualCopy').classList.add('hide');
   E('memberCredentialsName').textContent='';
   E('memberCredentialCopyStatus').textContent='';
  }
  function memberCredentialsText(){
   const link=new URL(location.origin+location.pathname);link.searchParams.set('role','staff');link.searchParams.set('point',E('memberCredentialPoint').value);link.searchParams.set('login',E('memberCredentialLogin').value);
   return 'По графику — вход сотрудника\n'+
    'Адрес: '+link.toString()+'\n'+
    'Код точки: '+E('memberCredentialPoint').value+'\n'+
    'Логин: '+E('memberCredentialLogin').value+'\n'+
    'Пароль: '+E('memberCredentialPassword').value;
  }
  function copyMemberText(value){
   const result=E('memberCredentialCopyStatus');
   const fallback=()=>{
    E('memberManualCopy').classList.remove('hide');
    const field=E('memberManualCopyText');field.value=value;field.focus();field.select();
    result.textContent='Автоматическое копирование недоступно. Скопируйте выделенный текст вручную.';
   };
   if(navigator.clipboard&&window.isSecureContext){
    Promise.resolve().then(()=>navigator.clipboard.writeText(value))
     .then(()=>result.textContent='✓ Скопировано в буфер обмена')
     .catch(fallback);
   }else fallback();
  }
  function copyMemberCredentials(){copyMemberText(memberCredentialsText())}
  function copySingleMemberCredential(id){copyMemberText(E(id).value)}
  async function issueMember(button){
   if(getPoint()?.role!=='owner'||button.disabled)return;
   const name=button.dataset.employee;
   const sel=[...E('memberAccessRows').querySelectorAll('select')].find(x=>x.dataset.employee===name);
   if(!await appConfirm('Создать новый пароль для «'+name+'»? Старый пароль перестанет работать. Новый пароль сразу появится в отдельном окне.'))return;
   button.disabled=true;
   const original=button.textContent;
   button.textContent='Создаём пароль…';
   E('memberAccessStatus').textContent='Выдаём личный доступ сотруднику '+name+'…';
   try{
    const field=[...E('memberAccessRows').querySelectorAll('[data-member-login]')].find(x=>x.dataset.employee===name);
    const cleaned=(field?.value||'').trim().toLowerCase();
    if(!/^[a-z0-9._-]{3,40}$/.test(cleaned))throw Error('Логин: 3–40 латинских букв, цифр, точек, дефисов или подчёркиваний');
    const r=await api('memberIssue',{employee:name,memberRole:sel?.value||'staff',login:!button.dataset.login&&cleaned===field?.dataset.default?'':cleaned});
    E('memberAccessStatus').textContent='Новый пароль создан. Данные для входа показаны в отдельном окне.';
    showMemberCredentials(name,r.credentials);
    renderMemberAccess().catch(()=>{});
   }catch(e){
    E('memberAccessStatus').textContent='Не удалось выдать доступ: '+String(e.message||e);
    E('memberAccessStatus').scrollIntoView({behavior:'smooth',block:'center'});
   }finally{
    button.disabled=false;
    button.textContent=original;
   }
  }
  async function setMemberRole(button){
   if(getPoint()?.role!=='owner')return;
   const name=button.dataset.employee;
   const sel=[...E('memberAccessRows').querySelectorAll('select')].find(x=>x.dataset.employee===name);
   if(!sel)return;
   button.disabled=true;
   try{
    await api('memberRole',{employee:name,memberRole:sel.value});
    E('memberAccessStatus').textContent='Роль изменена. Прежние сеансы завершены.';
    await renderMemberAccess();
   }catch(e){E('memberAccessStatus').textContent=e.message}
   finally{button.disabled=false}
  }
  async function disableMember(button){
   if(getPoint()?.role!=='owner')return;
   const name=button.dataset.employee;
   if(!await appConfirm('Отключить вход сотрудника '+name+'?'))return;
   button.disabled=true;
   try{
    await api('memberDisable',{employee:name});
    E('memberAccessStatus').textContent='Доступ отключён.';
    await renderMemberAccess();
   }catch(e){E('memberAccessStatus').textContent=e.message}
   finally{button.disabled=false}
  }
  for(const id of ['firstPasswordNew','firstPasswordRepeat'])E(id).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();saveFirstPassword()}});

  return {
    clearMemberCredentials, closeMemberCredentials, copyMemberCredentials, copySingleMemberCredential,
    disableMember, issueMember, renderMemberAccess, saveFirstPassword, setMemberRole,
  };
}
