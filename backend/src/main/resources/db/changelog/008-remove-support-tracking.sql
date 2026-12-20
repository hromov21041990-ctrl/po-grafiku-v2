--liquibase formatted sql

--changeset pografiku:009-remove-support-tracking
ALTER TABLE support_ticket
    DROP COLUMN support_version,
    DROP COLUMN admin_seen_at,
    DROP COLUMN user_seen_at;
