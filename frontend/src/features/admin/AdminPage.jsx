import React from "react";

export function AdminPage() {
  return (
    <>
      <header>
        <a href="/">
          <img src="icon.svg" alt="" />
          <div>
            <strong>По графику</strong>
            <small>Панель владельца сервиса</small>
          </div>
        </a>
        <span className="badge">Закрытый доступ</span>
      </header>
      <main>
        <section id="loginPanel" className="panel login hidden">
          <h2>Вход в панель сервиса</h2>
          <p className="muted">Введите логин и пароль администратора сервиса.</p>
          <form id="loginForm">
            <label htmlFor="adminLogin">Логин</label>
            <input id="adminLogin" autoComplete="username" required />
            <label htmlFor="password">Пароль</label>
            <input id="password" type="password" autoComplete="current-password" required />
            <button className="primary" id="loginBtn">Войти</button>
          </form>
          <p id="loginError" role="alert" />
        </section>
        <div id="status" role="status" aria-live="polite">Проверяем доступ…</div>
        <section id="dashboard" className="hidden">
          <div className="intro">
            <div>
              <div className="eyebrow">ОБЗОР ВСЕГО СЕРВИСА</div>
              <h1>Как растёт «По графику»</h1>
              <p className="muted">Пользователи, команды и использование приложения.</p>
            </div>
            <div className="tools">
              <a className="button" href="/">← В приложение</a>
              <button type="button" id="adminLogout">Выйти</button>
            </div>
          </div>
          <div className="tools">
            <label htmlFor="month">Период</label>
            <input id="month" type="month" min="2020-01" max="2100-12" />
            <button id="refresh" className="primary">Обновить</button>
            <button id="export">Скачать сводку</button>
            <span id="updated" className="muted" />
          </div>
          <section className="panel" id="supportInbox" />
          <div className="cards" id="metrics" />
          <div className="notice" id="insight" />
          <section className="panel" id="promotion" aria-labelledby="promotionTitle">
            <div className="intro">
              <div>
                <div className="eyebrow">PO-GRAFIKU.RU · РОССИЯ</div>
                <h2 id="promotionTitle" style={{ marginTop: "8px" }}>Продвижение в поиске</h2>
              </div>
              <span className="pill quiet">Источники не подключены</span>
            </div>
            <p className="muted">Средняя позиция сайта по выбранным запросам в Яндексе и Google. Регион: вся Россия.</p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Поисковый запрос</th>
                    <th>Яндекс · ср. позиция</th>
                    <th>Google · ср. позиция</th>
                    <th>Динамика</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>график смен сотрудников</td>
                    <td>Нет данных</td>
                    <td>Нет данных</td>
                    <td>—</td>
                  </tr>
                  <tr>
                    <td>учёт смен и выплат</td>
                    <td>Нет данных</td>
                    <td>Нет данных</td>
                    <td>—</td>
                  </tr>
                  <tr>
                    <td>график сотрудников ПВЗ</td>
                    <td>Нет данных</td>
                    <td>Нет данных</td>
                    <td>—</td>
                  </tr>
                  <tr>
                    <td>По графику</td>
                    <td>Нет данных</td>
                    <td>Нет данных</td>
                    <td>—</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="notice">Для отображения позиций, показов и переходов нужно подключить отчёты Яндекс Вебмастера и Google Search Console. «Нет данных» означает, что измерение ещё не получено; это не позиция за пределами выдачи.</div>
            <details style={{ marginTop: "20px" }}>
              <summary style={{ cursor: "pointer", fontWeight: "650" }}>Как подключить статистику</summary>
              <ol style={{ lineHeight: "1.8", paddingLeft: "22px" }}>
                <li>Добавьте https://po-grafiku.ru/ в Яндекс Вебмастер и Google Search Console.</li>
                <li>Подтвердите владение доменом. Если нужна DNS-запись или файл подтверждения, передайте полученные значения для настройки.</li>
                <li>В отчёте по поисковым запросам выберите страну «Россия» и нужный период.</li>
                <li>После настройки доступа к отчётам подключим загрузку реальной статистики в панель.</li>
              </ol>
              <div className="tools">
                <a className="button" href="https://webmaster.yandex.ru/" target="_blank" rel="noopener noreferrer">Открыть Яндекс Вебмастер ↗</a>
                <a className="button" href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer">Открыть Google Search Console ↗</a>
              </div>
            </details>
            <p className="footnote">Позиция усредняется по показам за период и может отличаться от результата ручной проверки. До подключения источников статистика и история изменений не собираются.</p>
          </section>
          <section className="panel">
            <h2>Новые аккаунты по дням</h2>
            <p className="muted">Регистрации владельцев и действующих личных доступов сотрудников за выбранный месяц.</p>
            <div id="chart" className="chart" role="img" />
          </section>
          <section className="panel">
            <div className="intro">
              <div>
                <h2>Все точки</h2>
                <span className="muted" id="pointCount" />
              </div>
              <input id="search" type="search" placeholder="Название или ID точки" aria-label="Поиск точки" />
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Точка / ID</th>
                    <th>Сотрудники</th>
                    <th>Личные доступы</th>
                  </tr>
                </thead>
                <tbody id="points" />
              </table>
            </div>
            <p className="footnote">Сотрудники считаются по спискам точек: один человек в двух точках учитывается дважды. Личные доступы — только действующие аккаунты сотрудников и администраторов. Тестовые точки также входят в сводку.</p>
          </section>
          <section className="panel" aria-labelledby="loginAttemptsTitle">
            <h2 id="loginAttemptsTitle">Журнал входов</h2>
            <p className="muted">До 50 последних попыток входа владельцев и сотрудников за 7 дней.</p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Время</th>
                    <th scope="col">Вход</th>
                    <th scope="col">Email или логин</th>
                    <th scope="col">Код точки</th>
                    <th scope="col">IP</th>
                    <th scope="col">Результат</th>
                  </tr>
                </thead>
                <tbody id="loginAttempts" />
              </table>
            </div>
          </section>
          <p className="footnote">Даты и суточная статистика — по Екатеринбургу. Панель доступна только владельцу сервиса. В разделе поддержки можно отвечать на обращения и менять их статус.</p>
        </section>
      </main>
    </>
  );
}
