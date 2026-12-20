--liquibase formatted sql

--changeset pografiku:010-remove-shift-job-name
ALTER TABLE shift DROP COLUMN job_name;
