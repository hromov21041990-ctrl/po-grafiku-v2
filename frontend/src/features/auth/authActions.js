import accountClient from './account.js';
import { E } from '../../shared/dom.js';
import { esc } from '../../shared/format.js';
import { validateNewPassword } from '../../shared/password.js';

export function createAuthActions({ api, loadPoints, appNotice }) {
  let signupViewRevision = 0;

  function showCode(id,code){const box=E(id);box.classList.remove('hide');box.innerHTML='<b>Сохраните новый резервный код:</b><div class="recovery-code">'+esc(code)+'</div><p class="formnote">Код показан только сейчас. Храните его отдельно от пароля — без него восстановить доступ нельзя.</p><button data-schedule-click="copyRecovery" data-code="'+esc(code)+'">Скопировать код</button>'}
  function copyRecovery(code){
   const fallback=()=>{const box=E('ownerRecoveryResult');let field=box.querySelector('textarea');if(!field){field=document.createElement('textarea');field.readOnly=true;field.setAttribute('aria-label','Резервный код для ручного копирования');box.append(field)}field.value=code;field.focus();field.select();appNotice('Скопируйте выделенный резервный код вручную.')};
   if(navigator.clipboard&&window.isSecureContext)Promise.resolve().then(()=>navigator.clipboard.writeText(code)).then(()=>appNotice('Код скопирован')).catch(fallback);else fallback();
  }
  function showRecovery(show){
    if (!show) return mode('owner');
    for (const id of ['signin', 'reg', 'emailSignup', 'signupConfirmation', 'recoveryResult']) E(id).classList.add('hide');
    E('recoveryForm').classList.remove('hide');
    E('error').textContent = '';
  }
  async function recoverPassword(){
    try {
      const newPassword = E('recoverPassword').value;
      validateNewPassword(newPassword);
      const code = E('recoverCompany').value.trim().toLowerCase();
      const result = await api('resetPassword', { code, recoveryCode: E('recoverCode').value, newPassword });
      showCode('recoveryResult', result.recoveryCode);
      E('error').textContent = 'Пароль владельца изменён. Сохраните новый резервный код, затем войдите с новым паролем.';
      E('recoverCode').value = '';
      E('recoverPassword').value = '';
    } catch (error) {
      E('error').textContent = error.message;
    }
  }

  async function signupEmail(){
    const button = E('signupEmailBtn');
    if (button.disabled) return;
    const output = E('emailStatus');
    const revision = signupViewRevision;
    output.textContent = '';
    output.classList.remove('error');
    try {
      if (!accountClient) throw Error('Не загрузился модуль авторизации');
      const password = E('accountPassword').value;
      const email = E('ownerEmail').value.trim().toLowerCase();
      validateNewPassword(password);
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      const { error } = await accountClient.auth.signUp({ email, password });
      if (error) throw error;
      if (revision !== signupViewRevision || E('emailSignup').classList.contains('hide') || E('auth').classList.contains('hide')) return;
      E('accountPassword').value = '';
      E('signupConfirmationEmail').textContent = email;
      mode('confirm-signup');
      E('signupConfirmationTitle').focus();
    } catch (error) {
      if (revision !== signupViewRevision) return;
      output.classList.add('error');
      output.textContent = error.message;
    } finally {
      button.disabled = false;
      button.setAttribute('aria-busy', 'false');
    }
  }

  function signInAfterSignup(){
    E('emailLogin').value = E('signupConfirmationEmail').textContent;
    mode('owner');
    E('pass').focus();
  }

  function authErrorText(e){const code=String(e?.code||''),message=String(e?.message||'Ошибка авторизации');
   if(code==='invalid_credentials')return 'Неверный email или пароль. Проверьте сохранённый пароль в «Паролях» телефона или восстановите доступ по email.';
   if(code==='email_not_confirmed')return 'Сначала подтвердите email по ссылке из письма.';
   if(e?.status===429)return 'Слишком много попыток. Повторите позже.';
   return message;
  }
  // Guard against silent/duplicate presses on slow mobile networks.
  let loginBusy=false;
  let signInRole = 'staff';
  async function login(){
   if(loginBusy)return;
   const alert=E('error'),button=E('signinSubmitBtn');
   const staff=signInRole==='staff';
   const password=E('pass').value;
   const member=staff?E('memberLoginName').value.trim().toLowerCase():'';
   const email=staff?'':E('emailLogin').value.trim().toLowerCase();
   alert.textContent='';
   if(staff&&(!member||!password)){alert.textContent='Укажите логин и пароль сотрудника.';return}
   if(!staff&&(!email||!password)){alert.textContent='Введите email и пароль владельца.';return}
   if(!staff&&!accountClient){alert.textContent='Не загрузился модуль авторизации. Обновите страницу.';return}
   loginBusy=true;
   button.disabled=true;
   button.textContent='Входим…';
   alert.textContent='Проверяем данные для входа…';
   try{
    if(staff){
     const signed=await api('memberLogin',{login:member,password});
     await loadPoints(true, signed);
     return;
    }
    const signed=await accountClient.auth.signInWithPassword({email,password});
    if(signed.error)throw signed.error;
    if(!recoveryMode)await loadPoints(true);
   }catch(e){
    alert.textContent=staff?String(e?.message||'Ошибка входа. Повторите попытку.'):authErrorText(e);
   }finally{
    loginBusy=false;
    button.disabled=false;
    button.textContent='Войти в график →';
    if(alert.textContent==='Проверяем данные для входа…')alert.textContent='';
   }
  }
  function mode(view = signInRole){
    signupViewRevision++;
    if (recoveryMode) return showRecoveryPasswordForm();
    const signup = view === 'signup';
    const confirmation = view === 'confirm-signup';
    for (const id of ['reg', 'recoveryForm', 'recoveryResult']) E(id).classList.add('hide');
    E('emailSignup').classList.toggle('hide', !signup);
    E('signupConfirmation').classList.toggle('hide', !confirmation);
    E('signin').classList.toggle('hide', signup || confirmation);
    E('error').textContent = '';
    if (signup || confirmation) return;

    signInRole = view;
    const staff = signInRole === 'staff';
    for (const [id, active] of [['ownerSignInTab', !staff], ['staffSignInTab', staff]]) {
      const tab = E(id);
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-pressed', String(active));
    }
    E('emailLoginWrap').classList.toggle('hide', staff);
    E('ownerSignInLinks').classList.toggle('hide', staff);
    for (const id of ['memberLoginWrap', 'staffLoginHint']) {
      E(id).classList.toggle('hide', !staff);
    }
    E('emailLogin').disabled = staff;
    E('memberLoginName').disabled = !staff;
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
   for(const id of ['reg','signin','emailSignup','signupConfirmation','recoveryForm','recoveryResult'])E(id).classList.add('hide');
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
   output.textContent='';
   output.classList.remove('error');
   try{
    const password=E('emailNewPassword').value,confirmation=E('emailNewPasswordConfirm').value;
    validateNewPassword(password);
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
    mode('owner');
    E('error').textContent='Новый пароль сохранён. Теперь войдите по email с новым паролем и обновите сохранённый пароль в Связке ключей.';
   }catch(e){output.classList.add('error');output.textContent=authErrorText(e)}
  }

  return {
    applyEmailPassword, authErrorText, copyRecovery, emailReset, initAuthRecovery,
    isRecovering: () => recoveryMode, login, mode, recoverPassword, showCode,
    showRecovery, showRecoveryPasswordForm, signInAfterSignup, signupEmail,
  };
}
