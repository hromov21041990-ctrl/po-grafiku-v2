package ru.pografiku.admin;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Map;

import ru.pografiku.accounts.Accounts;
import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.RequestDates;

@RestController
class ServiceAdminController {
    record Request(String action, String month) {}

    private final JdbcClient db;
    private final Accounts accounts;
    private final ServiceAdminAccess adminAccess;

    ServiceAdminController(JdbcClient db, Accounts accounts, ServiceAdminAccess adminAccess) {
        this.db = db;
        this.accounts = accounts;
        this.adminAccess = adminAccess;
    }

    @PostMapping(value = "/api/admin", consumes = "application/json")
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ResponseEntity<?> handle(@RequestBody Request request, @CookieValue(name = Accounts.COOKIE, required = false) String cookie) {
        boolean allowed = adminAccess.isAllowed(accounts.current(cookie));
        var response = ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store");
        if ("access".equals(request.action())) return response.body(allowed);
        if (!allowed) throw new ApiError(HttpStatus.FORBIDDEN, "Этому аккаунту недоступна панель сервиса.", Map.of("code", "42501"));
        if (!"dashboard".equals(request.action())) throw ApiError.invalid("Неизвестное действие.");
        return response.body(dashboard(request.month()));
    }

    private Map<String, Object> dashboard(String input) {
        var month = RequestDates.parse(input).withDayOfMonth(1);
        var zone = ZoneId.of("Asia/Yekaterinburg");
        var start = month.atStartOfDay(zone).toOffsetDateTime();
        var end = month.plusMonths(1).atStartOfDay(zone).toOffsetDateTime();
        var totals = db.sql("SELECT count(*) AS owners, count(*) FILTER (WHERE NOT verified) AS unconfirmed FROM account")
                .query().singleRow();
        var points = db.sql("""
                SELECT p.name, p.code AS public_code, jsonb_array_length(p.point_settings->'employees') AS employees,
                    (SELECT count(*) FROM member m WHERE m.point_id = p.id AND m.active) AS member_accounts,
                    (SELECT count(*) FROM member m WHERE m.point_id = p.id AND m.active AND m.role = 'admin') AS admins,
                    (SELECT to_char(max(s.expires_at - interval '24 hours') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
                     FROM point_session s WHERE s.point_id = p.id) AS last_login
                FROM point p ORDER BY p.created_at, p.id
                """).query().listOfRows();
        long active = db.sql("SELECT count(DISTINCT point_id) FROM point_session WHERE expires_at > now() - interval '6 days'")
                .query(Long.class).single();
        var registrations = db.sql("""
                WITH registrations AS (
                    SELECT created_at FROM account WHERE created_at >= :start AND created_at < :end
                    UNION ALL
                    SELECT created_at FROM member WHERE created_at >= :start AND created_at < :end AND active
                ), counts AS (
                    SELECT (created_at AT TIME ZONE 'Asia/Yekaterinburg')::date AS day, count(*) AS count
                    FROM registrations GROUP BY 1
                )
                SELECT to_char(CAST(:month AS date) + i, 'YYYY-MM-DD') AS day, COALESCE(counts.count, 0) AS count
                FROM generate_series(0, :days) i LEFT JOIN counts ON counts.day = CAST(:month AS date) + i ORDER BY i
                """).param("start", start).param("end", end).param("month", month).param("days", month.lengthOfMonth() - 1)
                .query().listOfRows();
        long newAccounts = registrations.stream().mapToLong(registration -> ((Number) registration.get("count")).longValue()).sum();
        return Map.of("owners", totals.get("owners"), "unconfirmed", totals.get("unconfirmed"), "points", points,
                "active_points_7d", active, "registrations", registrations, "new_accounts", newAccounts,
                "updated_at", OffsetDateTime.now(zone), "month", month.toString().substring(0, 7));
    }
}
