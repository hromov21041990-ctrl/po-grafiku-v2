--liquibase formatted sql

--changeset pografiku:001-accounts
CREATE TABLE account (
    id uuid PRIMARY KEY,
    email varchar(254) NOT NULL UNIQUE,
    password_hash varchar(255) NOT NULL,
    verified boolean NOT NULL DEFAULT false,
    owner_registration boolean NOT NULL DEFAULT true,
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

CREATE TABLE employee (
    id uuid PRIMARY KEY,
    account_id uuid UNIQUE REFERENCES account (id),
    name varchar(80) NOT NULL
);

CREATE TABLE point_member (
    id uuid PRIMARY KEY,
    point_id uuid NOT NULL REFERENCES point (id) ON DELETE CASCADE,
    employee_id uuid NOT NULL REFERENCES employee (id),
    login varchar(40),
    role varchar(11) NOT NULL DEFAULT 'staff' CHECK (role IN ('point_admin', 'staff')),
    active boolean NOT NULL DEFAULT false,
    in_roster boolean NOT NULL DEFAULT true,
    roster_order integer NOT NULL CHECK (roster_order >= 0),
    job_id varchar(90),
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (NOT active OR (in_roster AND login IS NOT NULL)),
    UNIQUE (point_id, employee_id),
    UNIQUE (point_id, login),
    UNIQUE (point_id, id)
);
CREATE INDEX point_member_employee_idx ON point_member (employee_id);

CREATE TABLE shift (
    id uuid PRIMARY KEY,
    point_id uuid NOT NULL REFERENCES point (id) ON DELETE CASCADE,
    member_id uuid NOT NULL,
    shift_date date NOT NULL,
    position integer NOT NULL CHECK (position BETWEEN 0 AND 9),
    kind varchar(5) NOT NULL CHECK (kind IN ('shift', 'half', 'hour')),
    start_time time NOT NULL,
    end_time time NOT NULL CHECK (end_time > start_time),
    rate numeric(12,2) NOT NULL CHECK (rate > 0),
    pay numeric(12,2) NOT NULL CHECK (pay >= 0),
    job_id varchar(90) NOT NULL,
    job_name varchar(80) NOT NULL,
    UNIQUE (point_id, shift_date, position),
    FOREIGN KEY (point_id, member_id) REFERENCES point_member (point_id, id) ON DELETE CASCADE
);
CREATE INDEX shift_member_date_idx ON shift (member_id, shift_date);

CREATE TABLE point_session (
    token_hash char(64) PRIMARY KEY,
    point_id uuid NOT NULL REFERENCES point (id) ON DELETE CASCADE,
    account_token_hash char(64) NOT NULL REFERENCES account_token (token_hash) ON DELETE CASCADE,
    member_id uuid,
    expires_at timestamptz NOT NULL,
    FOREIGN KEY (point_id, member_id) REFERENCES point_member (point_id, id) ON DELETE CASCADE
);
CREATE INDEX point_session_account_token_idx ON point_session (account_token_hash);
CREATE INDEX point_session_member_idx ON point_session (member_id);
CREATE INDEX point_session_expiry_idx ON point_session (expires_at);

CREATE TABLE point_invite (
    token_hash char(64) PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES account (id) ON DELETE CASCADE,
    source_point_id uuid NOT NULL,
    source_member_id uuid NOT NULL,
    email varchar(254) NOT NULL,
    grants jsonb NOT NULL,
    expires_at timestamptz NOT NULL,
    UNIQUE (owner_id, email),
    FOREIGN KEY (source_point_id, source_member_id) REFERENCES point_member (point_id, id) ON DELETE CASCADE
);
