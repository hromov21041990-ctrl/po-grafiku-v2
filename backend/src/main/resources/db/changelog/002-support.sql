--liquibase formatted sql

--changeset pografiku:003-support
CREATE TABLE service_admin (
    account_id uuid PRIMARY KEY REFERENCES account (id) ON DELETE CASCADE
);

ALTER TABLE member ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE support_ticket (
    id uuid PRIMARY KEY,
    requester_hash char(64) NOT NULL,
    request_id uuid NOT NULL,
    company_code varchar(32) NOT NULL,
    category varchar(8) NOT NULL CHECK (category IN ('bug', 'question', 'idea', 'access')),
    title varchar(120) NOT NULL,
    message varchar(4000) NOT NULL,
    contact_email varchar(200) NOT NULL,
    sender_role varchar(5) NOT NULL,
    status varchar(11) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved')),
    support_version integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    last_user_at timestamptz NOT NULL DEFAULT now(),
    last_admin_at timestamptz,
    admin_seen_at timestamptz,
    user_seen_at timestamptz,
    telegram_delivery_error varchar(80),
    UNIQUE (requester_hash, request_id)
);
CREATE INDEX support_ticket_recent_idx ON support_ticket (updated_at DESC, id);

CREATE TABLE support_event (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ticket_id uuid NOT NULL REFERENCES support_ticket (id) ON DELETE CASCADE,
    request_id uuid,
    sender varchar(5) NOT NULL CHECK (sender IN ('user', 'admin')),
    body varchar(4000) NOT NULL,
    status varchar(11) NOT NULL CHECK (status IN ('new', 'in_progress', 'resolved')),
    kind varchar(7) NOT NULL CHECK (kind IN ('created', 'reply', 'status')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (ticket_id, sender, request_id)
);
CREATE INDEX support_event_ticket_idx ON support_event (ticket_id, id DESC);
