package ru.pografiku.schedule;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import ru.pografiku.shared.ApiError;

@Service
class PointRoster {
    record Member(UUID id, UUID accountId, String name, String login, String role, boolean active,
                  boolean inRoster, int rosterOrder, String jobId) {}

    private static final String MEMBERS = """
            SELECT m.id, m.account_id, a.name, a.login, m.role, m.active,
                   m.in_roster, m.roster_order, m.job_id
            FROM point_member m JOIN account a ON a.id = m.account_id
            WHERE m.point_id = :point
            """;

    private final JdbcClient db;

    PointRoster(JdbcClient db) {
        this.db = db;
    }

    List<Member> members(UUID point) {
        return db.sql(MEMBERS + "ORDER BY m.roster_order, m.id").param("point", point).query(Member.class).list();
    }

    Member byAccount(UUID point, UUID account) {
        return db.sql(MEMBERS + " AND m.account_id = :account").param("point", point).param("account", account)
                .query(Member.class).optional().orElse(null);
    }

    void syncJobs(List<Member> members, Map<String, String> jobs) {
        for (Member member : members) {
            if (member.inRoster()) assignJob(member.id(), jobs.get(member.name()));
        }
    }

    UUID add(UUID point, UUID account, int order, String job) {
        UUID member = UUID.randomUUID();
        db.sql("""
                INSERT INTO point_member (id, point_id, account_id, roster_order, job_id)
                VALUES (:id, :point, :account, :order, :job)
                """).param("id", member).param("point", point).param("account", account)
                .param("order", order).param("job", job).update();
        return member;
    }

    void assignJob(UUID member, String job) {
        db.sql("UPDATE point_member SET job_id = :job WHERE id = :id").param("job", job).param("id", member).update();
    }

    static UUID requireMember(List<Member> members, String name) {
        return members.stream().filter(member -> member.name().equals(name)).map(Member::id).findFirst()
                .orElseThrow(() -> ApiError.invalid("Сотрудник не найден."));
    }
}
