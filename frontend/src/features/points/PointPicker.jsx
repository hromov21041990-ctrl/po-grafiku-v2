import React from "react";

export function PointPicker({ actions }) {
  return (
    <section className="card hide" id="pointPicker" style={{ marginTop: "22px" }}>
      <h2>Мои точки</h2>
      <p className="muted">Управляйте всеми точками из одного аккаунта.</p>
      <div id="pointsList" className="grid-form" />
      <div className="work-actions">
        <button className="primary" onClick={() => actions.showPointSetup()}>+ Добавить точку</button>
        <button onClick={() => actions.accountLogout()}>Выйти из аккаунта</button>
      </div>
    </section>
  );
}
