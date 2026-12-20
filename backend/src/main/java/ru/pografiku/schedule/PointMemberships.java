package ru.pografiku.schedule;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import ru.pografiku.accounts.Accounts;
import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.Secrets;

@Service
class PointMemberships {
    record Grant(UUID pointId, String role, boolean active, String jobId) {}
    record JobOption(String id, String name) {}
    record Option(UUID pointId, String name, String code, String role, boolean active,
                  String jobId, List<JobOption> jobs) {}
    record EmployeePoint(UUID pointId, String name, String code, String role, boolean active,
                         String jobId, String jobName) {}
    record Draft(String name, String login, String email, boolean canSetPassword, List<Option> points) {}
    record Employee(UUID accountId, String name, String login, boolean canChangeCredentials, boolean blocked, List<EmployeePoint> points) {}
    record SignInDetails(String login) {}
    record IssuedCredentials(SignInDetails signIn, String password) {
        @Override public String toString() { return "IssuedCredentials[redacted]"; }
    }
    private record Participant(UUID id, String name, String login, String email, UUID createdBy,
                               boolean ownerRegistration, boolean hasPassword) {
        boolean canSetPassword(UUID owner) { return !ownerRegistration && owner.equals(createdBy); }
    }

    private final JdbcClient db;
    private final Accounts accounts;
    private final Points points;
    private final PointRoster roster;

    PointMemberships(JdbcClient db, Accounts accounts, Points points, PointRoster roster) {
        this.db = db;
        this.accounts = accounts;
        this.points = points;
        this.roster = roster;
    }

    @Transactional(readOnly = true)
    public List<Employee> list(UUID owner) {
        return db.sql("""
                WITH memberships AS (
                    SELECT m.account_id, p.id AS point_id, p.name AS point_name, p.code, p.created_at, m.role, m.job_id,
                           (m.active AND m.in_roster) AS active,
                           (SELECT job->>'name'
                            FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.point_settings->'jobRoles') = 'array'
                                THEN p.point_settings->'jobRoles' ELSE '[]'::jsonb END) AS job
                            WHERE job->>'id' = m.job_id LIMIT 1) AS job_name
                    FROM point_member m JOIN point p ON p.id = m.point_id
                    WHERE p.owner_id = :owner
                )
                SELECT a.id, a.name, a.login, a.blocked, m.point_id, m.point_name, m.code, m.role, m.active, m.job_id, m.job_name,
                       (a.created_by = :owner AND NOT a.owner_registration) AS can_change_credentials
                FROM account a LEFT JOIN memberships m ON m.account_id = a.id
                WHERE (a.created_by = :owner AND NOT a.owner_registration) OR m.point_id IS NOT NULL
                ORDER BY lower(a.name), a.id, m.created_at, m.point_id
                """).param("owner", owner).query(rs -> {
            var employees = new LinkedHashMap<UUID, Employee>();
            while (rs.next()) {
                UUID account = rs.getObject("id", UUID.class);
                var employee = employees.get(account);
                if (employee == null) {
                    employee = new Employee(account, rs.getString("name"), rs.getString("login"),
                            rs.getBoolean("can_change_credentials"), rs.getBoolean("blocked"), new ArrayList<>());
                    employees.put(account, employee);
                }
                UUID pointId = rs.getObject("point_id", UUID.class);
                if (pointId != null) {
                    employee.points().add(new EmployeePoint(pointId, rs.getString("point_name"),
                            rs.getString("code"), rs.getString("role"), rs.getBoolean("active"),
                            rs.getString("job_id"), rs.getString("job_name")));
                }
            }
            return List.copyOf(employees.values());
        });
    }

    @Transactional(readOnly = true)
    public Draft options(UUID owner, UUID source, UUID account) {
        if (source != null) requireOwnedPoint(owner, source);
        var participant = account == null ? null : requireParticipant(owner, source, account);
        var options = db.sql("""
                SELECT p.id, p.name, p.code, m.role, m.job_id, COALESCE(m.active AND m.in_roster, false) AS active
                FROM point p LEFT JOIN point_member m ON p.id = m.point_id AND m.account_id = :account
                WHERE p.owner_id = :owner ORDER BY p.created_at, p.id
                """).param("account", account).param("owner", owner).query((rs, row) -> {
            UUID point = rs.getObject("id", UUID.class);
            String role = rs.getString("role");
            return new Option(point, rs.getString("name"), rs.getString("code"), role == null ? "staff" : role,
                    rs.getBoolean("active") || (participant == null && point.equals(source)),
                    rs.getString("job_id"), List.of());
        }).list();
        options = options.stream().map(option -> new Option(option.pointId(), option.name(), option.code(),
                option.role(), option.active(), option.jobId(), points.read(option.pointId()).settings().jobRoles().stream()
                .map(job -> new JobOption(job.id(), job.name())).toList())).toList();
        return participant == null ? new Draft("", "", "", true, options)
                : new Draft(participant.name(), participant.login(), participant.email(),
                        participant.canSetPassword(owner), options);
    }

    @Transactional
    public IssuedCredentials create(UUID owner, UUID source, String rawName, String rawLogin, String email,
                                    String password, List<Grant> requested) {
        String name = PointSettings.text(rawName, 1, 80);
        if (name.contains("|")) throw ApiError.invalid("Имя сотрудника должно быть без символа |.");
        String login = normalizeLogin(rawLogin);
        var grants = grants(requested);
        if (grants.stream().anyMatch(grant -> !grant.active())) {
            throw ApiError.invalid("Укажите только точки, к которым нужно открыть доступ.");
        }
        lockPoints(owner, source, grants);
        UUID id = accounts.createParticipant(owner, name, login, email, password == null ? "" : password);
        var participant = new Participant(id, name, login, email, owner, false, true);
        for (Grant grant : grants) apply(grant, participant);
        return new IssuedCredentials(signInDetails(participant), password);
    }

    @Transactional
    public void saveAccess(UUID owner, UUID source, UUID account, List<Grant> requested) {
        var grants = grants(requested);
        lockAccountChanges(account);
        lockPoints(owner, source, grants);
        var participant = requireParticipant(owner, source, account);
        for (Grant grant : grants) apply(grant, participant);
    }

    @Transactional
    public void changeDetails(UUID owner, UUID account, String rawName, String newLogin) {
        String login = normalizeLogin(newLogin);
        String name = PointSettings.text(rawName, 1, 80);
        if (name.contains("|")) throw ApiError.invalid("ФИО сотрудника должно быть без символа |.");
        lockAccountChanges(account);
        var participant = requireParticipant(owner, null, account);
        if (!participant.canSetPassword(owner)) throw ApiError.forbidden();
        if (login.equals(participant.login()) && name.equals(participant.name())) return;

        var affected = db.sql("""
                SELECT id FROM point WHERE id IN (
                    SELECT point_id FROM point_member WHERE account_id = :account
                ) ORDER BY id FOR UPDATE
                """).param("account", account).query(UUID.class).list();
        if (!name.equals(participant.name()) && db.sql("""
                SELECT EXISTS (
                    SELECT 1 FROM point_member own
                    JOIN point_member other ON other.point_id = own.point_id AND other.account_id <> own.account_id
                    JOIN account a ON a.id = other.account_id
                    WHERE own.account_id = :account AND lower(a.name) = lower(:name)
                )
                """).param("account", account).param("name", name).query(Boolean.class).single()) {
            throw ApiError.conflict("На одной из точек уже есть сотрудник с таким ФИО.");
        }
        try {
            db.sql("UPDATE account SET name = :name, login = :login WHERE id = :account")
                    .param("name", name).param("login", login).param("account", account).update();
        } catch (DuplicateKeyException error) {
            throw ApiError.conflict("Этот логин уже используется.");
        }
        affected.forEach(this::bumpVersion);
    }

    @Transactional
    public void setBlocked(UUID owner, UUID account, boolean blocked) {
        lockAccountChanges(account);
        accounts.setParticipantBlocked(owner, account, blocked);
    }

    @Transactional
    public IssuedCredentials resetPassword(UUID owner, UUID account) {
        lockAccountChanges(account);
        var participant = requireParticipant(owner, null, account);
        if (!participant.canSetPassword(owner)) throw ApiError.forbidden();
        var details = signInDetails(participant);
        return new IssuedCredentials(details, renewPassword(owner, account));
    }

    private SignInDetails signInDetails(Participant participant) {
        if (participant.login() == null || participant.login().isBlank()) {
            throw ApiError.conflict("Сначала задайте сотруднику логин.");
        }
        return new SignInDetails(participant.login());
    }

    private String renewPassword(UUID owner, UUID account) {
        String password = "Aa1" + Secrets.random(16);
        accounts.resetParticipantPassword(owner, account, password);
        return password;
    }

    private static String normalizeLogin(String rawLogin) {
        String login = rawLogin == null ? "" : rawLogin.strip().toLowerCase(Locale.ROOT);
        if (!login.matches("[a-z0-9._-]{3,40}")) {
            throw ApiError.invalid("Укажите логин из 3–40 латинских букв, цифр, точек, дефисов или подчёркиваний.");
        }
        return login;
    }

    private void lockAccountChanges(UUID account) {
        if (account == null) throw ApiError.invalid("Выберите участника.");
        // Serialize edits of this account before taking point locks, even when it has no points yet.
        db.sql("SELECT true FROM pg_advisory_xact_lock(hashtextextended(CAST(:account AS text), 589316))")
                .param("account", account).query(Boolean.class).single();
    }

    private Participant requireParticipant(UUID owner, UUID point, UUID account) {
        if (account == null) throw ApiError.invalid("Выберите участника.");
        return db.sql("""
                SELECT a.id, a.name, a.login, a.email, a.created_by, a.owner_registration,
                       a.password_hash <> '' AS has_password
                FROM account a WHERE a.id = :account AND (
                    (CAST(:point AS uuid) IS NULL AND a.created_by = :owner AND NOT a.owner_registration)
                    OR EXISTS (
                        SELECT 1 FROM point_member m JOIN point p ON p.id = m.point_id
                        WHERE m.account_id = a.id AND p.owner_id = :owner
                          AND (CAST(:point AS uuid) IS NULL OR p.id = :point)
                    )
                )
                """).param("owner", owner).param("point", point).param("account", account)
                .query(Participant.class).optional().orElseThrow(ApiError::forbidden);
    }

    private void requireOwnedPoint(UUID owner, UUID point) {
        if (point == null || !db.sql("SELECT EXISTS (SELECT 1 FROM point WHERE id = :point AND owner_id = :owner)")
                .param("point", point).param("owner", owner).query(Boolean.class).single()) throw ApiError.forbidden();
    }

    private static List<Grant> grants(List<Grant> requested) {
        if (requested == null) return List.of();
        var ids = new HashSet<UUID>();
        return requested.stream().map(grant -> {
            if (grant == null || grant.pointId() == null || !ids.add(grant.pointId())) {
                throw ApiError.invalid("Точки должны быть указаны по одному разу.");
            }
            return new Grant(grant.pointId(), Members.role(grant.role()), grant.active(), grant.jobId());
        }).toList();
    }

    private void lockPoints(UUID owner, UUID source, List<Grant> grants) {
        var ids = new HashSet<UUID>();
        if (source != null) ids.add(source);
        grants.forEach(grant -> ids.add(grant.pointId()));
        if (ids.isEmpty()) return;
        var owned = db.sql("SELECT id FROM point WHERE owner_id = :owner AND id IN (:ids) ORDER BY id FOR UPDATE")
                .param("owner", owner).param("ids", ids).query(UUID.class).list();
        if (owned.size() != ids.size()) throw ApiError.forbidden();
    }

    private void apply(Grant grant, Participant participant) {
        UUID point = grant.pointId();
        var member = roster.byAccount(point, participant.id());
        if (!grant.active()) {
            if (member != null && (member.active() || member.inRoster())) {
                db.sql("UPDATE point_member SET active = false, in_roster = false WHERE id = :id").param("id", member.id()).update();
                bumpVersion(point);
            }
            return;
        }
        if (!participant.hasPassword()) throw ApiError.invalid("Установите пароль участника перед включением доступа.");
        var jobs = points.read(point).settings().jobRoles();
        if (jobs.stream().noneMatch(job -> job.id().equals(grant.jobId()))) {
            throw ApiError.invalid("Выберите должность сотрудника для каждой точки.");
        }
        if (member != null && member.active() && member.inRoster() && member.role().equals(grant.role())
                && grant.jobId().equals(member.jobId())) return;

        var current = roster.members(point);
        if (current.stream().anyMatch(row -> !row.accountId().equals(participant.id()) && row.name().equalsIgnoreCase(participant.name()))) {
            throw ApiError.conflict("В выбранной точке уже есть сотрудник с таким именем.");
        }
        if ((member == null || !member.inRoster()) && current.stream().filter(PointRoster.Member::inRoster).count() >= 50) {
            throw ApiError.invalid("В выбранной точке достигнут предел сотрудников.");
        }
        int order = current.stream().mapToInt(PointRoster.Member::rosterOrder).max().orElse(-1) + 1;
        UUID memberId = member == null ? roster.add(point, participant.id(), order, grant.jobId()) : member.id();
        db.sql("""
                UPDATE point_member SET role = :role, active = true, in_roster = true, job_id = :job,
                    roster_order = CASE WHEN in_roster THEN roster_order ELSE :order END WHERE id = :id
                """).param("role", grant.role()).param("job", grant.jobId()).param("order", order).param("id", memberId).update();
        bumpVersion(point);
    }

    private void bumpVersion(UUID point) {
        db.sql("UPDATE point SET version = version + 1 WHERE id = :id").param("id", point).update();
    }
}
