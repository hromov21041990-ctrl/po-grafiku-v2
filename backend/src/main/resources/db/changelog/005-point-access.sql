--liquibase formatted sql

--changeset pografiku:006-point-access
ALTER TABLE point ADD COLUMN last_login_at timestamptz;

UPDATE point p
SET last_login_at = activity.last_login_at
FROM (
    SELECT point_id, max(expires_at - interval '24 hours') AS last_login_at
    FROM point_session
    GROUP BY point_id
) activity
WHERE p.id = activity.point_id;

DROP TABLE point_session;
