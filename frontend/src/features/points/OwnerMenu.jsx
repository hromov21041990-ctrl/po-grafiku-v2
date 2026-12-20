import React from "react";

const sections = [
  ["schedule", "График", "M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4 M8 14h2 M14 14h2 M8 17h2"],
  ["jobs", "Должности и ставки", "M3 7h18v13H3z M9 7V4h6v3 M3 12q9 4 18 0 M12 13v3"],
  ["pay", "Выплаты", "M20 8H5a2 2 0 0 1 0-4h13v4 M3 6v12a2 2 0 0 0 2 2h15V8 M21 12h-5v4h5z"],
  ["settings", "Настройки", "M3 7h4m4 0h10 M3 17h10m4 0h4 M7 4h4v6H7z M13 14h4v6h-4z"],
];

function Icon({ path }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

export function OwnerMenu({ actions }) {
  return (
    <aside id="ownerMenu" className="owner-menu hide">
      <button type="button" className="menu-toggle" id="menuToggle" aria-expanded="false" aria-controls="cabinetNav"
        onClick={() => actions.toggleMenu()}>
        <Icon path="M3 5h18 M3 12h18 M3 19h18" />
        Меню <span id="menuPointName" />
      </button>
      <nav id="cabinetNav" aria-label="Разделы кабинета владельца">
        <button type="button" id="cabinetEmployeesTab" data-section="employees" onClick={() => actions.showCabinetSection('employees')}>
          <Icon path="M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1 M16 5a3 3 0 0 1 0 6 M18 14q4 1 4 6" />
          Сотрудники
        </button>
        <div id="pointChoice" className="hide">
          <label htmlFor="pointSelect">Выбранная точка</label>
          <select id="pointSelect" onChange={event => actions.enterPoint(event.target.value)} />
        </div>
        <button type="button" id="addPointActions" data-section="create" onClick={() => actions.showPointSetup()}>
          <Icon path="M5 12h14 M12 5v14" />Добавить точку
        </button>
        <div id="pointSections">
          {sections.map(([key, title, path]) => (
            <button type="button" key={key} data-section={key} onClick={() => actions.showCabinetSection(key)}>
              <Icon path={path} />{title}
            </button>
          ))}
        </div>
      </nav>
    </aside>
  );
}
