package ru.pografiku.schedule;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.Secrets;

@Service
class Members {
    private record Identity(UUID id, UUID point, String employee, String login, String role, String hash, boolean temporary) {}
    private static final String DUMMY_HASH = Secrets.passwordHash(Secrets.random(32));

    private final JdbcClient db;
    private final Points points;

    Members(JdbcClient db, Points points) {
        this.db = db;
        this.points = points;
    }

    @Transactional
    public Map<String, Object> login(ScheduleRequest request) {
        String code = request.code() == null ? "" : request.code().strip().toLowerCase(Locale.ROOT);
        String login = request.login() == null ? "" : request.login().strip().toLowerCase(Locale.ROOT);
        String password = request.password() == null ? "" : request.password();
        var pointId = db.sql("SELECT id FROM point WHERE code = :code").param("code", code).query(UUID.class).optional();
        if (pointId.isPresent()) points.lock(pointId.get());
        var identity = db.sql("""
                SELECT id, point_id, employee, login, role, password_hash, must_change_password
                FROM member WHERE point_id = :point AND login = :login AND active
                """).param("point", pointId.orElse(null)).param("login", login).query((rs, row) -> new Identity(
                rs.getObject("id", UUID.class), rs.getObject("point_id", UUID.class), rs.getString("employee"),
                rs.getString("login"), rs.getString("role"), rs.getString("password_hash"), rs.getBoolean("must_change_password")))
                .optional();
        boolean correct = Secrets.matches(password, identity.map(Identity::hash).orElse(DUMMY_HASH));
        if (!correct || identity.isEmpty()) throw new ApiError(HttpStatus.UNAUTHORIZED, "Неверный ID точки, логин или пароль.");
        var member = identity.orElseThrow();
        String token = points.newSession(member.point(), null, null, member.id());
        if (member.temporary()) {
            return Map.of("token", token, "mustChangePassword", true, "employee", member.employee(), "login", member.login());
        }
        return Map.of("token", token, "company", points.view(points.read(member.point()),
                new Points.Access(member.point(), null, member.id(), member.role(), member.employee(), false)));
    }

    @Transactional
    public Map<String, Object> firstPassword(ScheduleRequest request) {
        var point = points.lock(points.access(request.session()).point());
        var access = points.access(request.session());
        if (!access.temporary()) throw ApiError.forbidden();
        String password = request.newPassword() == null ? "" : request.newPassword();
        db.sql("""
                UPDATE member SET password_hash = :password, must_change_password = false WHERE id = :id
                """).param("password", Secrets.passwordHash(password)).param("id", access.member()).update();
        revoke(access.member());
        String token = points.newSession(point.id(), null, null, access.member());
        return Map.of("token", token, "company", points.view(point, access));
    }

    Map<String, Object> list(String token) {
        var access = points.access(token);
        access.requireOwner();
        return Map.of("members", db.sql("""
                SELECT employee AS employee_name, login, role, active, must_change_password
                FROM member WHERE point_id = :id ORDER BY employee
                """).param("id", access.point()).query().listOfRows());
    }

    @Transactional
    public Map<String, Object> change(ScheduleRequest request) {
        var point = points.lock(points.access(request.session()).point());
        points.access(request.session()).requireOwner();
        String employee = request.employee();
        if (!point.settings().employees().contains(employee)) throw ApiError.invalid("Сотрудник не найден.");
        if (request.action().equals("memberIssue")) return issue(request, point.id(), employee);
        UUID id = db.sql("SELECT id FROM member WHERE point_id = :point AND employee = :employee")
                .param("point", point.id()).param("employee", employee).query(UUID.class).optional()
                .orElseThrow(() -> ApiError.invalid("Сначала выдайте личный доступ."));
        if (request.action().equals("memberRole")) {
            db.sql("UPDATE member SET role = :role WHERE id = :id").param("role", role(request.memberRole())).param("id", id).update();
        } else {
            db.sql("UPDATE member SET active = false WHERE id = :id").param("id", id).update();
        }
        revoke(id);
        return Map.of();
    }

    private Map<String, Object> issue(ScheduleRequest request, UUID point, String employee) {
        String login = request.login() == null ? "" : request.login().strip().toLowerCase(Locale.ROOT);
        if (login.isEmpty()) login = "u" + Secrets.random(4);
        if (!login.matches("[a-z0-9._-]{3,40}")) throw ApiError.invalid("Логин должен содержать 3–40 латинских букв, цифр, точек, дефисов или подчёркиваний.");
        boolean taken = db.sql("SELECT EXISTS (SELECT 1 FROM member WHERE point_id = :point AND login = :login AND employee <> :employee)")
                .param("point", point).param("login", login).param("employee", employee).query(Boolean.class).single();
        if (taken) throw ApiError.conflict("Этот логин уже используется.");
        String password = Secrets.random(10);
        UUID member = db.sql("""
                INSERT INTO member (id, point_id, employee, login, role, password_hash)
                VALUES (:id, :point, :employee, :login, :role, :password)
                ON CONFLICT (point_id, employee) DO UPDATE SET login = EXCLUDED.login, role = EXCLUDED.role,
                    password_hash = EXCLUDED.password_hash, active = true, must_change_password = true
                RETURNING id
                """).param("id", UUID.randomUUID()).param("point", point).param("employee", employee).param("login", login)
                .param("role", role(request.memberRole())).param("password", Secrets.passwordHash(password)).query(UUID.class).single();
        revoke(member);
        return Map.of("credentials", Map.of("login", login, "password", password));
    }

    private void revoke(UUID member) {
        db.sql("DELETE FROM point_session WHERE member_id = :id").param("id", member).update();
    }

    private static String role(String role) {
        if (!"admin".equals(role) && !"staff".equals(role)) throw ApiError.invalid("Выберите роль сотрудника.");
        return role;
    }
}
