// Regression tests for the shared shift-removal handler.
// Accounts, shifts and API results are synthetic.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {join}=require('node:path');

const source=join(__dirname,'..','..','frontend','src');
const controller=fs.readFileSync(join(source,'app','workspace.js'),'utf8');
assert.match(fs.readFileSync(join(source,'features','schedule','Calendar.jsx'),'utf8'),/className="remove-btn"\s+onClick=\{\(\)\s*=>\s*removeShift\(shift\.id\)\}/);
assert.match(fs.readFileSync(join(source,'styles','app.css'),'utf8'),/#previewConfirmation\{z-index:400\}/);
assert.match(fs.readFileSync(join(source,'app','AppPage.jsx'),'utf8'),/actions\.settleConfirmation\(true\)/);

function harness(){
 const a=controller.indexOf('async function mutate(action,p){');
 const b=controller.indexOf('function showAssignmentError(message){',a);
 const c=controller.indexOf('async function removeShift(id){',b);
 const d=controller.indexOf('function paid(',c);
 assert.ok(a>=0&&b>a&&c>b&&d>c,'Missing shift handlers in workspace.js');
 const shift={id:'sample-shift',employee:'Тестовый сотрудник',date:'2026-10-22',start:'10:00',end:'15:00',position:0};
 const point={id:'synthetic-point',role:'point_admin',version:3,schedule:[shift]};
 const notices=[], calls=[], confirms=[];
 const context={
  s:point,pointRevision:1,mutateBusy:false,
  appNotice:(s)=>{notices.push(s)},
  appConfirm:async(text)=>{confirms.push(text);return context.accept},
  accept:true,
  api:async(action,p)=>{calls.push({action,p});if(context.apiError)throw context.apiError;
    return {company:{...context.s,version:context.s.version+1,schedule:context.s.schedule.filter(x=>x.id!==p.id)}}},
  normalize:v=>v,draw:()=>{context.draws++},draws:0,
  syncLabel:()=>{},syncClock:()=> '00:00',
  E:(id)=>{if(id==='status')return context.status;if(id==='assignmentError')return context.error;throw Error('Unexpected DOM id '+id)},
  status:{textContent:''},error:{textContent:''},
  syncNow:async()=>{context.refreshes++},refreshes:0,
  showAssignmentError:()=>{},closeAssignment:()=>{},renderMemberAccess:()=>{},
  console
 };
 vm.createContext(context);
 vm.runInContext(controller.slice(a,b)+'\n'+controller.slice(c,d)+'\nthis.removeShiftTest=removeShift;',context);
 return {context,notices,calls,confirms};
}

async function check(){
 let v=harness();
 await v.context.removeShiftTest('sample-shift');
 assert.equal(v.calls.length,1);
 assert.equal(v.calls[0].action,'remove');
 assert.equal(v.calls[0].p.id,'sample-shift');
 assert.equal(v.calls[0].p.pointId,'synthetic-point');
 assert.equal(v.calls[0].p.expectedVersion,3);
 assert.equal(v.context.s.schedule.length,0);
 assert.equal(v.context.draws,1);
 assert.match(v.confirms[0],/Тестовый сотрудник.*2026-10-22/);
 assert.ok(v.notices.some(x=>/Смена снята/.test(x)));
 assert.equal(v.context.mutateBusy,false);

 v=harness();v.context.accept=false;
 await v.context.removeShiftTest('sample-shift');
 assert.equal(v.calls.length,0,'Cancel must not reach API');

 v=harness();v.context.s.role='staff';
 await v.context.removeShiftTest('sample-shift');
 assert.equal(v.calls.length,0,'Ordinary staff must not remove shifts');
 assert.match(v.notices.at(-1),/владелец и администратор/);

 v=harness();v.context.mutateBusy=true;
 await v.context.removeShiftTest('sample-shift');
 assert.equal(v.calls.length,0);
 assert.match(v.notices.at(-1),/Другое изменение/);

 v=harness();v.context.apiError=Error('График изменился на другом устройстве. Обновите страницу');
 await v.context.removeShiftTest('sample-shift');
 assert.equal(v.context.s.schedule.length,1,'Failed save must not delete local record');
 assert.equal(v.context.refreshes,1,'Conflict must refresh schedule');
 assert.ok(v.notices.some(x=>/Не удалось снять смену/.test(x)));
 assert.equal(v.context.mutateBusy,false);

 v=harness();v.context.apiError=Error('Сервер временно недоступен');
 await v.context.removeShiftTest('sample-shift');
 assert.equal(v.context.refreshes,0);
 assert.equal(v.context.s.schedule.length,1);
 assert.ok(v.notices.some(x=>/Не удалось снять смену/.test(x)));
 assert.equal(v.context.mutateBusy,false);

 v=harness();
 await v.context.removeShiftTest('stale-shift');
 assert.equal(v.calls.length,0);
 assert.equal(v.context.refreshes,1);
 console.log('Admin shift removal confirmation, save, cancel, conflicts and staff access PASS');
}
check().catch(e=>{console.error(e);process.exitCode=1});
