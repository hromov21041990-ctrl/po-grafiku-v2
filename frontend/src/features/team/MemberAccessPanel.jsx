import React from "react";

export function MemberAccessPanel() {
  return (
    <div className="security-box" id="memberAccessBox">
      <h3>Личные доступы сотрудников</h3>
      <p className="formnote">Администратор назначает и снимает смены. Сотрудник только просматривает график и свои начисления.</p>
      <div id="memberAccessRows" className="job-mapping" />
      <p id="memberAccessStatus" className="security-message" role="status" />
      <p className="formnote" style={{ marginTop: "14px" }}>Логин предложен по имени сотрудника. Его можно изменить в поле перед выдачей доступа. Его можно посмотреть здесь в любое время. Пароль показывается только при создании или обновлении — после закрытия окна его уже не посмотреть.</p>
    </div>
  );
}
