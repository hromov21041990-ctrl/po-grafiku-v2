--liquibase formatted sql

--changeset pografiku:005-account-memberships
ALTER TABLE account
    ALTER COLUMN email DROP NOT NULL,
    ADD COLUMN name varchar(80),
    ADD COLUMN login varchar(40),
    ADD COLUMN created_by uuid REFERENCES account (id) ON DELETE SET NULL;

CREATE TEMP TABLE employee_account_map ON COMMIT DROP AS
SELECT e.id AS employee_id, COALESCE(e.account_id, gen_random_uuid()) AS account_id,
       (SELECT CASE WHEN count(DISTINCT p.owner_id) = 1 THEN min(p.owner_id::text)::uuid END
        FROM point_member m JOIN point p ON p.id = m.point_id
        WHERE m.employee_id = e.id) AS created_by
FROM employee e;

INSERT INTO account (id, name, login, password_hash, owner_registration, created_by)
SELECT map.account_id, e.name, 'u' || replace(map.account_id::text, '-', ''), '', false, map.created_by
FROM employee e JOIN employee_account_map map ON map.employee_id = e.id
WHERE e.account_id IS NULL;

UPDATE account a SET name = e.name, login = e.login,
    created_by = CASE WHEN a.owner_registration THEN NULL ELSE map.created_by END
FROM employee e JOIN employee_account_map map ON map.employee_id = e.id
WHERE a.id = e.account_id;

ALTER TABLE account
    ADD CONSTRAINT account_kind_fields_check CHECK (
        (owner_registration AND email IS NOT NULL) OR
        (NOT owner_registration AND name IS NOT NULL AND login IS NOT NULL)
    ),
    ADD CONSTRAINT account_login_format_check CHECK (login IS NULL OR login ~ '^[a-z0-9._-]{3,40}$');
CREATE INDEX account_login_idx ON account (login) WHERE login IS NOT NULL;
CREATE INDEX account_creator_idx ON account (created_by);

ALTER TABLE point_member ADD COLUMN account_id uuid REFERENCES account (id);
UPDATE point_member m SET account_id = map.account_id
FROM employee_account_map map WHERE map.employee_id = m.employee_id;
ALTER TABLE point_member
    ALTER COLUMN account_id SET NOT NULL,
    DROP COLUMN employee_id,
    ADD CONSTRAINT point_member_account_unique UNIQUE (point_id, account_id);
CREATE INDEX point_member_account_idx ON point_member (account_id);

DROP TABLE point_invite;
DROP TABLE employee;
DROP TABLE service_admin;
