import { E } from '../../shared/dom.js';
import { iso, add, monday, esc, rub } from '../../shared/format.js';

export function createPayrollController({ state, api, draw, syncNow, syncLabel, syncClock, appConfirm, appNotice }) {
  function payrollData(){
   if(!state.point)return {rows:[],all:false};
   const from=monday(E('week').value||iso(new Date())),all=E('payrollWeek')?.value==='all';
   const end=add(from,6),shift=Array.isArray(state.point.schedule)?state.point.schedule:[];
   const source=all?shift:shift.filter(x=>x.date>=from&&x.date<=end);
   const names=[...new Set([...state.point.employees,...shift.map(x=>x.employee).filter(Boolean)])];
   const fines=state.point.payments?.__fines||{};
   const rows=names.map(name=>{
    const assigned=source.filter(x=>x.employee===name);
    const gross=Math.round(assigned.reduce((sum,x)=>sum+Number(x.pay||0),0)*100)/100;
    const fine=all?Object.entries(fines).reduce((sum,[k,v])=>sum+(k.endsWith('|'+name)?Number(v||0):0),0):Number(fines[from+'|'+name]||0);
    return {name,gross,fine,net:Math.round((gross-fine)*100)/100,shifts:assigned.filter(x=>x.kind==='shift'||x.kind==='half').length,hours:assigned.filter(x=>x.kind==='hour').reduce((sum,x)=>sum+(new Date('1970-01-01T'+x.end+':00')-new Date('1970-01-01T'+x.start+':00'))/3600000,0),};
   });
   return {rows,all,from,end};
  }
  async function changePayrollMode(select){
   if(!state.point||state.point.role!=='owner')return;
   const previous=state.point.config.payrollMode||'weekly',mode=select.value;
   if(mode===previous)return;
   if(state.saving){select.value=previous;return}
   state.saving=true;select.disabled=true;
   try{
    const response=await api('payrollMonthly',{operation:'mode',period:mode,employee:'',amount:null,expectedVersion:state.point.version});
    state.point={...state.point,config:response.result.config,version:Number(response.result.version)};
    E('payMode').value=mode;
    draw();
    syncLabel('Режим выплат сохранён · '+syncClock(),'ok');
    E('status').textContent='Система выплат изменена на '+(mode==='monthly'?'ежемесячную (аванс + зарплата)':'еженедельную');
   }catch(e){
    select.value=previous;
    E('status').textContent='Не удалось изменить режим выплат: '+String(e.message||e);
    E('payrollPeriod').textContent=E('status').textContent;
    syncLabel('Ошибка сохранения','error');
   }finally{state.saving=false;select.disabled=false}
  }
  function monthlyRows(){
   const month=E('payrollMonth').value||iso(new Date()).slice(0,7),paid=state.point.payments||{},adv=paid.__advances||{},fines=paid.__fines||{},schedule=state.point.schedule||[];
   const names=[...new Set([...state.point.employees,...schedule.map(x=>x.employee).filter(Boolean)])];
   return {month,rows:names.map(name=>{
    const gross=Math.round(schedule.filter(x=>x.employee===name&&x.date.startsWith(month)).reduce((v,x)=>v+Number(x.pay||0),0)*100)/100;
    const fine=Object.entries(fines).reduce((v,[k,n])=>v+(k.startsWith(month)&&k.endsWith('|'+name)?Number(n||0):0),0);
    const a=adv[month+'|'+name]||{amount:0},advancePaid=a.at?Number(a.amount||0):0;
    return {name,gross,fine,advance:a,advancePaid,net:Math.round((gross-fine-advancePaid)*100)/100,salary:paid['salary|'+month+'|'+name]};
   })};
  }
  function renderMonthlyPayroll(){
   const {month,rows}=monthlyRows();if(!E('payrollMonth').value)E('payrollMonth').value=month;
   E('payrollPeriod').textContent='За '+month+' · один аванс на сотрудника, итог за вычетом выплаченного аванса и штрафов';
   E('pay').innerHTML='<table class="paytable payroll-report"><thead><tr><th>Сотрудник</th><th>Начислено</th><th>Штрафы / возвраты</th><th>Аванс, ₽</th><th>К выплате</th><th>Закрытие</th></tr></thead><tbody>'+
   rows.map(x=>{const n=encodeURIComponent(x.name),a=x.advance;
   const advance=a.at?'<b>✓ Аванс выплачен '+rub(a.amount)+'</b><button class="small" data-schedule-click="monthlyAction" data-operation="advance_unpaid" data-employee="'+n+'">Отменить аванс</button>':'<button class="small" data-schedule-click="monthlyAction" data-operation="advance_paid" data-employee="'+n+'">Отметить аванс</button>';
   const salary=x.salary?'<b>✓ Зарплата выплачена '+rub(x.salary.amount)+'</b><button class="small" data-schedule-click="monthlyAction" data-operation="salary_unpaid" data-employee="'+n+'">Отменить отметку</button>':x.net>0?'<button class="small" data-schedule-click="monthlyAction" data-operation="salary_paid" data-employee="'+n+'">Выплачена зарплата</button>':'—';
   const paymentWarning=x.salary&&Math.abs(Number(x.salary.amount)-x.net)>.009?'<small class="payroll-warning">Сумма изменилась после выплаты — проверьте разницу</small>':'';
   return '<tr><td>'+esc(x.name)+'</td><td>'+rub(x.gross)+'</td><td><input type="number" step=".01" min="-1000000" max="1000000" class="fine-input" value="'+x.fine+'" data-employee="'+n+'" aria-label="Штраф или возврат '+esc(x.name)+'" data-schedule-change="saveMonthlyFine"></td><td><input type="number" min="0" max="1000000" step=".01" class="fine-input" value="'+Number(a.amount||0)+'" data-employee="'+n+'" aria-label="Аванс '+esc(x.name)+'" '+(a.at?'disabled':'data-schedule-change="saveAdvance"')+'>'+advance+'</td><td class="sum">'+rub(x.net)+'</td><td>'+salary+paymentWarning+'</td></tr>'}).join('')+
   '<tr class="payroll-total"><td>Общий фонд</td><td>'+rub(rows.reduce((a,x)=>a+x.gross,0))+'</td><td>'+rub(rows.reduce((a,x)=>a+x.fine,0))+'</td><td>'+rub(rows.reduce((a,x)=>a+x.advancePaid,0))+'</td><td class="sum">'+rub(rows.reduce((a,x)=>a+x.net,0))+'</td><td></td></tr></tbody></table>';
  }
  async function monthlyAction(op,encoded,amount=null){
   if(state.saving||!state.point||state.point.role!=='owner')return;
   const name=decodeURIComponent(encoded);
   if(op!=='advance'&&!await appConfirm('Подтвердить действие для '+name+'?'))return;
   state.saving=true;
   try{
    const response=await api('payrollMonthly',{operation:op,period:E('payrollMonth').value||iso(new Date()).slice(0,7),employee:name,amount,expectedVersion:state.point.version});
    state.point={...state.point,payments:response.result.payments,config:response.result.config,version:Number(response.result.version)};
    draw();syncLabel('Сохранено · '+syncClock(),'ok');
   }catch(e){E('status').textContent='Не сохранено: '+e.message;await syncNow(true)}
   finally{state.saving=false}
  }
  function saveMonthlyFine(input){
   const value=Number(input.value);
   if(!Number.isFinite(value)||Math.abs(value)>1000000||Math.abs(value*100-Math.round(value*100))>.001){appNotice('Штраф или возврат от −1 000 000 до 1 000 000 ₽');renderMonthlyPayroll();return}
   monthlyAction('fine',input.dataset.employee,value);
  }
  function saveAdvance(input){
   const value=Number(input.value);if(!Number.isFinite(value)||value<0||value>1000000||Math.abs(value*100-Math.round(value*100))>.001){appNotice('Введите сумму аванса до 1 000 000 ₽');renderMonthlyPayroll();return}
   monthlyAction('advance',input.dataset.employee,value);
  }
  function exportMonthlyPayroll(){
   const {month,rows}=monthlyRows(),data=[['Сотрудник','Начислено','Штрафы','Аванс выплачен','Остаток','Зарплата выплачена']];
   rows.forEach(x=>data.push([x.name,x.gross,x.fine,x.advancePaid,x.net,x.salary?'Да':'Нет']));
   const csv='\ufeff'+data.map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';')).join('\r\n');
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='Зарплата_'+month+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function renderPayroll(){
   if(!state.point||state.point.role!=='owner')return;
   const monthly=state.point.config.payrollMode==='monthly';E('payrollModeQuick').value=monthly?'monthly':'weekly';E('payrollTitle').textContent=monthly?'Ежемесячная зарплата':'Еженедельные выплаты';E('payrollSubtitle').textContent=monthly?'Начисления, аванс и окончательная выплата за месяц':'Начисления по назначенным сменам выбранной недели';E('payrollMonthBox').classList.toggle('hide',!monthly);E('payrollWeekBox').classList.toggle('hide',monthly);if(monthly){renderMonthlyPayroll();return}
   const {rows,all,from,end}=payrollData(),paid=state.point.payments||{},period=all?'all':from;
   E('payrollPeriod').textContent=all?'Сводка за весь период · начисления, штрафы и возвраты':'Неделя '+from+' — '+end+' · расчёт из графика';
   const total=rows.reduce((a,x)=>a+x.gross,0),fineTotal=rows.reduce((a,x)=>a+x.fine,0);
   const items=rows.map(x=>{
    const payment=paid[period+'|'+x.name],name=encodeURIComponent(x.name);
    const action=payment?'<span class="paidstatus">✓ Выплачено '+(payment.amount===undefined?'':rub(payment.amount))+'</span><button class="small" data-schedule-click="payrollMark" data-operation="unmark" data-employee="'+name+'">Снять отметку</button>':x.net>0?'<button class="small" data-schedule-click="payrollMark" data-operation="mark" data-employee="'+name+'">Отметить выплату</button>':'—';
    const warning=payment&&payment.amount!==undefined&&Math.abs(Number(payment.amount)-x.net)>.009?'<small class="payroll-warning">Начисление изменилось — проверьте разницу</small>':'';
    return '<tr data-gross="'+x.gross+'"><td>'+esc(x.name)+'</td><td>'+x.shifts+' / '+Number(x.hours.toFixed(2))+'</td><td>'+rub(x.gross)+'</td><td><input class="fine-input" type="number" step=".01" min="-1000000" max="1000000" value="'+x.fine+'" data-employee="'+name+'" data-schedule-input="previewPayrollFine" data-schedule-change="payrollFine"></td><td class="sum">'+rub(x.net)+'</td><td>'+action+warning+'</td></tr>';
   }).join('');
   E('pay').innerHTML='<table class="paytable payroll-report"><thead><tr><th>Сотрудник</th><th>Смен / часов</th><th>Начислено</th><th>Штраф / возврат</th><th>К выплате</th><th>Выплата</th></tr></thead><tbody>'+items+'<tr class="payroll-total"><td><b>Общий фонд зарплаты</b></td><td></td><td>'+rub(total)+'</td><td>'+rub(fineTotal)+'</td><td class="sum"><b>'+rub(total-fineTotal)+'</b></td><td></td></tr></tbody></table>';
  }
  function exportPayroll(){
   if(!state.point||state.point.role!=='owner')return;
   if(state.point.config.payrollMode==='monthly'){exportMonthlyPayroll();return}
   const {rows,all,from}=payrollData(),payments=state.point.payments||{},key=all?'all':from;
   const out=[['Сотрудник','Смены','Почасовая работа, ч','Начислено','Штраф / возврат','К выплате','Статус выплаты','Выплачено','Дата отметки']];
   for(const x of rows){const p=payments[key+'|'+x.name];out.push([x.name,x.shifts,Number(x.hours.toFixed(2)),x.gross,x.fine,x.net,p?'Выплачено':'Не выплачено',p?.amount??'',p?.at??''])}
   out.push(['Общий фонд','','',rows.reduce((a,x)=>a+x.gross,0),rows.reduce((a,x)=>a+x.fine,0),rows.reduce((a,x)=>a+x.net,0),'','','']);
   const text='\ufeff'+out.map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';')).join('\r\n');
   const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
   a.href=url;a.download='По_графику_зарплата_'+(all?'весь_период':from)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function payrollAction(operation,name,amount){
   if(!state.point||state.point.role!=='owner'||state.saving)return;
   state.saving=true;
   try{
    const response=await api('payrollWeekly',{week:E('payrollWeek').value==='all'?'all':monday(E('week').value),employee:name,operation,amount:amount===undefined?null:amount,expectedVersion:state.point.version});
    state.point={...state.point,payments:response.result.payments,version:Number(response.result.version)};
    renderPayroll();syncLabel('Сохранено · '+syncClock(),'ok');
   }catch(e){E('status').textContent='Ошибка сохранения: '+e.message}
   finally{state.saving=false}
  }
  function previewPayrollFine(input){
   const tr=input.closest('tr'),val=Number(input.value);
   if(!tr||!Number.isFinite(val))return;
   const gross=Number(tr.dataset.gross||0),net=Math.round((gross-val)*100)/100;
   const cells=tr.querySelectorAll('td');
   if(cells[4])cells[4].textContent=rub(net);
   const base=payrollData().rows,week=E('payrollWeek').value==='all'?'all':monday(E('week').value);
   let total=0,fineTotal=0;
   E('pay').querySelectorAll('tbody tr[data-gross]').forEach(row=>{
    const fine=Number(row.querySelector('.fine-input')?.value||0);
    total+=Number(row.dataset.gross||0);fineTotal+=fine;
   });
   const summary=E('pay').querySelector('.payroll-total');
   if(summary){const tds=summary.querySelectorAll('td');if(tds[3])tds[3].textContent=rub(fineTotal);if(tds[4])tds[4].textContent=rub(total-fineTotal)}
  }
  function payrollFine(input){
   const amount=Number(input.value),name=decodeURIComponent(input.dataset.employee);
   if(!Number.isFinite(amount)||Math.abs(amount)>1000000||Math.abs(amount*100-Math.round(amount*100))>.000001){
    appNotice('Введите сумму от -1 000 000 до 1 000 000 ₽');renderPayroll();return;
   }
   payrollAction('fine',name,amount);
  }
  async function payrollMark(operation,encoded){
   const name=decodeURIComponent(encoded);
   if(await appConfirm(operation==='mark'?'Подтвердить выплату сотруднику '+name+'?':'Снять отметку выплаты сотруднику '+name+'?'))payrollAction(operation,name);
  }

  function renderMyPay(){
   if(!state.point||state.point.role==='owner')return;
   const who=state.point.myEmployee||'',monthly=(state.point.config.payrollMode||'weekly')==='monthly';
   const week=monday(E('week').value||iso(new Date())),last=add(week,6),month=iso(new Date()).slice(0,7);
   const items=(state.point.schedule||[]).filter(x=>x.employee===who&&(monthly?x.date.startsWith(month):x.date>=week&&x.date<=last));
   const gross=items.reduce((sum,x)=>sum+Number(x.pay||0),0),fines=state.point.payments?.__fines||{},advances=state.point.payments?.__advances||{};
   const fine=monthly?Object.entries(fines).reduce((sum,[key,v])=>sum+(key.startsWith(month)&&key.endsWith('|'+who)?Number(v):0),0):Number(fines[week+'|'+who]||0);
   const adv=advances[month+'|'+who],advancePaid=monthly&&adv?.at?Number(adv.amount||0):0;
   const paid=monthly?state.point.payments?.['salary|'+month+'|'+who]:state.point.payments?.[week+'|'+who];
   E('myPayBody').innerHTML='<p class="formnote">'+esc(who)+' · '+(monthly?'Месяц '+month:'Неделя '+week+' — '+last)+'</p>'+
   '<div class="metrics" style="grid-template-columns:repeat(2,minmax(0,1fr))">'+
   '<div class="metric"><span class="metric-label">Мои смены</span><strong>'+items.length+'</strong></div>'+
   '<div class="metric"><span class="metric-label">Начислено</span><strong>'+rub(gross)+'</strong></div></div>'+
   '<p><b>Корректировки:</b> '+rub(fine)+(monthly?' · <b>Выплаченный аванс:</b> '+rub(advancePaid):'')+'</p>'+
   '<p><b>Остаток:</b> '+rub(gross-fine-advancePaid)+'</p>'+
   '<p class="formnote">'+(paid?'✓ Выплата отмечена владельцем.':'Выплата пока не отмечена.')+'</p>';
  }

  return {
    changePayrollMode, exportPayroll, monthlyAction, payrollFine, payrollMark,
    previewPayrollFine, renderMyPay, renderPayroll, saveAdvance, saveMonthlyFine,
  };
}
