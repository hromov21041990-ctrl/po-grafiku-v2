import { E } from '../../shared/dom.js';
import { esc } from '../../shared/format.js';

export function createPointSettings({ getPoint, mutate }) {
  let editVersion = null;

  function days(id) {
    return [...E(id).querySelectorAll('input:checked')].map(input => Number(input.value));
  }

  function dayUI(id, checked) {
    const labels = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    E(id).innerHTML = labels.map((label, index) =>
      '<label style="display:inline-block"><input type="checkbox" value="' + index + '" '
      + (checked.includes(index) ? 'checked' : '') + '>' + label + '</label> '
    ).join('');
  }

  function list(id) {
    return E(id).value.split('\n').map(text => text.trim()).filter(Boolean);
  }

  function namesFill() {
    const names = list('names');
    const count = Math.min(50, Math.max(1, Number(E('count').value) || 1));
    E('names').value = Array.from({ length: count }, (_, index) => names[index] || 'Сотрудник ' + (index + 1)).join('\n');
    renderCreateEmployeeRoles();
  }

  function initializePointForm() {
    dayUI('days', [0, 1, 2, 3, 4, 5, 6]);
    namesFill();
    addCreateJobRole();
    E('count').addEventListener('change', namesFill);
  }

  function createPointPayload() {
    return {
      name: E('name').value,
      employees: list('names'),
      config: {
        positions: Number(E('positions').value),
        opens: E('opens').value,
        closes: E('closes').value,
        days: days('days'),
        payrollMode: E('createPayMode').value,
      },
      ...createRolePayload(),
    };
  }

  function loadPointSettings() {
    const point = getPoint();
    editVersion = point.version;
    E('editName').value = point.name;
    E('editPositions').value = point.config.positions;
    E('editOpens').value = point.config.opens;
    E('editCloses').value = point.config.closes;
    E('editNames').value = point.employees.join('\n');
    E('payMode').value = point.config.payrollMode || 'weekly';
    renderJobRoles();
    dayUI('editDays', point.config.days);
  }

  function addCreateJobRole(){
   const root=E('createJobRoles'),row=document.createElement('div');
   row.className='job-entry';row.dataset.id='role-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
   row.innerHTML='<input class="job-name" maxlength="80" placeholder="Должность" aria-label="Название должности">'+
   '<input class="job-shift" type="number" min="1" step=".01" placeholder="₽ / смена" aria-label="Ставка за смену">'+
   '<input class="job-half" type="number" min="1" step=".01" placeholder="₽ / полсмены" aria-label="Ставка за полсмены">'+
   '<input class="job-hour" type="number" min="1" step=".01" placeholder="₽ / час" aria-label="Ставка за час">'+
   '<button type="button" aria-label="Удалить должность">×</button>';
   row.querySelector('button').onclick=()=>{row.remove();renderCreateEmployeeRoles()};
   row.querySelectorAll('input').forEach(el=>el.addEventListener('input',renderCreateEmployeeRoles));
   root.appendChild(row);renderCreateEmployeeRoles();
  }
  function renderCreateEmployeeRoles(){
   const container=E('createEmployeeRoles');if(!container)return;
   const previous=Object.fromEntries([...container.querySelectorAll('select')].map(x=>[x.dataset.name,x.value]));
   const roles=[...E('createJobRoles').querySelectorAll('.job-entry')].map(x=>({id:x.dataset.id,name:x.querySelector('.job-name').value.trim()})).filter(x=>x.name);
   container.innerHTML=list('names').map(name=>'<div class="mapping-row"><span>'+esc(name)+'</span><select data-name="'+esc(name)+'"><option value="">Выберите должность</option>'+roles.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+'</option>').join('')+'</select></div>').join('');
   container.querySelectorAll('select').forEach(x=>{if(previous[x.dataset.name]&&[...x.options].some(o=>o.value===previous[x.dataset.name]))x.value=previous[x.dataset.name]});
  }
  function createRolePayload(){
   const roles=[...E('createJobRoles').querySelectorAll('.job-entry')].map(x=>({id:x.dataset.id,name:x.querySelector('.job-name').value.trim(),shift:Number(x.querySelector('.job-shift').value),half:Number(x.querySelector('.job-half').value),hour:Number(x.querySelector('.job-hour').value)}));
   if(!roles.length||roles.some(x=>x.name.length<2||!['shift','half','hour'].every(k=>Number.isFinite(x[k])&&x[k]>0&&x[k]<=1000000)))throw Error('Добавьте должность и заполните три ставки.');
   const mapping=Object.fromEntries([...E('createEmployeeRoles').querySelectorAll('select')].filter(x=>x.value).map(x=>[x.dataset.name,x.value]));
   if(Object.keys(mapping).length!==list('names').length)throw Error('Выберите должность каждому сотруднику.');
   return {jobRoles:roles,employeeRoles:mapping,rates:{shift:roles[0].shift,half:roles[0].half,hour:roles[0].hour}};
  }
  function roleListFromForm(){
   return [...E('editJobRoles').querySelectorAll('.job-entry')].map(el=>({id:el.dataset.id,name:el.querySelector('.job-name').value.trim(),shift:Number(el.querySelector('.job-shift').value),half:Number(el.querySelector('.job-half').value),hour:Number(el.querySelector('.job-hour').value)}));
  }
  function addJobRoleRow(role){
   const r=role||{id:'job-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),name:'',shift:'',hour:''};
   const wrap=document.createElement('div');wrap.className='job-entry';wrap.dataset.id=r.id;
   wrap.innerHTML='<input class="job-name" maxlength="80" placeholder="Название должности" aria-label="Название должности">'+
   '<input class="job-shift" type="number" min="1" max="1000000" step="0.01" placeholder="₽ / смена" aria-label="Ставка за смену">'+
   '<input class="job-half" type="number" min="1" max="1000000" step="0.01" placeholder="₽ / полсмены" aria-label="Ставка за полсмены">'+
   '<input class="job-hour" type="number" min="1" max="1000000" step="0.01" placeholder="₽ / час" aria-label="Ставка за час">'+
   '<button type="button" title="Удалить должность">×</button>';
   wrap.querySelector('.job-name').value=r.name;
   wrap.querySelector('.job-shift').value=r.shift;
   wrap.querySelector('.job-half').value=r.half??Number((Number(r.shift)/2).toFixed(2));
   wrap.querySelector('.job-hour').value=r.hour;
   wrap.querySelector('button').onclick=()=>{wrap.remove();renderEmployeeRoleMapping()};
   wrap.querySelectorAll('input').forEach(el=>el.addEventListener('input',()=>renderEmployeeRoleMapping()));
   E('editJobRoles').appendChild(wrap);
   renderEmployeeRoleMapping();
  }
  function renderJobRoles(){
   E('editJobRoles').innerHTML='';
   (getPoint().jobRoles||[]).forEach(r=>addJobRoleRow(r));
   renderEmployeeRoleMapping(true);
  }
  function renderEmployeeRoleMapping(reset=false){
   const roles=roleListFromForm().filter(r=>r.name);
   const container=E('editEmployeeRoles');
   const selected=reset?{}:Object.fromEntries([...container.querySelectorAll('select')].map(x=>[x.dataset.name,x.value]));
   const names=list('editNames');
   container.innerHTML=names.map(n=>'<div class="mapping-row"><span>'+esc(n)+'</span><select data-name="'+esc(n)+'"><option value="">Без должности</option>'+
   roles.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+'</option>').join('')+'</select></div>').join('');
   container.querySelectorAll('select').forEach(el=>{
    const roleId=selected[el.dataset.name]??getPoint().employeeRoles[el.dataset.name]??'';
    if([...el.options].some(o=>o.value===roleId))el.value=roleId;
   });
  }
  function collectJobRoles(){
   const roles=roleListFromForm(),names=list('editNames');
   if(roles.some(r=>r.name.length<2||!Number.isFinite(r.shift)||r.shift<=0||!Number.isFinite(r.half)||r.half<=0||!Number.isFinite(r.hour)||r.hour<=0))throw Error('Заполните название и обе ставки для каждой должности либо удалите пустую строку.');
   if(new Set(roles.map(r=>r.name.toLocaleLowerCase('ru'))).size!==roles.length)throw Error('Названия должностей должны быть уникальными.');
   if(names.length<1)throw Error('Добавьте хотя бы одного сотрудника.');
   return roles;
  }
  function collectEmployeeRoles(){
   return Object.fromEntries([...E('editEmployeeRoles').querySelectorAll('select')].filter(el=>el.value).map(el=>[el.dataset.name,el.value]));
  }

  function savePointSettings() {
    const point = getPoint();
    if (editVersion !== point.version) {
      E('status').textContent = 'Данные точки изменились. Закройте настройки и откройте снова.';
      return;
    }
    try {
      const roles = collectJobRoles();
      const mapping = collectEmployeeRoles();
      const payrollMode = E('payMode').value;
      if (!['weekly', 'monthly'].includes(payrollMode)) throw Error('Выберите период выплаты');
      mutate('settings', {
        name: E('editName').value,
        employees: list('editNames'),
        config: {
          positions: Number(E('editPositions').value),
          opens: E('editOpens').value,
          closes: E('editCloses').value,
          days: days('editDays'),
          payrollMode,
        },
        rates: point.rates,
        jobRoles: roles,
        employeeRoles: mapping,
      });
    } catch (error) {
      E('status').textContent = error.message;
    }
  }

  return {
    addCreateJobRole, addJobRoleRow, createPointPayload, initializePointForm, loadPointSettings,
    renderCreateEmployeeRoles, renderEmployeeRoleMapping, savePointSettings,
  };
}
