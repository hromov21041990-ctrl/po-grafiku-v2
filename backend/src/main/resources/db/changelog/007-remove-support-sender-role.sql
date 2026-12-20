--liquibase formatted sql

--changeset pografiku:008-remove-support-sender-role
ALTER TABLE support_ticket DROP COLUMN sender_role;
