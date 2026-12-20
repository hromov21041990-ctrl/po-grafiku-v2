--liquibase formatted sql

--changeset pografiku:014-payroll-calculations
CREATE TABLE payroll_calculation (
    id uuid PRIMARY KEY,
    point_id uuid NOT NULL REFERENCES point (id) ON DELETE CASCADE,
    period_from date,
    period_to date,
    note varchar(250) NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    legacy boolean NOT NULL DEFAULT false,
    CHECK ((period_from IS NOT NULL AND period_to IS NOT NULL AND period_to >= period_from)
        OR (legacy AND period_from IS NULL AND period_to IS NULL)),
    UNIQUE (point_id, id)
);
CREATE INDEX payroll_calculation_point_idx ON payroll_calculation (point_id, created_at DESC);

CREATE TABLE payroll_calculation_member (
    point_id uuid NOT NULL,
    calculation_id uuid NOT NULL,
    member_id uuid NOT NULL,
    shift_count integer CHECK (shift_count >= 0),
    hour_minutes bigint CHECK (hour_minutes >= 0),
    gross numeric(16, 2) CHECK (gross >= 0),
    adjustment numeric(16, 2) NOT NULL DEFAULT 0,
    paid_amount numeric(16, 2) CHECK (paid_amount >= 0),
    paid_at timestamptz,
    CHECK (paid_amount IS NULL OR paid_at IS NOT NULL),
    PRIMARY KEY (calculation_id, member_id),
    FOREIGN KEY (point_id, calculation_id) REFERENCES payroll_calculation (point_id, id) ON DELETE CASCADE,
    FOREIGN KEY (point_id, member_id) REFERENCES point_member (point_id, id) ON DELETE CASCADE
);
CREATE INDEX payroll_calculation_member_idx ON payroll_calculation_member (member_id);

--changeset pografiku:015-import-marked-payroll
CREATE TEMP TABLE legacy_payroll_paid ON COMMIT DROP AS
WITH old_marks AS (
    SELECT p.id AS point_id,
        CASE WHEN split_part(mark.key, '|', 1) = 'salary' THEN 'salary' ELSE 'weekly' END AS kind,
        CASE WHEN split_part(mark.key, '|', 1) = 'salary' THEN split_part(mark.key, '|', 2)
            ELSE split_part(mark.key, '|', 1) END AS period,
        CASE WHEN split_part(mark.key, '|', 1) = 'salary' THEN split_part(mark.key, '|', 3)
            ELSE split_part(mark.key, '|', 2) END AS member,
        mark.value
    FROM point p CROSS JOIN LATERAL jsonb_each(p.payroll) AS mark
    WHERE mark.key ~ '^(all|20[0-9]{2}-[0-9]{2}-[0-9]{2})\|[^|]+$'
        OR mark.key ~ '^salary\|20[0-9]{2}-[0-9]{2}\|[^|]+$'
    UNION ALL
    SELECT p.id, 'advance', split_part(mark.key, '|', 1), split_part(mark.key, '|', 2), mark.value
    FROM point p CROSS JOIN LATERAL jsonb_each(
        CASE WHEN jsonb_typeof(p.payroll->'__advances') = 'object'
            THEN p.payroll->'__advances' ELSE '{}'::jsonb END) AS mark
    WHERE mark.key ~ '^20[0-9]{2}-[0-9]{2}\|[^|]+$'
)
SELECT o.point_id, o.kind, o.period, m.id AS member_id,
    CASE WHEN jsonb_typeof(o.value->'amount') = 'number' THEN (o.value->>'amount')::numeric END AS paid_amount,
    (o.value->>'at')::timestamptz AS paid_at
FROM old_marks o JOIN point_member m ON m.point_id = o.point_id AND m.id::text = o.member
WHERE o.value->>'at' IS NOT NULL;

CREATE TEMP TABLE legacy_payroll_groups ON COMMIT DROP AS
SELECT gen_random_uuid() AS id, point_id, kind, period, max(paid_at) AS created_at
FROM legacy_payroll_paid GROUP BY point_id, kind, period;

INSERT INTO payroll_calculation (id, point_id, period_from, period_to, note, created_at, legacy)
SELECT id, point_id,
    CASE WHEN period = 'all' THEN NULL WHEN kind = 'weekly' THEN period::date ELSE (period || '-01')::date END,
    CASE WHEN period = 'all' THEN NULL WHEN kind = 'weekly' THEN period::date + 6
        ELSE ((period || '-01')::date + interval '1 month' - interval '1 day')::date END,
    CASE WHEN period = 'all' THEN 'Выплата за весь период'
        WHEN kind = 'weekly' THEN 'Выплата за неделю'
        WHEN kind = 'advance' THEN 'Аванс' ELSE 'Зарплата за месяц' END,
    created_at, true
FROM legacy_payroll_groups;

INSERT INTO payroll_calculation_member (point_id, calculation_id, member_id, paid_amount, paid_at)
SELECT p.point_id, g.id, p.member_id, p.paid_amount, p.paid_at
FROM legacy_payroll_paid p JOIN legacy_payroll_groups g
    ON g.point_id = p.point_id AND g.kind = p.kind AND g.period = p.period;
