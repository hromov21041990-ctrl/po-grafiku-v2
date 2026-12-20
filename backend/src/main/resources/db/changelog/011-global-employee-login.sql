--liquibase formatted sql

--changeset pografiku:012-global-employee-login splitStatements:false
DO $$
DECLARE
    duplicate record;
    replacement varchar(40);
    attempt integer;
BEGIN
    FOR duplicate IN
        SELECT id, login FROM (
            SELECT id, login, row_number() OVER (PARTITION BY login ORDER BY id) AS n
            FROM account WHERE login IS NOT NULL
        ) ranked WHERE n > 1
    LOOP
        attempt := 0;
        LOOP
            replacement := left(duplicate.login, 23) || '-' || left(md5(duplicate.id::text || ':' || attempt), 16);
            EXIT WHEN NOT EXISTS (SELECT 1 FROM account WHERE login = replacement);
            attempt := attempt + 1;
        END LOOP;
        UPDATE account SET login = replacement WHERE id = duplicate.id;
    END LOOP;
END $$;

--changeset pografiku:013-employee-account-constraints
DROP INDEX account_login_idx;
CREATE UNIQUE INDEX account_login_unique ON account (login) WHERE login IS NOT NULL;
ALTER TABLE account ADD COLUMN blocked boolean NOT NULL DEFAULT false;
