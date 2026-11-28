package ru.pografiku.schedule;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import ru.pografiku.accounts.Accounts;
import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.RequestDates;
import ru.pografiku.shared.Secrets;

@Service
public class Points {
    record Point(UUID id, String code, String name, long version, PointSettings settings, ObjectNode payroll) {}
    record Summary(UUID id, String code, String name) {}
    public record SessionIdentity(UUID accountId, UUID memberId, String role, String pointCode) {}
    private record Recovery(UUID pointId, UUID ownerId, String hash) {}
    record Access(UUID point, UUID account, UUID member, String role, String employee, boolean temporary) {
        boolean owner() { return role.equals("owner"); }

        void requireOwner() {
            if (!owner()) throw ApiError.forbidden();
        }

        void requireScheduler() {
            if (!owner() && !role.equals("admin")) throw ApiError.forbidden();
        }
    }

    private final JdbcClient db;
    private final ObjectMapper json;
    private final Accounts accounts;

    Points(JdbcClient db, ObjectMapper json, Accounts accounts) {
        this.db = db;
        this.json = json;
        this.accounts = accounts;
    }

    List<Summary> list(UUID owner) {
        return db.sql("SELECT id, code, name FROM point WHERE owner_id = :owner ORDER BY created_at, id")
                .param("owner", owner).query(Summary.class).list();
    }

    @Transactional
    public Summary create(UUID owner, ScheduleRequest request) {
        PointSettings settings = PointSettings.validate(request.settings());
        if (settings.jobRoles().isEmpty() || settings.employeeRoles().size() != settings.employees().size()) {
            throw ApiError.invalid("Выберите должность каждого сотрудника.");
        }
        String name = PointSettings.text(request.name(), 2, 100);
        long number = db.sql("SELECT nextval('point_code_seq')").query(Long.class).single();
        Summary point = new Summary(UUID.randomUUID(), String.format(Locale.ROOT, "pg-%06d", number), name);
        db.sql("INSERT INTO point (id, owner_id, code, name, point_settings) VALUES (:id, :owner, :code, :name, CAST(:settings AS jsonb))")
                .param("id", point.id()).param("owner", owner).param("code", point.code()).param("name", name)
                .param("settings", json.writeValueAsString(settings)).update();
        return point;
    }

    @Transactional
    public Map<String, Object> enter(UUID owner, UUID id, String accountToken) {
        var owns = db.sql("SELECT id FROM point WHERE id = :id AND owner_id = :owner")
                .param("id", id).param("owner", owner).query(UUID.class).optional();
        if (owns.isEmpty()) throw ApiError.forbidden();
        String token = newSession(id, owner, Secrets.digest(accountToken), null);
        return Map.of("token", token, "company", view(read(id), new Access(id, owner, null, "owner", null, false)));
    }

    public SessionIdentity sessionIdentity(String token) {
        Access access = access(token);
        requirePermanent(access);
        return new SessionIdentity(access.account(), access.member(), access.role(), read(access.point()).code());
    }

    Access access(String token) {
        if (token == null || !token.matches("[a-f0-9]{64}")) throw ApiError.unauthorized();
        return db.sql("""
                SELECT s.point_id, s.account_id, s.member_id, COALESCE(m.role, 'owner') AS role,
                       m.employee, COALESCE(m.must_change_password, false) AS temporary
                FROM point_session s JOIN point p ON p.id = s.point_id
                LEFT JOIN member m ON m.id = s.member_id AND m.point_id = p.id
                LEFT JOIN account_token t ON t.token_hash = s.account_token_hash AND t.account_id = s.account_id
                WHERE s.token_hash = :hash AND s.expires_at > now()
                  AND ((s.account_id = p.owner_id AND t.expires_at > now()) OR m.active)
                """).param("hash", Secrets.digest(token)).query((rs, row) -> new Access(
                        rs.getObject("point_id", UUID.class), rs.getObject("account_id", UUID.class),
                        rs.getObject("member_id", UUID.class), rs.getString("role"), rs.getString("employee"),
                        rs.getBoolean("temporary"))).optional().orElseThrow(ApiError::unauthorized);
    }

    String newSession(UUID point, UUID account, String accountTokenHash, UUID member) {
        String token = Secrets.random(32);
        db.sql("""
                INSERT INTO point_session (token_hash, point_id, account_id, account_token_hash, member_id, expires_at)
                VALUES (:hash, :point, :account, :accountToken, :member, now() + interval '24 hours')
                """).param("hash", Secrets.digest(token)).param("point", point).param("account", account)
                .param("accountToken", accountTokenHash).param("member", member).update();
        return token;
    }

    void logout(String token) {
        if (token != null) {
            db.sql("DELETE FROM point_session WHERE token_hash = :hash").param("hash", Secrets.digest(token)).update();
        }
    }

    Point read(UUID id) {
        return queryPoint(id, false);
    }

    Point lock(UUID id) {
        return queryPoint(id, true);
    }

    private Point queryPoint(UUID id, boolean lock) {
        return db.sql("SELECT id, code, name, version, point_settings, payroll FROM point WHERE id = :id" + (lock ? " FOR UPDATE" : ""))
                .param("id", id).query((rs, row) -> new Point(id, rs.getString("code"), rs.getString("name"),
                        rs.getLong("version"), json.readValue(rs.getString("point_settings"), PointSettings.class),
                        json.readValue(rs.getString("payroll"), ObjectNode.class)))
                .optional().orElseThrow(ApiError::unauthorized);
    }

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Map<String, Object> load(String token) {
        Access access = access(token);
        requirePermanent(access);
        return Map.of("company", view(read(access.point()), access));
    }

    static void requirePermanent(Access access) {
        if (access.temporary()) {
            throw new ApiError(HttpStatus.FORBIDDEN, "Сначала замените временный пароль.",
                    Map.of("code", "PASSWORD_CHANGE_REQUIRED", "employee", access.employee()));
        }
    }

    ObjectNode view(Point point, Access access) {
        var response = json.createObjectNode();
        response.put("name", point.name()).put("code", point.code()).put("publicCode", point.code());
        response.put("version", point.version()).put("role", access.role()).put("myEmployee", access.employee());
        var settings = point.settings();
        response.set("employees", json.valueToTree(settings.employees()));
        response.set("config", json.valueToTree(settings.config()));
        response.set("rates", access.owner() ? json.valueToTree(settings.rates()) : json.createObjectNode());
        response.set("employeeRoles", access.role().equals("staff") ? json.createObjectNode() : json.valueToTree(settings.employeeRoles()));
        response.set("jobRoles", access.owner() ? json.valueToTree(settings.jobRoles()) : json.valueToTree(settings.jobRoles().stream()
                .map(job -> Map.of("id", job.id(), "name", job.name())).toList()));
        response.set("payments", access.owner() ? point.payroll() : ownPayroll(point.payroll(), access.employee()));
        response.set("schedule", json.valueToTree(db.sql("SELECT * FROM shift WHERE point_id = :point ORDER BY shift_date, position")
                .param("point", point.id()).query((rs, row) -> shift(rs, access)).list()));
        return response;
    }

    private ObjectNode ownPayroll(ObjectNode payroll, String employee) {
        ObjectNode result = json.createObjectNode();
        for (var field : payroll.properties()) {
            if (field.getKey().startsWith("__") && field.getValue() instanceof ObjectNode nested) {
                var section = result.putObject(field.getKey());
                nested.properties().stream().filter(entry -> entry.getKey().endsWith("|" + employee))
                        .forEach(entry -> section.set(entry.getKey(), entry.getValue()));
            } else if (field.getKey().endsWith("|" + employee)) {
                result.set(field.getKey(), field.getValue());
            }
        }
        return result;
    }

    private ObjectNode shift(ResultSet rs, Access access) throws SQLException {
        String employee = rs.getString("employee");
        var result = json.createObjectNode().put("id", rs.getString("id")).put("date", rs.getString("shift_date"))
                .put("position", rs.getInt("position")).put("employee", employee).put("kind", rs.getString("kind"))
                .put("start", rs.getObject("start_time", LocalTime.class).toString())
                .put("end", rs.getObject("end_time", LocalTime.class).toString())
                .put("jobRoleId", rs.getString("job_id")).put("jobRoleName", rs.getString("job_name"));
        if (access.owner() || employee.equals(access.employee())) {
            result.put("rate", rs.getBigDecimal("rate")).put("pay", rs.getBigDecimal("pay"));
        }
        return result;
    }

    @Transactional
    public Map<String, Object> change(ScheduleRequest request) {
        Point point = lock(access(request.session()).point());
        Access access = access(request.session());
        requirePermanent(access);
        if (request.expectedVersion() == null || request.expectedVersion() != point.version()) {
            throw ApiError.conflict("График изменился на другом устройстве. Обновите страницу.");
        }
        String name = point.name();
        PointSettings settings = point.settings();
        String recoveryCode = null;
        switch (request.action()) {
            case "settings" -> {
                access.requireOwner();
                name = PointSettings.text(request.name(), 2, 100);
                settings = PointSettings.validate(request.settings());
                updateMembers(point.id(), settings);
            }
            case "assign" -> {
                access.requireScheduler();
                settings = assign(point, access, request);
            }
            case "remove" -> {
                access.requireScheduler();
                if (db.sql("DELETE FROM shift WHERE point_id = :point AND id = :id").param("point", point.id())
                        .param("id", request.id()).update() == 0) {
                    throw new ApiError(HttpStatus.NOT_FOUND, "Запись не найдена.");
                }
            }
            case "security" -> {
                access.requireOwner();
                if (!Boolean.TRUE.equals(request.rotateRecovery())) throw ApiError.invalid("Выберите новый резервный код.");
                recoveryCode = issueRecovery(point.id());
            }
            default -> throw ApiError.invalid("Неизвестное действие.");
        }
        Point updated = save(point, name, settings);
        return recoveryCode == null ? Map.of("company", view(updated, access))
                : Map.of("company", view(updated, access), "recoveryCode", recoveryCode);
    }

    Point save(Point point, String name, PointSettings settings) {
        db.sql("""
                UPDATE point SET name = :name, point_settings = CAST(:settings AS jsonb),
                    payroll = CAST(:payroll AS jsonb), version = version + 1 WHERE id = :id
                """).param("id", point.id()).param("name", name).param("settings", json.writeValueAsString(settings))
                .param("payroll", json.writeValueAsString(point.payroll())).update();
        return new Point(point.id(), point.code(), name, point.version() + 1, settings, point.payroll());
    }

    @Transactional
    public Map<String, Object> recover(ScheduleRequest request) {
        String code = request.code() == null ? "" : request.code().strip().toLowerCase(Locale.ROOT);
        String raw = request.recoveryCode() == null ? "" : request.recoveryCode().strip().toLowerCase(Locale.ROOT).replace("-", "");
        if (!raw.matches("[a-f0-9]{48}")) throw ApiError.invalid("Неверный ID точки или резервный код.");
        var recovery = db.sql("SELECT id, owner_id, recovery_hash FROM point WHERE code = :code FOR UPDATE")
                .param("code", code).query((rs, row) -> new Recovery(rs.getObject("id", UUID.class),
                        rs.getObject("owner_id", UUID.class), rs.getString("recovery_hash"))).optional().orElse(null);
        if (recovery == null || !Secrets.digest(raw).equals(recovery.hash())) {
            throw ApiError.invalid("Неверный ID точки или резервный код.");
        }
        accounts.resetFromPoint(recovery.ownerId(), request.newPassword() == null ? "" : request.newPassword());
        return Map.of("recoveryCode", issueRecovery(recovery.pointId()));
    }

    private String issueRecovery(UUID point) {
        String raw = Secrets.random(24);
        db.sql("UPDATE point SET recovery_hash = :hash WHERE id = :id").param("hash", Secrets.digest(raw)).param("id", point).update();
        return raw.replaceAll("(.{8})(?=.)", "$1-");
    }

    private void updateMembers(UUID point, PointSettings settings) {
        if (db.sql("SELECT EXISTS (SELECT 1 FROM shift WHERE point_id = :id AND position >= :positions)")
                .param("id", point).param("positions", settings.config().positions()).query(Boolean.class).single()) {
            throw ApiError.invalid("Сначала освободите удаляемые места смен.");
        }
        db.sql("""
                DELETE FROM point_session WHERE member_id IN (
                    SELECT id FROM member WHERE point_id = :id AND employee NOT IN (:employees))
                """).param("id", point).param("employees", settings.employees()).update();
        db.sql("UPDATE member SET active = false WHERE point_id = :id AND employee NOT IN (:employees)")
                .param("id", point).param("employees", settings.employees()).update();
    }

    private PointSettings assign(Point point, Access access, ScheduleRequest request) {
        var settings = point.settings();
        var config = settings.config();
        LocalDate date = RequestDates.parse(request.date());
        LocalTime start = PointSettings.time(request.start());
        LocalTime end = PointSettings.time(request.end());
        if (request.position() == null || request.position() < 0 || request.position() >= config.positions()
                || request.employeeIndex() == null || request.employeeIndex() < 0 || request.employeeIndex() >= settings.employees().size()
                || !config.days().contains(date.getDayOfWeek().getValue() - 1) || !start.isBefore(end)
                || start.isBefore(PointSettings.time(config.opens())) || end.isAfter(PointSettings.time(config.closes()))) {
            throw ApiError.invalid("Проверьте дату, сотрудника и время смены.");
        }
        String employee = settings.employees().get(request.employeeIndex());
        var job = settings.jobRoles().stream().filter(value -> value.id().equals(request.jobRoleId())).findFirst().orElse(null);
        if (!settings.jobRoles().isEmpty() && job == null) throw ApiError.invalid("Выберите должность.");
        if (!access.owner() && job != null && !job.id().equals(settings.employeeRoles().get(employee))) {
            throw ApiError.forbidden();
        }
        var rates = settings.rates();
        var base = new PointSettings.Job("", "", rates.shift(), rates.half(), rates.hour());
        var paidAs = job == null ? base : job;
        BigDecimal rate = paidAs.rate(request.kind() == null ? "" : request.kind());
        BigDecimal pay = request.kind().equals("hour") ? rate.multiply(BigDecimal.valueOf(Duration.between(start, end).toMinutes()))
                .divide(BigDecimal.valueOf(60), 2, RoundingMode.HALF_UP) : rate;
        int inserted = db.sql("""
                INSERT INTO shift (id, point_id, shift_date, position, employee, kind, start_time, end_time, rate, pay, job_id, job_name)
                VALUES (:id, :point, :date, :position, :employee, :kind, :start, :end, :rate, :pay, :job, :name)
                ON CONFLICT (point_id, shift_date, position) DO NOTHING
                """).param("id", UUID.randomUUID()).param("point", point.id()).param("date", date)
                .param("position", request.position()).param("employee", employee).param("kind", request.kind())
                .param("start", start).param("end", end).param("rate", rate).param("pay", pay)
                .param("job", paidAs.id()).param("name", paidAs.name()).update();
        if (inserted == 0) throw ApiError.conflict("Место на эту дату уже занято.");
        return access.owner() && job != null ? settings.withEmployeeRole(employee, job.id()) : settings;
    }

}
