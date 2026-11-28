import accountClient from './account.js';
import { E } from '../../shared/dom.js';
import { esc } from '../../shared/format.js';

export function createAuthActions({ api, enter, loadPoints, appNotice }) {
  function togglePassword(id,btn){const x=E(id),shown=x.type==='password';x.type=shown?'text':'password';btn.textContent=shown?'◌':'◉';btn.setAttribute('aria-label',shown?'Скрыть пароль':'Показать пароль')}
  function showCode(id,code){const box=E(id);box.classList.remove('hide');box.innerHTML='<b>Сохраните новый резервный код:</b><div class="recovery-code">'+esc(code)+'</div><p class="formnote">Код показан только сейчас. Храните его отдельно от пароля — без него восстановить доступ нельзя.</p><button data-schedule-click="copyRecovery" data-code="'+esc(code)+'">Скопировать код</button>'}
  function copyRecovery(code){
   const fallback=()=>{const box=E('ownerRecoveryResult');let field=box.querySelector('textarea');if(!field){field=document.createElement('textarea');field.readOnly=true;field.setAttribute('aria-label','Резервный код для ручного копирования');box.append(field)}field.value=code;field.focus();field.select();appNotice('Скопируйте выделенный резервный код вручную.')};
   if(navigator.clipboard&&window.isSecureContext)Promise.resolve().then(()=>navigator.clipboard.writeText(code)).then(()=>appNotice('Код скопирован')).catch(fallback);else fallback();
  }
  function showRecovery(show){E('recoveryForm').classList.toggle('hide',!show);E('signin').classList.toggle('hide',show);E('reg').classList.add('hide');E('error').textContent='';E('recoveryResult').classList.add('hide');if(show)E('recoverCompany').value=E('signinCode').value}
  async function recoverPassword(){try{const code=E('recoverCompany').value.trim().toLowerCase();const r=await api('resetPassword',{code,recoveryCode:E('recoverCode').value,newPassword:E('recoverPassword').value});showCode('recoveryResult',r.recoveryCode);E('error').textContent='Пароль владельца изменён. Сохраните новый резервный код, затем войдите с новым паролем.';E('recoverCode').value='';E('recoverPassword').value=''}catch(e){E('error').textContent=e.message}}

  async function signupEmail(){try{if(!accountClient)throw Error('Не загрузился модуль авторизации');const {error}=await accountClient.auth.signUp({email:E('ownerEmail').value.trim().toLowerCase(),password:E('accountPassword').value});if(error)throw error;E('emailStatus').textContent='Проверьте почту и перейдите по ссылке подтверждения. Затем войдите в аккаунт.'}catch(e){E('emailStatus').textContent=e.message}}

  function authErrorText(e){const code=String(e?.code||''),message=String(e?.message||'Ошибка авторизации');
   if(code==='invalid_credentials')return 'Неверный email или пароль. Проверьте сохранённый пароль в «Паролях» телефона или восстановите доступ по email.';
   if(code==='email_not_confirmed')return 'Сначала подтвердите email по ссылке из письма.';
   if(e?.status===429)return 'Слишком много попыток. Повторите позже.';
   return message;
  }
  // Guard against silent/duplicate presses on slow mobile networks.
  let loginBusy=false;
  async function login(){
   if(loginBusy)return;
   const alert=E('error'),button=E('signinSubmitBtn');
   const staff=E('role').value==='staff';
   const password=E('pass').value;
   const code=staff?E('signinCode').value.trim().toLowerCase():'';
   const member=staff?E('memberLoginName').value.trim().toLowerCase():'';
   const email=staff?'':E('emailLogin').value.trim().toLowerCase();
   alert.textContent='';
   if(staff&&(!code||!member||!password)){alert.textContent='Заполните ID точки, личный логин и пароль сотрудника.';return}
   if(!staff&&(!email||!password)){alert.textContent='Введите email и пароль владельца.';return}
   if(!staff&&!accountClient){alert.textContent='Не загрузился модуль авторизации. Обновите страницу.';return}
   loginBusy=true;
   button.disabled=true;
   button.textContent='Входим…';
   alert.textContent='Проверяем данные для входа…';
   try{
    if(staff){
     const q=await api('memberLogin',{code,login:member,password});
     enter(q);
     return;
    }
    const signed=await accountClient.auth.signInWithPassword({email,password});
    if(signed.error)throw signed.error;
    if(!recoveryMode)await loadPoints();
   }catch(e){
    alert.textContent=staff?String(e?.message||'Ошибка входа. Повторите попытку.'):authErrorText(e);
   }finally{
    loginBusy=false;
    button.disabled=false;
    button.textContent='Войти в график →';
    if(alert.textContent==='Проверяем данные для входа…')alert.textContent='';
   }
  }
  function mode(b){if(recoveryMode)return showRecoveryPasswordForm();
   E('authTabs').classList.remove('hide');E('emailSignup').classList.toggle('hide',b);E('reg').classList.add('hide');E('signin').classList.toggle('hide',!b);E('regTab').classList.toggle('is-active',!b);E('signinTab').classList.toggle('is-active',b);E('error').textContent='';
   const staff=E('role').value==='staff';
   E('emailLoginWrap').classList.toggle('hide',staff);E('staffCodeWrap').classList.toggle('hide',!staff);
   E('signinCode').disabled=!staff;E('emailLogin').disabled=staff;
   E('ownerLoginHint').classList.toggle('hide',staff);E('forgotPasswordBtn').classList.toggle('hide',staff);E('memberLoginWrap').classList.toggle('hide',!staff);E('staffLoginHint').classList.toggle('hide',!staff);
  }
  async function emailReset(){try{if(!accountClient)throw Error('Ошибка авторизации');
   const email=E('emailLogin').value.trim().toLowerCase();if(!email)throw Error('Сначала укажите email владельца в поле входа.');
   E('forgotPasswordBtn').disabled=true;E('error').textContent='Отправляем письмо для восстановления…';
   const {error}=await accountClient.auth.resetPasswordForEmail(email);
   if(error)throw error;
   E('error').textContent='Если аккаунт существует, письмо отправлено. Откройте ссылку из письма в этом браузере и задайте новый пароль.';
   }catch(e){E('error').textContent=authErrorText(e)}finally{E('forgotPasswordBtn').disabled=false}}

  let recoveryMode=/(?:^|[?&#])type=recovery(?:&|$)/.test(location.search+location.hash) || /(?:^|[?&])auth=recovery(?:&|$)/.test(location.search);
  function showRecoveryPasswordForm(){
   recoveryMode=true;
   E('auth').classList.remove('hide');
   E('pointPicker').classList.add('hide');E('app').classList.add('hide');
   for(const id of ['reg','signin','emailSignup','recoveryForm','recoveryResult'])E(id).classList.add('hide');
   E('emailPasswordReset').classList.remove('hide');
   E('error').textContent='';
  }
  function initAuthRecovery(){
   if(!accountClient)return;
   if(recoveryMode)showRecoveryPasswordForm();
   accountClient.auth.onAuthStateChange((event)=>{
    if(event==='PASSWORD_RECOVERY'){showRecoveryPasswordForm()}
   });
  }
  async function applyEmailPassword(){
   const output=E('emailPasswordStatus');
   try{
    const password=E('emailNewPassword').value,confirmation=E('emailNewPasswordConfirm').value;
    if(password.length<10)throw Error('Пароль должен содержать минимум 10 символов.');
    if(password!==confirmation)throw Error('Пароли не совпадают — проверьте оба поля.');
    if(!accountClient)throw Error('Не загружена авторизация');
    const {data:{session}}=await accountClient.auth.getSession();
    if(!session)throw Error('Ссылка восстановления истекла. Запросите новое письмо.');
    const {error}=await accountClient.auth.updateUser({password});
    if(error)throw error;
    E('emailNewPassword').value='';E('emailNewPasswordConfirm').value='';
    const email=session.user?.email||'';
    output.textContent='Пароль успешно изменён.';
    await accountClient.auth.signOut();
    recoveryMode=false;
    history.replaceState(null,'',location.pathname);
    E('emailPasswordReset').classList.add('hide');
    E('emailLogin').value=email;
    mode(true);
    E('error').textContent='Новый пароль сохранён. Теперь войдите по email с новым паролем и обновите сохранённый пароль в Связке ключей.';
   }catch(e){output.textContent=authErrorText(e)}
  }

  return {
    applyEmailPassword, authErrorText, copyRecovery, emailReset, initAuthRecovery,
    isRecovering: () => recoveryMode, login, mode, recoverPassword, showCode,
    showRecovery, showRecoveryPasswordForm, signupEmail, togglePassword,
  };
}
