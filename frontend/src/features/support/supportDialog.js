import accountClient from '../auth/account.js';
import { E } from '../../shared/dom.js';
import { esc } from '../../shared/format.js';
import * as support from './support.js';

export function createSupportDialog(getPoint, onSignInChange) {
  const signInMessage = 'Войдите в аккаунт, чтобы писать в поддержку и читать ответы.';
  let signedIn = false;
  let opener = null;
  let activeTab = 'guide';
  let tabVersion = 0;
  let scopeVersion = 0;
  const ACCESS_TOPICS = [
    {q:'Как зарегистрироваться владельцу?', a:'На вкладке «Владелец» нажмите «Создать аккаунт владельца», укажите email и придумайте пароль. Подтвердите email по ссылке из письма. Затем войдите с этим адресом и паролем.'},
    {q:'Что делать, если письмо подтверждения не пришло?', a:'Проверьте, правильно ли указан email, и загляните в папку «Спам». Чтобы запросить новое письмо, повторите регистрацию с тем же адресом.'},
    {q:'Как войти сотруднику?', a:'Попросите владельца дать вам логин и пароль. Откройте вкладку «Сотрудник» и введите эти данные. Администратор точки входит через ту же вкладку.'},
    {q:'Как восстановить доступ?', a:'Если вы владелец, введите email на вкладке «Владелец» и нажмите «Забыли пароль?». Откройте ссылку из письма и задайте новый пароль.\nЕсли вы сотрудник, обратитесь к владельцу точки, чтобы он задал новый пароль.'},
  ];
  const HELP_TOPICS=[
   {q:"Как начать работу владельцу?",a:"Зарегистрируйтесь, подтвердите почту и войдите как владелец. Введите название первой точки и нажмите «Создать точку». В разделе «Должности и ставки» укажите оплату, а в разделе «Сотрудники» добавьте людей и выберите для них точки."},
   {q:"Как добавить вторую точку?",a:"Нажмите в меню «Добавить точку». Если точки уже есть, кнопка находится под списком «Выбранная точка». На телефоне сначала откройте «Меню». Введите название и нажмите «Создать точку». Откроется график новой точки. Код для входа сотрудников можно скопировать рядом с её названием."},
   {q:"Как назначить сотрудника на смену?",a:"В разделе «График» найдите свободное место и нажмите «+ Назначить». Выберите сотрудника и вид оплаты. Для полной смены время определяется режимом работы точки. При полсмене или почасовой оплате укажите начало и окончание работы. Ставка берётся из должности сотрудника в этой точке."},
   {q:"Как отменить назначение?",a:"Владелец открывает нужную неделю и нажимает «Снять запись» возле занятой смены. Сотрудники не могут снимать чужие назначения: для изменения обратитесь к владельцу."},
   {q:"Как изменить сотрудников и ставки?",a:"В разделе «Сотрудники» можно изменить доступ к точкам. Чтобы изменить оплату, выберите точку в меню, откройте «Должности и ставки» и сохраните изменения. Ставки уже назначенных смен сохранятся."},
   {q:"Как считаются начисления и выплаты?",a:"Откройте раздел «Выплаты» для выбранной точки, выберите начало и конец периода и нажмите «Рассчитать». Расчёт сохранится в журнале. Раскройте его, чтобы проверить начисления сотрудников, внести корректировки и отметить фактически произведённые выплаты."},
   {q:"Как сотрудники входят в приложение?",a:"Получите у владельца логин и пароль. После входа выберите доступную точку. Чтобы открыть другую доступную точку, нажмите «Сменить точку». Администратор назначает смены, обычный сотрудник просматривает график и только свои начисления."},
   {q:"Не могу войти или забыл пароль",a:"Владелец входит по email и паролю аккаунта. Если забыли пароль, нажмите «Забыли пароль?» на вкладке «Владелец». Письмо со ссылкой восстановления придёт на email.\nСотруднику нужны логин и пароль. Если не получается, запросите их у владельца. Никогда не отправляйте пароли в поддержку."},
   {q:"Почему график не обновился на другом телефоне?",a:"Все устройства одной точки используют общую базу. При открытом приложении проверка выполняется примерно каждые 20 секунд, а также после возвращения во вкладку. Нажмите «↻ Обновить», если хотите проверить немедленно. Убедитесь, что оба устройства вошли в одну точку."},
   {q:"Что делать, если появилась ошибка?",a:"Сначала проверьте интернет и нажмите «↻ Обновить». Если ошибка повторяется, откройте «Написать в поддержку», выберите «Ошибка в работе», укажите действие и текст ошибки. Не присылайте пароли, резервные коды или личные данные сотрудников."},
   {q:"Как предложить улучшение во время бета-теста?",a:"Откройте вкладку «Написать в поддержку», выберите «Предложение» и опишите, какую задачу хотите решать удобнее. Каждое обращение сохраняется для команды проекта; указанный email нужен для обратной связи."}
  ];
  function openHelp(tab='guide'){
   opener = document.activeElement;
   E('helpOverlay').classList.remove('hide');
   document.body.classList.add('help-open');
   setHelpTab(tab);
   const point = getPoint();
   const email=point?E('emailLogin').value.trim():E('emailLogin').value.trim()||E('ownerEmail').value.trim();
   if(email&&!E('supportEmail').value)E('supportEmail').value=email;
   if(point?.code&&!E('app').classList.contains('hide'))E('supportPoint').value=point.publicCode||point.code;
   E(signedIn ? 'helpGuideTab' : 'helpClose').focus();
   if (tab === 'guide' || !signedIn) {
    const version = tabVersion;
    accountClient.auth.getSignedInSession().then(({ data, error }) => {
     if (version === tabVersion && !error) setHelpSignedIn(Boolean(data.session));
    });
   }
  }
  function closeHelp(){
    tabVersion++;
    E('helpOverlay').classList.add('hide');
    document.body.classList.remove('help-open');
    opener?.focus({ preventScroll: true });
    opener = null;
  }
  function showAccessMessage(message){
    const notice = E('helpAccess');
    notice.textContent = message;
    notice.classList.toggle('hide', !message);
  }
  async function setHelpTab(tab){
    if (!signedIn) tab = 'guide';
    activeTab = tab;
    const version = ++tabVersion;
    for (const [key, id] of [['guide','helpGuide'], ['contact','helpContact'], ['tickets','helpTickets']]) {
      E(id).classList.toggle('hide', key !== tab || tab !== 'guide');
      E(id + 'Tab').setAttribute('aria-selected', String(tab === key));
    }
    if (tab === 'guide') {
      showAccessMessage('');
      renderHelpTopics();
      return;
    }
    showAccessMessage('Проверяем вход…');
    try {
      const context = await supportContext();
      if (version !== tabVersion) return;
      showAccessMessage('');
      E(tab === 'contact' ? 'helpContact' : 'helpTickets').classList.remove('hide');
      if (tab === 'tickets') userSupport.load(context);
    } catch (error) {
      if (version === tabVersion) showAccessMessage(error.message);
    }
  }
  function renderHelpTopics(){
   const query=signedIn ? E('helpSearch').value.trim().toLocaleLowerCase('ru') : '';
   const topics=signedIn ? HELP_TOPICS : ACCESS_TOPICS;
   const found=topics.filter(x=>(x.q+' '+x.a).toLocaleLowerCase('ru').includes(query));
   E('helpTopics').innerHTML=found.length?found.map((x,i)=>'<details '+(query&&i===0?'open':'')+'><summary>'+esc(x.q)+'</summary><div class="help-answer">'+esc(x.a)+'</div></details>').join(''):'<div class="help-answer">По этому запросу подсказки нет. Отправьте вопрос во вкладке «Написать в поддержку».</div>';
  }
  let sendingSupport=false,supportRequestId=null,supportFingerprint='';
  async function sendSupportTicket(){
   if(sendingSupport||E('helpContact').classList.contains('hide')||!E('helpContact').reportValidity())return;
   const version=scopeVersion;
   sendingSupport=true;const btn=E('supportSendBtn');btn.disabled=true;
   const status=E('supportResult');status.classList.remove('error');status.textContent='Отправляем обращение…';
   const payload={category:E('supportCategory').value,title:E('supportTitle').value.trim(),message:E('supportMessage').value.trim(),email:E('supportEmail').value.trim(),pointCode:E('supportPoint').value.trim().toLowerCase(),website:E('supportWebsite').value};
   try{
    const context=await supportContext(),fingerprint=JSON.stringify([payload,context.scope]);
    if(version!==scopeVersion)return;
    if(!supportRequestId||supportFingerprint!==fingerprint){supportRequestId=crypto.randomUUID();supportFingerprint=fingerprint}
    const result=await support.request('supportSubmit',{...payload,requestId:supportRequestId},context);
    if(version!==scopeVersion)return;
    status.textContent=result.ticketId?'Обращение №'+result.ticketId.slice(0,8)+' сохранено. Ответ читайте во вкладке «Мои обращения».':'Обращение принято.';
    E('supportTitle').value='';E('supportMessage').value='';supportRequestId=null;
   }catch(e){
    if(version!==scopeVersion)return;
    if(e.status===401){
     setHelpSignedIn(false);
    }else{
     status.classList.add('error');status.textContent='Не удалось отправить: '+e.message;
    }
   }
   finally{sendingSupport=false;btn.disabled=false}
  }
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!E('helpOverlay').classList.contains('hide'))closeHelp()});

  async function supportContext(){
   const version = scopeVersion;
   const pointId = E('app').classList.contains('hide') ? null : getPoint()?.id;
   const { data, error } = await accountClient.auth.getSignedInSession();
   if (version !== scopeVersion) throw Error('Сеанс изменился. Откройте помощь снова.');
   if (error) throw error;
   const accountId = data.session?.user.id;
   if (!accountId) {
    setHelpSignedIn(false);
    throw Object.assign(Error(signInMessage), { status: 401 });
   }
   return pointId ? { pointId, scope: accountId + ':' + pointId } : { scope: accountId };
  }
  const userSupport=support.mount({root:E('helpTickets'),context:supportContext});
  function reset(){
    scopeVersion++;
    userSupport.reset();
    E('supportResult').textContent = '';
    if (activeTab !== 'guide' && !E('helpOverlay').classList.contains('hide')) setHelpTab('guide');
  }
  function setHelpSignedIn(value){
    if (signedIn === value) return;
    signedIn = value;
    onSignInChange(value);
    const title = value ? 'Помощник и поддержка' : 'Как войти и начать работу';
    const headerLabel = value ? 'Помощник и поддержка' : 'Вход и доступ';
    E('helpTitle').textContent = title;
    const header = E('helpHeader');
    header.setAttribute('aria-label', headerLabel);
    header.classList.toggle('help-access-link', !value);
    E('helpHeaderLabel').textContent = headerLabel;
    E('helpFab').classList.toggle('hide', !value);
    for (const element of E('helpOverlay').querySelectorAll('[data-help-signed-in]')) {
      element.classList.toggle('hide', !value);
    }
    E('helpContact').reset();
    reset();
    if (!E('helpOverlay').classList.contains('hide')) {
      renderHelpTopics();
      if (!value) E('helpClose').focus();
    }
  }
  accountClient.auth.onAuthStateChange((event, session) => {
    if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT') return;
    if (signedIn !== Boolean(session)) {
      setHelpSignedIn(Boolean(session));
    } else {
      E('helpContact').reset();
      reset();
    }
  });

  return { closeHelp, openHelp, renderHelpTopics, reset, sendSupportTicket, setHelpSignedIn, setHelpTab };
}
