--liquibase formatted sql

--changeset pografiku:011-login-attempt
CREATE TABLE login_attempt (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    login_kind varchar(8) NOT NULL CHECK (login_kind IN ('owner', 'member')),
    identifier varchar(254),
    point_code varchar(32),
    ip_address inet NOT NULL,
    outcome varchar(12) NOT NULL CHECK (outcome IN ('success', 'rejected', 'rate_limited', 'error')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX login_attempt_recent_idx ON login_attempt (created_at DESC, id DESC);
