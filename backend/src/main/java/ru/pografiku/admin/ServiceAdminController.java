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

import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.LoginAudit;
import ru.pografiku.shared.RequestDates;

@RestController
class ServiceAdminController {
    record Request(String action, String month) {}

    private final JdbcClient db;
    private final ServiceAdminAccess adminAccess;
    private final LoginAudit loginAudit;

    ServiceAdminController(JdbcClient db, ServiceAdminAccess adminAccess, LoginAudit loginAudit) {
        this.db = db;
        this.adminAccess = adminAccess;
        this.loginAudit = loginAudit;
    }

    @PostMapping(value = "/api/admin", consumes = "application/json")
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ResponseEntity<?> handle(@RequestBody Request request,
                                    @CookieValue(name = ServiceAdminAccess.COOKIE, required = false) String cookie) {
        boolean allowed = adminAccess.isAllowed(cookie);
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
        var totals = db.sql("""
                SELECT count(*) AS accounts, count(*) FILTER (WHERE owner_registration) AS owners,
                       count(*) FILTER (WHERE owner_registration AND NOT verified) AS unconfirmed FROM account
                """)
                .query().singleRow();
        var points = db.sql("""
                SELECT p.name, p.code AS public_code,
                    (SELECT count(*) FROM point_member m WHERE m.point_id = p.id AND m.in_roster) AS employees,
                    (SELECT count(*) FROM point_member m WHERE m.point_id = p.id AND m.active) AS member_accounts,
                    (SELECT count(*) FROM point_member m WHERE m.point_id = p.id AND m.active AND m.role = 'point_admin') AS admins
                FROM point p ORDER BY p.created_at, p.id
                """).query().listOfRows();
        var registrations = db.sql("""
                WITH counts AS (
                    SELECT (created_at AT TIME ZONE 'Asia/Yekaterinburg')::date AS day, count(*) AS count
                    FROM account WHERE created_at >= :start AND created_at < :end GROUP BY 1
                )
                SELECT to_char(CAST(:month AS date) + i, 'YYYY-MM-DD') AS day, COALESCE(counts.count, 0) AS count
                FROM generate_series(0, :days) i LEFT JOIN counts ON counts.day = CAST(:month AS date) + i ORDER BY i
                """).param("start", start).param("end", end).param("month", month).param("days", month.lengthOfMonth() - 1)
                .query().listOfRows();
        long newAccounts = registrations.stream().mapToLong(registration -> ((Number) registration.get("count")).longValue()).sum();
        return Map.of("accounts", totals.get("accounts"), "owners", totals.get("owners"),
                "unconfirmed", totals.get("unconfirmed"), "points", points,
                "registrations", registrations, "new_accounts", newAccounts,
                "login_attempts", loginAudit.recent(),
                "updated_at", OffsetDateTime.now(zone), "month", month.toString().substring(0, 7));
    }
}
