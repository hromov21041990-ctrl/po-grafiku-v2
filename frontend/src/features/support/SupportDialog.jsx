import React from "react";

export function SupportDialog({ actions }) {
  return (
    <div className="help-overlay hide" id="helpOverlay" role="presentation" onClick={event => { if (event.target === event.currentTarget) actions.closeHelp(); }}>
      <section className="help-dialog" role="dialog" aria-modal="true" aria-labelledby="helpTitle">
        <header className="help-head">
          <div>
            <span className="help-eyebrow hide" data-help-signed-in>ПО ГРАФИКУ · БЕТА 2.0</span>
            <h2 id="helpTitle">Как войти и начать работу</h2>
            <p className="hide" data-help-signed-in>Быстрые ответы и связь с командой проекта</p>
          </div>
          <button className="help-x" id="helpClose" type="button" onClick={() => actions.closeHelp()} aria-label="Закрыть">×</button>
        </header>
        <div className="help-tabs hide" data-help-signed-in role="tablist" aria-label="Разделы помощи">
          <button type="button" role="tab" id="helpGuideTab" aria-selected="true" onClick={() => actions.setHelpTab('guide')}>✨ Помощник</button>
          <button type="button" role="tab" id="helpContactTab" aria-selected="false" onClick={() => actions.setHelpTab('contact')}>✉ Написать в поддержку</button>
          <button type="button" role="tab" id="helpTicketsTab" aria-selected="false" onClick={() => actions.setHelpTab('tickets')}>Мои обращения</button>
        </div>
        <div className="help-body">
          <div id="helpGuide">
            <div className="hide" data-help-signed-in>
              <p className="help-intro">Я — встроенный помощник по сервису. Выберите вопрос или найдите ответ. Если не получилось, передайте проблему поддержке.</p>
              <label htmlFor="helpSearch">Что хотите узнать?</label>
              <input id="helpSearch" type="search" placeholder="Например, назначить смену или восстановить пароль" onInput={() => actions.renderHelpTopics()} />
            </div>
            <div id="helpTopics" className="help-faq" />
            <div className="help-bottom hide" data-help-signed-in>
              <span>Не нашли ответ?</span>
              <button type="button" className="primary" onClick={() => actions.setHelpTab('contact')}>Задать вопрос поддержке →</button>
            </div>
          </div>
          <p id="helpAccess" className="help-intro hide" role="status" />
          <form id="helpContact" className="hide" onSubmit={event => { event.preventDefault(); actions.sendSupportTicket(); }}>
            <p className="help-intro">Опишите проблему или предложите улучшение. Обращение сохранится в системе поддержки. Ответ читайте во вкладке «Мои обращения». Email нужен как контакт; автоматическая отправка писем не подключена.</p>
            <div className="help-fields">
              <div>
                <label htmlFor="supportCategory">Тип обращения</label>
                <select id="supportCategory" required>
                  <option value="bug">Ошибка в работе</option>
                  <option value="question">Вопрос</option>
                  <option value="idea">Предложение</option>
                  <option value="access">Проблема со входом</option>
                </select>
              </div>
              <div>
                <label htmlFor="supportEmail">Контактный email</label>
                <input id="supportEmail" type="email" maxLength="200" placeholder="email@example.ru" autoComplete="email" required />
              </div>
              <div className="help-span">
                <label htmlFor="supportTitle">Краткая тема</label>
                <input id="supportTitle" maxLength="120" minLength="4" placeholder="Например, не могу назначить смену" required />
              </div>
              <div className="help-span">
                <label htmlFor="supportMessage">Описание ситуации</label>
                <textarea id="supportMessage" rows="5" minLength="15" maxLength="4000" placeholder="Что хотели сделать, что произошло, какое сообщение об ошибке увидели?" required />
              </div>
              <div className="help-span">
                <label htmlFor="supportPoint">Код точки (если знаете)</label>
                <input id="supportPoint" maxLength="32" pattern="[a-z0-9-]{4,32}" autoCapitalize="none" spellCheck="false" placeholder="my-shop (необязательно)" />
              </div>
            </div>
            <div className="support-honeypot" aria-hidden="true">
              <label htmlFor="supportWebsite">Сайт</label>
              <input id="supportWebsite" tabIndex="-1" autoComplete="off" />
            </div>
            <p className="help-safety">Не отправляйте пароли, токены, резервные коды и персональные данные сотрудников. До 5 обращений в час.</p>
            <p id="supportResult" className="help-result" role="status" />
            <button id="supportSendBtn" type="submit" className="primary">Отправить обращение →</button>
          </form>
          <section id="helpTickets" className="hide" />
        </div>
      </section>
    </div>
  );
}
