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
import java.util.HashMap;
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
    record Point(UUID id, String code, String name, long version, PointSettings settings,
                 List<PointRoster.Member> roster, ObjectNode payroll) {}
    private record PointRow(String code, String name, long version, PointSettings.Stored settings, ObjectNode payroll) {}
    record Summary(UUID id, String code, String name, String role, String login) {}
    public record PointIdentity(UUID memberId, String pointCode) {}
    private record Recovery(UUID pointId, UUID ownerId, String hash) {}
    record Access(UUID point, UUID member, String role, String employee, String code) {
        boolean owner() { return role.equals("owner"); }

        void requireOwner() {
            if (!owner()) throw ApiError.forbidden();
        }

        void requireScheduler() {
            if (!owner() && !role.equals("point_admin")) throw ApiError.forbidden();
        }
    }

    private final JdbcClient db;
    private final ObjectMapper json;
    private final Accounts accounts;
    private final PointRoster roster;
    private final PayrollJournal payrollJournal;

    Points(JdbcClient db, ObjectMapper json, Accounts accounts, PointRoster roster, PayrollJournal payrollJournal) {
        this.db = db;
        this.json = json;
        this.accounts = accounts;
        this.roster = roster;
        this.payrollJournal = payrollJournal;
    }

    List<Summary> list(UUID account) {
        return db.sql("""
                SELECT p.id, p.code, p.name, CASE WHEN p.owner_id = :account THEN 'owner' ELSE m.role END AS role, e.login
                FROM point p LEFT JOIN point_member m ON m.point_id = p.id AND m.account_id = :account
                       AND m.active AND m.in_roster
                LEFT JOIN account e ON e.id = m.account_id
                WHERE p.owner_id = :account OR m.id IS NOT NULL ORDER BY p.created_at, p.id
                """).param("account", account).query(Summary.class).list();
    }

    @Transactional
    public Summary create(UUID owner, ScheduleRequest request) {
        PointSettings settings = PointSettings.validate(new PointSettings(List.of(), request.config(),
                null, request.jobRoles() == null ? List.of() : request.jobRoles(), Map.of()));
        String name = PointSettings.text(request.name(), 2, 100);
        long number = db.sql("SELECT nextval('point_code_seq')").query(Long.class).single();
        Summary point = new Summary(UUID.randomUUID(), String.format(Locale.ROOT, "pg-%06d", number), name, "owner", null);
        db.sql("INSERT INTO point (id, owner_id, code, name, point_settings) VALUES (:id, :owner, :code, :name, CAST(:settings AS jsonb))")
                .param("id", point.id()).param("owner", owner).param("code", point.code()).param("name", name)
                .param("settings", json.writeValueAsString(settings.stored())).update();
        return point;
    }

    public PointIdentity pointIdentity(UUID account, UUID point) {
        Access access = access(account, point);
        return new PointIdentity(access.member(), access.code());
    }

    Access access(UUID account, UUID point) {
        if (point == null) throw ApiError.invalid("Укажите точку.");
        return db.sql("""
                SELECT p.owner_id = :account AS owned, m.id, m.role, a.name AS employee, p.code
                FROM point p LEFT JOIN point_member m ON m.point_id = p.id AND m.account_id = :account
                       AND m.active AND m.in_roster
                LEFT JOIN account a ON a.id = m.account_id
                WHERE p.id = :point AND (p.owner_id = :account OR m.id IS NOT NULL)
                """).param("point", point).param("account", account).query((rs, row) -> rs.getBoolean("owned")
                ? new Access(point, null, "owner", null, rs.getString("code"))
                : new Access(point, rs.getObject("id", UUID.class), rs.getString("role"),
                        rs.getString("employee"), rs.getString("code"))).optional().orElseThrow(ApiError::forbidden);
    }

    Point read(UUID id) {
        return queryPoint(id, false);
    }

    Point lock(UUID id) {
        return queryPoint(id, true);
    }

    private Point queryPoint(UUID id, boolean lock) {
        var row = db.sql("SELECT code, name, version, point_settings, payroll FROM point WHERE id = :id" + (lock ? " FOR UPDATE" : ""))
                .param("id", id).query((rs, number) -> new PointRow(rs.getString("code"), rs.getString("name"),
                        rs.getLong("version"), json.readValue(rs.getString("point_settings"), PointSettings.Stored.class),
                        json.readValue(rs.getString("payroll"), ObjectNode.class))).optional().orElseThrow(ApiError::unauthorized);
        var members = roster.members(id);
        return new Point(id, row.code(), row.name(), row.version(), row.settings().withRoster(members), members, row.payroll());
    }

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Map<String, Object> load(UUID account, UUID point) {
        Access access = access(account, point);
        return Map.of("company", view(read(access.point()), access));
    }

    ObjectNode view(Point point, Access access) {
        var response = json.createObjectNode();
        response.put("id", point.id().toString());
        response.put("name", point.name()).put("code", point.code()).put("publicCode", point.code());
        response.put("version", point.version()).put("role", access.role()).put("myEmployee", access.employee());
        var settings = point.settings();
        response.set("employees", json.valueToTree(settings.employees()));
        response.set("config", json.valueToTree(settings.config()));
        response.set("rates", access.owner() ? json.valueToTree(settings.rates()) : json.createObjectNode());
        response.set("employeeRoles", access.role().equals("staff") ? json.createObjectNode() : json.valueToTree(settings.employeeRoles()));
        response.set("jobRoles", access.owner() ? json.valueToTree(settings.jobRoles()) : json.valueToTree(settings.jobRoles().stream()
                .map(job -> Map.of("id", job.id(), "name", job.name())).toList()));
        response.set("payments", payments(point, access));
        response.set("payrollCalculations", json.valueToTree(payrollJournal.list(access)));
        var jobNames = new HashMap<String, String>();
        for (var job : settings.jobRoles()) jobNames.put(job.id(), job.name());
        response.set("schedule", json.valueToTree(db.sql("""
                SELECT s.*, e.name AS employee
                FROM shift s JOIN point_member m ON m.id = s.member_id JOIN account e ON e.id = m.account_id
                WHERE s.point_id = :point ORDER BY s.shift_date, s.position
                """).param("point", point.id()).query((rs, row) -> shift(rs, access, jobNames)).list()));
        return response;
    }

    ObjectNode payments(Point point, Access access) {
        var names = new HashMap<String, String>();
        for (var member : point.roster()) {
            if (access.owner() || member.id().equals(access.member())) names.put(member.id().toString(), member.name());
        }
        var result = json.createObjectNode();
        for (var field : point.payroll().properties()) {
            if (field.getKey().startsWith("__") && field.getValue() instanceof ObjectNode nested) {
                var section = result.putObject(field.getKey());
                for (var entry : nested.properties()) {
                    String key = displayPayrollKey(entry.getKey(), names);
                    if (key != null) section.set(key, entry.getValue());
                }
            } else {
                String key = displayPayrollKey(field.getKey(), names);
                if (key != null) result.set(key, field.getValue());
            }
        }
        return result;
    }

    private static String displayPayrollKey(String key, Map<String, String> names) {
        int separator = key.lastIndexOf('|');
        if (separator < 0) return null;
        String name = names.get(key.substring(separator + 1));
        return name == null ? null : key.substring(0, separator + 1) + name;
    }

    private ObjectNode shift(ResultSet rs, Access access, Map<String, String> jobNames) throws SQLException {
        String employee = rs.getString("employee");
        String jobId = rs.getString("job_id");
        var result = json.createObjectNode().put("id", rs.getString("id")).put("date", rs.getString("shift_date"))
                .put("position", rs.getInt("position")).put("employee", employee).put("kind", rs.getString("kind"))
                .put("start", rs.getObject("start_time", LocalTime.class).toString())
                .put("end", rs.getObject("end_time", LocalTime.class).toString())
                .put("jobRoleId", jobId).put("jobRoleName", jobNames.getOrDefault(jobId, ""));
        if (access.owner() || rs.getObject("member_id", UUID.class).equals(access.member())) {
            result.put("rate", rs.getBigDecimal("rate")).put("pay", rs.getBigDecimal("pay"));
        }
        return result;
    }

    @Transactional
    public Map<String, Object> change(UUID account, ScheduleRequest request) {
        Point point = lock(access(account, request.pointId()).point());
        Access access = access(account, point.id());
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
                // Only points already using a flat rate may keep it when no jobs are configured.
                var flatRate = settings.jobRoles().isEmpty() ? settings.rates() : null;
                var config = request.config() == null ? null : request.config().withPayrollMode(settings.config().payrollMode());
                if (request.jobRoles() != null && settings.employeeRoles().values().stream()
                        .anyMatch(id -> request.jobRoles().stream().noneMatch(job -> job != null && id.equals(job.id())))) {
                    throw ApiError.invalid("Сначала назначьте сотрудникам другую должность.");
                }
                settings = PointSettings.validate(new PointSettings(settings.employees(), config,
                        flatRate, request.jobRoles(), settings.employeeRoles()));
                if (db.sql("SELECT EXISTS (SELECT 1 FROM shift WHERE point_id = :id AND position >= :positions)")
                        .param("id", point.id()).param("positions", settings.config().positions()).query(Boolean.class).single()) {
                    throw ApiError.invalid("Сначала освободите удаляемые места смен.");
                }
                roster.syncJobs(point.roster(), settings.employeeRoles());
            }
            case "assign" -> {
                access.requireScheduler();
                assign(point, access, request);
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
                """).param("id", point.id()).param("name", name).param("settings", json.writeValueAsString(settings.stored()))
                .param("payroll", json.writeValueAsString(point.payroll())).update();
        return read(point.id());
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

    private void assign(Point point, Access access, ScheduleRequest request) {
        var settings = point.settings();
        var config = settings.config();
        LocalDate date = RequestDates.parse(request.date());
        var workDay = config.hoursFor(date.getDayOfWeek().getValue() - 1);
        if (workDay == null) throw ApiError.invalid("В выбранный день точка не работает.");
        String kind = request.kind() == null ? "" : request.kind();
        boolean fullShift = kind.equals("shift");
        LocalTime start = PointSettings.time(fullShift ? workDay.opens() : request.start());
        LocalTime end = PointSettings.time(fullShift ? workDay.closes() : request.end());
        if (!start.isBefore(end) || start.isBefore(PointSettings.time(workDay.opens()))
                || end.isAfter(PointSettings.time(workDay.closes()))) {
            throw ApiError.invalid("Время смены должно быть в пределах " + workDay.opens() + "–" + workDay.closes() + ".");
        }
        if (request.position() == null || request.position() < 0 || request.position() >= config.positions()
                || request.employeeIndex() == null || request.employeeIndex() < 0 || request.employeeIndex() >= settings.employees().size()) {
            throw ApiError.invalid("Проверьте сотрудника и место в смене.");
        }
        String employee = settings.employees().get(request.employeeIndex());
        UUID member = PointRoster.requireMember(point.roster(), employee);
        String jobId = settings.employeeRoles().get(employee);
        var job = settings.jobRoles().stream().filter(value -> value.id().equals(jobId)).findFirst().orElse(null);
        if (!settings.jobRoles().isEmpty() && job == null) {
            throw ApiError.invalid("Назначьте сотруднику должность в разделе «Сотрудники».");
        }
        var rates = settings.rates();
        if (job == null && rates == null) throw ApiError.invalid("Сначала добавьте должность и ставки.");
        var paidAs = job == null ? new PointSettings.Job("", "", rates.shift(), rates.half(), rates.hour()) : job;
        BigDecimal rate = paidAs.rate(kind);
        BigDecimal pay = kind.equals("hour") ? rate.multiply(BigDecimal.valueOf(Duration.between(start, end).toMinutes()))
                .divide(BigDecimal.valueOf(60), 2, RoundingMode.HALF_UP) : rate;
        int inserted = db.sql("""
                INSERT INTO shift (id, point_id, shift_date, position, member_id, kind, start_time, end_time, rate, pay, job_id)
                VALUES (:id, :point, :date, :position, :member, :kind, :start, :end, :rate, :pay, :job)
                ON CONFLICT (point_id, shift_date, position) DO NOTHING
                """).param("id", UUID.randomUUID()).param("point", point.id()).param("date", date)
                .param("position", request.position()).param("member", member).param("kind", kind)
                .param("start", start).param("end", end).param("rate", rate).param("pay", pay)
                .param("job", paidAs.id()).update();
        if (inserted == 0) throw ApiError.conflict("Место на эту дату уже занято.");
    }

}
