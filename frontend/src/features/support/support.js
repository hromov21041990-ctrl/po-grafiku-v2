/* Internal support UI. Ticket text is always escaped; credentials never appear
   in DOM, URLs, analytics, browser content storage, or console output. */
const endpoint='/api/support';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dates=v=>v?new Date(v).toLocaleString('ru-RU',{timeZone:'Asia/Yekaterinburg',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
const statuses={new:'Новое',in_progress:'В работе',resolved:'Закрыто'},categories={bug:'Ошибка',question:'Вопрос',idea:'Предложение',access:'Доступ'};
async function request(action,fields={},context={}){const {pointId}=context;
const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields,...(pointId?{pointId}:{})}),signal:AbortSignal.timeout(20000)});
const result=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(Error(result.error||'Поддержка временно недоступна.'),{status:response.status});return result}
function mount({root,admin=false,context}){
const prefix=admin?'admin':'support';let revision=0,contextKey='',offset=0,total=0,selected=null,events=[],eventTotal=0,replyId=null,replyFingerprint='',busy=false;
root.classList.add('support-inbox');
root.innerHTML=`<h2>${admin?'Обращения пользователей':'Мои обращения'}</h2><p class="support-hint">${admin?'Выберите обращение, чтобы посмотреть переписку и ответить.':'Ответы команды появятся здесь.'} Время — Екатеринбург.</p><div class="support-toolbar"><label>Статус<select data-filter="status"><option value="">Все статусы</option>${Object.entries(statuses).map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label><label>Тип<select data-filter="category"><option value="">Все типы</option>${Object.entries(categories).map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label>${admin?'<label>ID точки<input data-filter="point" maxlength="32" placeholder="ID точки"></label><label>С даты<input type="date" data-filter="from"></label>':''}<label>Тема или полный номер<input type="search" data-filter="search" maxlength="120" placeholder="Найти обращение"></label><button type="button" data-action="refresh">Обновить</button></div><p class="support-notice support-hidden" role="status"></p><div class="support-list"></div><div class="support-pagination"><button type="button" data-action="prev">←</button><span></span><button type="button" data-action="next">→</button></div><div class="support-detail support-hidden"></div>`;
const el=s=>root.querySelector(s),notice=el('.support-notice'),detail=el('.support-detail');
function status(text,error=false){notice.textContent=text;notice.classList.toggle('error',error);notice.classList.toggle('support-hidden',!text)}
function reset(){revision++;contextKey='';selected=null;events=[];el('.support-list').replaceChildren();detail.replaceChildren();detail.classList.add('support-hidden');status('');offset=0;replyId=null}
async function ctx(prepared){const before=revision,c=prepared??await context();if(before!==revision)throw Error('Сеанс изменился. Обновите список.');if(contextKey&&contextKey!==c.scope)reset();contextKey=c.scope;return c}
function filters(){return Object.fromEntries([...root.querySelectorAll('[data-filter]')].map(n=>[n.dataset.filter,n.value.trim()]))}
async function load(context){try{const c=await ctx(context),version=++revision;status('Загружаем обращения…');const result=await request(prefix+'List',{...filters(),offset},c);if(version!==revision)return;total=result.total;el('.support-list').innerHTML=result.tickets.map(t=>`<button type="button" class="support-card" data-ticket="${esc(t.id)}"><span class="support-meta"><span>№${esc(t.id.slice(0,8))} · ${dates(t.created_at)}</span><span>ID точки: ${esc(t.company_code||'не указан')}</span><span>${esc(categories[t.category]||t.category)}</span><span class="support-pill ${esc(t.status)}">${esc(statuses[t.status])}</span></span><strong>${esc(t.title)}</strong><span class="support-preview">${esc(t.message.slice(0,180))}${t.message.length>180?'…':''}</span></button>`).join('')||'<p class="support-hint">Обращений по выбранным условиям нет.</p>';
el('.support-pagination span').textContent=total?`${offset+1}–${Math.min(offset+25,total)} из ${total}`:'0 обращений';el('[data-action="prev"]').disabled=offset===0;el('[data-action="next"]').disabled=offset+25>=total;status('');
}catch(e){status(e.message,true);if(e.status===401||e.status===403){el('.support-list').replaceChildren();detail.replaceChildren();detail.classList.add('support-hidden')}}}
function renderDetail(){const t=selected;if(!t)return;detail.classList.remove('support-hidden');detail.innerHTML=`<button type="button" data-action="close">← К списку</button><h3>${esc(t.title)}</h3><p class="support-meta">№${esc(t.id)} · ${dates(t.created_at)}<br>ID точки: ${esc(t.company_code||'не указан')} · ${esc(statuses[t.status])}${admin?'<br>Email: '+esc(t.contact_email):''}</p><div class="support-body">${esc(t.message)}</div><h3>История</h3>${events.length<eventTotal?'<button type="button" data-action="older">Показать ранние сообщения</button>':''}<div class="support-history">${events.map(e=>`<div class="support-event ${esc(e.sender)}"><small>${e.sender==='admin'?'Команда поддержки':e.sender==='user'?'Пользователь':'Система'} · ${dates(e.created_at)}</small><div class="support-body">${esc(e.kind==='created'?'Обращение создано':e.kind==='status'?'Статус: '+statuses[e.status]:e.body)}</div></div>`).join('')}</div><form class="support-reply"><label>Сообщение<textarea maxlength="4000" ${admin?'':'required'} placeholder="Не указывайте пароли, токены или коды восстановления"></textarea></label>${admin?`<label>Статус<select class="support-status-select">${Object.entries(statuses).map(([v,n])=>`<option value="${v}" ${v===t.status?'selected':''}>${n}</option>`).join('')}</select></label>`:''}<p class="support-hint">${admin?'Ответ будет показан пользователю на сайте. Автоматическая отправка на email не подключена.':'Не сообщайте пароли и коды доступа даже по просьбе в переписке.'}</p><p class="support-reply-result" role="status"></p><div class="support-toolbar"><button class="primary" type="submit">${t.status==='resolved'&&!admin?'Отправить и возобновить':'Сохранить'+(admin?' ответ / статус':' сообщение')}</button><button type="button" data-action="reload-ticket">Обновить историю</button></div></form>`;
detail.querySelector('form').onsubmit=send;
}
async function read(id){try{const c=await ctx(),version=++revision;status('Открываем обращение…');const r=await request(prefix+'Read',{ticketId:id},c);if(version!==revision)return;selected=r.ticket;events=r.events;eventTotal=r.eventTotal;replyId=null;renderDetail();status('')}catch(e){status(e.message,true)}}
async function send(e){
  e.preventDefault();
  if (busy || !selected) return;
  const form = e.currentTarget;
  const button = form.querySelector('[type=submit]');
  const result = form.querySelector('.support-reply-result');
  const ticket = selected;
  const version = revision;
  const message = form.querySelector('textarea').value.trim();
  const choice = form.querySelector('select')?.value;
  const nextStatus = choice === ticket.status ? undefined : choice;
  if (!message && !nextStatus) {
    result.textContent = admin ? 'Введите ответ или измените статус.' : 'Введите сообщение.';
    result.classList.add('error');
    return;
  }
  busy = true;
  button.disabled = true;
  try {
    const c = await ctx();
    if (version !== revision) return;
    const fingerprint = JSON.stringify([ticket.id, message, nextStatus]);
    if (fingerprint !== replyFingerprint || !replyId) {
      replyId = crypto.randomUUID();
      replyFingerprint = fingerprint;
    }
    result.classList.remove('error');
    result.textContent = 'Сохраняем…';
    await request(prefix+'Reply', {ticketId:ticket.id,message,status:nextStatus,requestId:replyId}, c);
    if (version !== revision) return;
    await read(ticket.id);
    await load();
  } catch (error) {
    if (version === revision) {
      result.textContent = error.message;
      result.classList.add('error');
    }
  } finally {
    busy = false;
    button.disabled = false;
  }
}
root.addEventListener('click',async e=>{const ticket=e.target.closest('[data-ticket]');if(ticket){if(selected&&detail.querySelector('textarea')?.value.trim()){status('Сначала отправьте сообщение или закройте текущую карточку.',true);return}await read(ticket.dataset.ticket);return}const a=e.target.closest('[data-action]')?.dataset.action;if(!a)return;if(a==='refresh'){await load();return}if(a==='prev'||a==='next'){offset=Math.max(0,offset+(a==='next'?25:-25));await load()}if(a==='close'){selected=null;detail.replaceChildren();detail.classList.add('support-hidden');await load()}if(a==='reload-ticket'){const draft=detail.querySelector('textarea').value,choice=detail.querySelector('select')?.value;const requested=choice!==selected.status?choice:undefined;await read(selected.id);const input=detail.querySelector('textarea');if(input)input.value=draft;if(requested&&detail.querySelector('select'))detail.querySelector('select').value=requested}if(a==='older'){try{const c=await ctx(),id=selected.id,version=revision,draft=detail.querySelector('textarea').value,choice=detail.querySelector('select')?.value;const r=await request(prefix+'Read',{ticketId:id,eventOffset:events.length},c);if(version!==revision)return;events=[...r.events,...events];eventTotal=r.eventTotal;renderDetail();detail.querySelector('textarea').value=draft;if(choice&&detail.querySelector('select'))detail.querySelector('select').value=choice}catch(error){status(error.message,true)}}});
root.querySelectorAll('select[data-filter],input[type=date]').forEach(n=>n.onchange=()=>{offset=0;load()});
root.querySelectorAll('input[data-filter]').forEach(n=>n.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();offset=0;load()}}));
return{load,reset};
}
export { request, mount };
