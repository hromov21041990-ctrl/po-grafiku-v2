--liquibase formatted sql

--changeset pografiku:004-employee-login
ALTER TABLE employee ADD COLUMN login varchar(40);

WITH selected AS (
    SELECT DISTINCT ON (m.employee_id) m.employee_id, m.login
    FROM point_member m JOIN employee e ON e.id = m.employee_id
    WHERE e.account_id IS NOT NULL AND m.login ~ '^u[0-9a-f]{16}$'
    ORDER BY m.employee_id, m.active DESC, m.created_at, m.id
), ranked AS (
    SELECT employee_id, login, row_number() OVER (PARTITION BY login ORDER BY employee_id) AS priority
    FROM selected
)
UPDATE employee e
SET login = COALESCE(
    (SELECT ranked.login FROM ranked WHERE ranked.employee_id = e.id AND ranked.priority = 1),
    'u' || replace(e.id::text, '-', '')
)
WHERE e.account_id IS NOT NULL;

ALTER TABLE employee
    ADD CONSTRAINT employee_login_unique UNIQUE (login),
    ADD CONSTRAINT employee_account_login_check CHECK ((account_id IS NULL) = (login IS NULL));

ALTER TABLE point_member
    DROP COLUMN login,
    ADD CONSTRAINT point_member_active_roster_check CHECK (NOT active OR in_roster);
