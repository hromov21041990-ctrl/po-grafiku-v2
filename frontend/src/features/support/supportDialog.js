import accountClient from '../auth/account.js';
import { E } from '../../shared/dom.js';
import { esc } from '../../shared/format.js';
import * as support from './support.js';

export function createSupportDialog(getWorkspace) {
  const HELP_TOPICS=[
   {q:"Как начать работу владельцу?",a:"1. Зарегистрируйте аккаунт владельца по электронной почте и подтвердите email из письма.\n2. Войдите как владелец и откройте «Мои точки».\n3. Создайте точку: укажите график, число мест в смене, сотрудников и ставки.\n4. Выберите её из списка и назначайте сотрудников в календаре."},
   {q:"Как добавить вторую точку?",a:"Войдите по email владельца, нажмите «Мои точки» и выберите «Добавить точку». У каждой точки свой код и настройки. Сотрудники входят по коду точки, личному логину и паролю."},
   {q:"Как назначить сотрудника на смену?",a:"В разделе «График» найдите свободное место и нажмите «+ Назначить». Выберите сотрудника, вид оплаты, начало и окончание работы, затем сохраните. На занятом месте будет показано имя сотрудника."},
   {q:"Как отменить назначение?",a:"Владелец открывает нужную неделю и нажимает «Снять запись» возле занятой смены. Сотрудники не могут снимать чужие назначения: для изменения обратитесь к владельцу."},
   {q:"Как изменить сотрудников и ставки?",a:"Войдите как владелец. Откройте «Настройки точки» → измените список сотрудников, рабочие дни, число мест и ставки → нажмите «Сохранить настройки». Ранее назначенные смены отображаются в графике."},
   {q:"Как считаются начисления и выплаты?",a:"Выплаты доступны владельцу в разделе «Еженедельные выплаты». При назначении смены выбирается ставка за смену или почасовая. Начисление попадает в выбранную неделю. После фактической оплаты нажмите «Отметить выплату». Перед выплатой проверьте часы и суммы."},
   {q:"Как сотрудники входят в приложение?",a:"На экране входа выберите роль «Сотрудник». Введите код точки, личный логин и временный пароль, которые сообщил владелец. При первом входе создайте собственный пароль. У каждого сотрудника свой личный логин и пароль. Администратор назначает смены, обычный сотрудник просматривает график и только свои начисления."},
   {q:"Не могу войти или забыл пароль",a:"Владелец входит по email и паролю аккаунта. Если забыли пароль, нажмите «Забыли пароль владельца?» — письмо со ссылкой восстановления придёт на email.\nСотруднику нужны код точки, личный логин и пароль. Если не получается, запросите их у владельца. Никогда не отправляйте пароли в поддержку."},
   {q:"Почему график не обновился на другом телефоне?",a:"Все устройства одной точки используют общую базу. При открытом приложении проверка выполняется примерно каждые 20 секунд, а также после возвращения во вкладку. Нажмите «↻ Обновить», если хотите проверить немедленно. Убедитесь, что оба устройства вошли в одну точку."},
   {q:"Что делать, если появилась ошибка?",a:"Сначала проверьте интернет и нажмите «↻ Обновить». Если ошибка повторяется, откройте «Написать в поддержку», выберите «Ошибка в работе», укажите действие и текст ошибки. Не присылайте пароли, резервные коды или личные данные сотрудников."},
   {q:"Как предложить улучшение во время бета-теста?",a:"Откройте вкладку «Написать в поддержку», выберите «Предложение» и опишите, какую задачу хотите решать удобнее. Каждое обращение сохраняется для команды проекта; указанный email нужен для обратной связи."}
  ];
  function openHelp(tab='guide'){
   E('helpOverlay').classList.remove('hide');
   document.body.classList.add('help-open');
   setHelpTab(tab);
   const { point } = getWorkspace();
   const email=point?E('emailLogin').value.trim():E('emailLogin').value.trim()||E('ownerEmail').value.trim();
   if(email&&!E('supportEmail').value)E('supportEmail').value=email;
   if(point?.code&&!E('app').classList.contains('hide'))E('supportPoint').value=point.publicCode||point.code;
   E('helpGuideTab').focus();
  }
  function closeHelp(){E('helpOverlay').classList.add('hide');document.body.classList.remove('help-open')}
  function setHelpTab(tab){
   for(const [key,id] of [['guide','helpGuide'],['contact','helpContact'],['tickets','helpTickets']]){
    E(id).classList.toggle('hide',tab!==key);
    E(id+'Tab').setAttribute('aria-selected',String(tab===key));
   }
   if(tab==='guide')renderHelpTopics();
   if(tab==='tickets')userSupport.load();
  }
  function renderHelpTopics(){
   const query=E('helpSearch').value.trim().toLocaleLowerCase('ru');
   const found=HELP_TOPICS.filter(x=>(x.q+' '+x.a).toLocaleLowerCase('ru').includes(query));
   E('helpTopics').innerHTML=found.length?found.map((x,i)=>'<details '+(query&&i===0?'open':'')+'><summary>'+esc(x.q)+'</summary><div class="help-answer">'+esc(x.a)+'</div></details>').join(''):'<div class="help-answer">По этому запросу подсказки нет. Отправьте вопрос во вкладке «Написать в поддержку».</div>';
  }
  let sendingSupport=false,supportRequestId=null,supportFingerprint='';
  async function sendSupportTicket(){
   if(sendingSupport||!E('helpContact').reportValidity())return;
   sendingSupport=true;const btn=E('supportSendBtn');btn.disabled=true;
   const status=E('supportResult');status.classList.remove('error');status.textContent='Отправляем обращение…';
   const payload={category:E('supportCategory').value,title:E('supportTitle').value.trim(),message:E('supportMessage').value.trim(),email:E('supportEmail').value.trim(),pointCode:E('supportPoint').value.trim().toLowerCase(),website:E('supportWebsite').value};
   try{
    const context=await supportContext(),fingerprint=JSON.stringify([payload,context.scope]);
    if(!supportRequestId||supportFingerprint!==fingerprint){supportRequestId=crypto.randomUUID();supportFingerprint=fingerprint}
    const result=await support.request('supportSubmit',{...payload,requestId:supportRequestId},context);
    status.textContent=result.ticketId?'Обращение №'+result.ticketId.slice(0,8)+' сохранено. Ответ читайте во вкладке «Мои обращения».':'Обращение принято.';
    E('supportTitle').value='';E('supportMessage').value='';supportRequestId=null;
   }catch(e){status.classList.add('error');status.textContent='Не удалось отправить: '+e.message}
   finally{sendingSupport=false;btn.disabled=false}
  }
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!E('helpOverlay').classList.contains('hide'))closeHelp()});

  async function supportContext(){
   const { point, token } = getWorkspace();
   if(point&&token&&!E('app').classList.contains('hide'))return {appToken:token,scope:token};
   const result=accountClient?await accountClient.auth.getSession():null;
   const session=result?.data?.session;
   return session?{scope:session.user.id}:{};
  }
  const userSupport=support.mount({root:E('helpTickets'),context:supportContext,active:()=>!E('helpOverlay').classList.contains('hide')&&!E('helpTickets').classList.contains('hide')});
  accountClient?.auth.onAuthStateChange(()=>userSupport.reset());

  return { closeHelp, openHelp, renderHelpTopics, reset: () => userSupport.reset(), sendSupportTicket, setHelpTab };
}
