--liquibase formatted sql

--changeset pografiku:001-accounts
CREATE TABLE account (
    id uuid PRIMARY KEY,
    email varchar(254) NOT NULL UNIQUE,
    password_hash varchar(255) NOT NULL,
    verified boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE account_token (
    token_hash char(64) PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES account (id) ON DELETE CASCADE,
    purpose varchar(12) NOT NULL CHECK (purpose IN ('session', 'confirm', 'reset')),
    expires_at timestamptz NOT NULL
);
CREATE INDEX account_token_account_idx ON account_token (account_id, purpose);
CREATE INDEX account_token_expiry_idx ON account_token (expires_at);

CREATE TABLE request_limit (
    bucket varchar(150) PRIMARY KEY,
    attempt_count integer NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE INDEX request_limit_expiry_idx ON request_limit (expires_at);

--changeset pografiku:002-points-and-shifts
CREATE SEQUENCE point_code_seq;

CREATE TABLE point (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES account (id),
    code varchar(24) NOT NULL UNIQUE,
    name varchar(100) NOT NULL,
    point_settings jsonb NOT NULL,
    payroll jsonb NOT NULL DEFAULT '{}'::jsonb,
    recovery_hash char(64),
    version bigint NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX point_owner_idx ON point (owner_id);

CREATE TABLE shift (
    id uuid PRIMARY KEY,
    point_id uuid NOT NULL REFERENCES point (id) ON DELETE CASCADE,
    shift_date date NOT NULL,
    position integer NOT NULL CHECK (position BETWEEN 0 AND 9),
    employee varchar(80) NOT NULL,
    kind varchar(5) NOT NULL CHECK (kind IN ('shift', 'half', 'hour')),
    start_time time NOT NULL,
    end_time time NOT NULL CHECK (end_time > start_time),
    rate numeric(12,2) NOT NULL CHECK (rate > 0),
    pay numeric(12,2) NOT NULL CHECK (pay >= 0),
    job_id varchar(90) NOT NULL,
    job_name varchar(80) NOT NULL,
    UNIQUE (point_id, shift_date, position)
);

CREATE TABLE member (
    id uuid PRIMARY KEY,
    point_id uuid NOT NULL REFERENCES point (id) ON DELETE CASCADE,
    employee varchar(80) NOT NULL,
    login varchar(40) NOT NULL,
    role varchar(5) NOT NULL CHECK (role IN ('admin', 'staff')),
    password_hash varchar(255) NOT NULL,
    active boolean NOT NULL DEFAULT true,
    must_change_password boolean NOT NULL DEFAULT true,
    UNIQUE (point_id, employee),
    UNIQUE (point_id, login),
    UNIQUE (point_id, id)
);

CREATE TABLE point_session (
    token_hash char(64) PRIMARY KEY,
    point_id uuid NOT NULL REFERENCES point (id) ON DELETE CASCADE,
    account_id uuid REFERENCES account (id) ON DELETE CASCADE,
    account_token_hash char(64) REFERENCES account_token (token_hash) ON DELETE CASCADE,
    member_id uuid,
    expires_at timestamptz NOT NULL,
    CHECK ((account_id IS NOT NULL) <> (member_id IS NOT NULL)),
    CHECK ((account_id IS NOT NULL) = (account_token_hash IS NOT NULL)),
    FOREIGN KEY (point_id, member_id) REFERENCES member (point_id, id) ON DELETE CASCADE
);
CREATE INDEX point_session_account_idx ON point_session (account_id);
CREATE INDEX point_session_account_token_idx ON point_session (account_token_hash);
CREATE INDEX point_session_member_idx ON point_session (member_id);
CREATE INDEX point_session_expiry_idx ON point_session (expires_at);
