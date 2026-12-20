import React from "react";

export function PointPicker() {
  return (
    <main className="point-cabinet hide" id="pointPicker">
      <div className="cabinet-heading">
        <div>
          <h1>Выберите точку</h1>
          <p className="muted hide" id="employeePointLogin" />
        </div>
      </div>
      <div id="pointsList" className="cabinet-point-grid" />
    </main>
  );
}
