--liquibase formatted sql

--changeset pografiku:007-remove-point-login-activity
ALTER TABLE point DROP COLUMN last_login_at;
