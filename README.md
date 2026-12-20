# По графику — версия 2.0

## Новое приложение

- `frontend/` — React 19.3.1 и Vite. Разметка экранов написана на JSX, обработчики и клиент API подключены как JavaScript-модули.
- `backend/` — Java 25 и Spring Boot 4.1.3. API обслуживает аккаунты владельцев, личные доступы, точки, смены, недельные и месячные выплаты, поддержку и панель сервиса.
- `backend/src/main/resources/db/changelog/` — схема PostgreSQL. Миграции входят в JAR бэкенда, и Liquibase применяет их при запуске. Для разработки подойдёт отдельная пустая база.

### Структура исходников

| Каталог | Что в нём |
| --- | --- |
| `frontend/src/app/` | Точки входа Vite, общая страница приложения и её состояние |
| `frontend/src/features/` | Экраны и логика входа (`auth`), графика (`schedule`), настроек точек (`points`), выплат (`payroll`), доступа сотрудников (`team`), поддержки (`support`) и панели сервиса (`admin`) |
| `frontend/src/shared/` и `frontend/src/styles/` | Общие функции и стили страниц |
| `backend/src/main/java/ru/pografiku/accounts/` | Регистрация, вход владельца, сессии и восстановление пароля |
| `backend/src/main/java/ru/pografiku/schedule/` | Точки, смены, доступ сотрудников и выплаты |
| `backend/src/main/java/ru/pografiku/support/` | Обращения и уведомления |
| `backend/src/main/java/ru/pografiku/admin/` | API панели сервиса и проверка доступа |
| `backend/src/main/java/ru/pografiku/shared/` | Общие ошибки API, ограничения запросов и вспомогательные функции |

В `frontend/public/` находятся иконки, манифест и данные для проверки версии. HTML-файлы в `frontend/` служат точками входа, в том числе для инструкции по установке на Android и iPhone. Проверки интерфейса находятся в `tests/frontend/`.

### Локальный запуск

Потребуются JDK 25, Maven 3.9, Node.js 24 и запущенный PostgreSQL. Создайте пустую базу `pografiku` и дайте отдельному пользователю права на её схему для Liquibase. Затем запустите в PowerShell из корня проекта:

```powershell
$env:PG_JDBC_URL = 'jdbc:postgresql://127.0.0.1:5432/pografiku'
$env:PG_USERNAME = 'pografiku'
$env:PG_PASSWORD = Read-Host 'Пароль PostgreSQL' -MaskInput
$env:PG_SECURE_COOKIES = 'false'
$env:PG_PUBLIC_URL = 'http://127.0.0.1:5173'
$env:SPRING_MAIL_HOST = '127.0.0.1'
$env:SPRING_MAIL_PORT = '1025'
$env:PG_MAIL_FROM = 'dev@pografiku.test'
mvn -f backend/pom.xml spring-boot:run
```

В примере используется локальный тестовый SMTP-сервер на порту 1025. Для регистрации нужен доступный SMTP, который примет письмо и даст открыть ссылку подтверждения. Для восстановления пароля используется тот же SMTP. При публикации используйте настройки вашего SMTP-провайдера и HTTPS, задайте публичный адрес `PG_PUBLIC_URL` и оставьте защищённые cookies включёнными.

Во втором терминале из корня проекта:

```powershell
npm --prefix frontend ci
npm --prefix frontend run dev -- --host 127.0.0.1
```

Откройте `http://127.0.0.1:5173`. Vite направляет `/api` на `http://127.0.0.1:8080`. При необходимости адрес бэкенда в Vite задаётся переменной `PG_API_URL`.

Владелец регистрируется на главной странице и подтверждает email. Кнопка «Добавить точку» находится в боковом меню. Когда есть точки, она расположена под списком «Выбранная точка». После создания точки владелец указывает оплату в разделе «Должности и ставки». В разделе «Сотрудники» можно добавить сотрудника до создания первой точки и настроить его доступ позже. При добавлении указываются ФИО, уникальный логин и пароль. Сотрудник входит по логину и паролю, после чего выбирает доступную ему точку.

Для входа в `/admin.html` задайте отдельные переменные окружения Java-бэкенда `PG_SERVICE_ADMIN_LOGIN` и `PG_SERVICE_ADMIN_PASSWORD`. Храните пароль в конфигурации окружения запуска.

В панели сервиса доступен журнал последних 50 попыток входа владельцев и сотрудников. PostgreSQL хранит введённый email или логин, IP, время и результат в `login_attempt`. В старых записях может быть указан код точки. Записи удаляются через 7 дней при очередной очистке. IP берётся из адреса, который видит Java-бэкенд.

Для Telegram-уведомлений задайте `SUPPORT_TELEGRAM_BOT_TOKEN` и `SUPPORT_TELEGRAM_CHAT_ID` на бэкенде. Переменные нужны только для отправки уведомлений о новых обращениях.

### Сборка

```powershell
mvn -f backend/pom.xml package
npm --prefix frontend run build
```

Готовые файлы находятся в `backend/target/` и `frontend/dist/`.

## Действующая публикация

Отдельная публикация для https://po-grafiku.ru/.

Исходное приложение: https://github.com/hromov21041990-ctrl/grafik, каталог v2/.
Версия 1.0 сохраняет прежнюю публикацию и адрес https://hromov21041990-ctrl.github.io/grafik/.

Начальная публикация 12 октября 2026: index.html = исходный v2/index.html (blob bbb19d97fb62a1462165d7b4775825c72b0d0d09), mobile.css = исходный v2/mobile.css (blob c52f4484bbcf7d26d50ee8a9daba21c429c8a657).

GitHub Pages: main, / (root). Custom domain: po-grafiku.ru. После готовности сертификата включить Enforce HTTPS.

Для публикации новой сборки веб-сервер отдаёт `frontend/dist/` и направляет запросы `/api` к Java-бэкенду.
