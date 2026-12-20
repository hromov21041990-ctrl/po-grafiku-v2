package ru.pografiku.schedule;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;

import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.RequestDates;

@Service
class PayrollJournal {
    record EmployeeRow(UUID memberId, String name, Integer shifts, Long hourMinutes,
                       BigDecimal gross, BigDecimal adjustment, BigDecimal paidAmount, OffsetDateTime paidAt) {}
    record Calculation(UUID id, String from, String to, String note, OffsetDateTime createdAt,
                       boolean legacy, List<EmployeeRow> employees) {}

    private final JdbcClient db;

    PayrollJournal(JdbcClient db) {
        this.db = db;
    }

    List<Calculation> list(Points.Access access) {
        return db.sql("""
                SELECT c.id, c.period_from, c.period_to, c.note, c.created_at, c.legacy,
                       r.member_id, a.name, r.shift_count, r.hour_minutes, r.gross, r.adjustment, r.paid_amount, r.paid_at
                FROM payroll_calculation c
                LEFT JOIN payroll_calculation_member r ON r.calculation_id = c.id
                LEFT JOIN point_member m ON m.id = r.member_id
                LEFT JOIN account a ON a.id = m.account_id
                WHERE c.point_id = :point AND (:owner OR r.member_id = :member)
                ORDER BY c.created_at DESC, c.id, lower(a.name), r.member_id
                """).param("point", access.point()).param("owner", access.owner()).param("member", access.member())
                .query(rs -> {
                    var entries = new LinkedHashMap<UUID, Calculation>();
                    while (rs.next()) {
                        UUID id = rs.getObject("id", UUID.class);
                        var entry = entries.get(id);
                        if (entry == null) {
                            LocalDate from = rs.getObject("period_from", LocalDate.class);
                            LocalDate to = rs.getObject("period_to", LocalDate.class);
                            entry = new Calculation(id, from == null ? null : from.toString(),
                                    to == null ? null : to.toString(), rs.getString("note"),
                                    rs.getObject("created_at", OffsetDateTime.class), rs.getBoolean("legacy"),
                                    new ArrayList<>());
                            entries.put(id, entry);
                        }
                        UUID member = rs.getObject("member_id", UUID.class);
                        if (member != null) {
                            entry.employees().add(new EmployeeRow(member, rs.getString("name"),
                                    rs.getObject("shift_count", Integer.class), rs.getObject("hour_minutes", Long.class),
                                    rs.getBigDecimal("gross"), rs.getBigDecimal("adjustment"),
                                    rs.getBigDecimal("paid_amount"), rs.getObject("paid_at", OffsetDateTime.class)));
                        }
                    }
                    return List.copyOf(entries.values());
                });
    }

    boolean alreadyCreated(UUID point, ScheduleRequest request) {
        if (request.id() == null) return false;
        return db.sql("""
                SELECT EXISTS (SELECT 1 FROM payroll_calculation WHERE point_id = :point AND id = :id
                    AND NOT legacy AND period_from = :from AND period_to = :to AND note = :note)
                """).param("point", point).param("id", request.id())
                .param("from", RequestDates.parse(request.from())).param("to", RequestDates.parse(request.to()))
                .param("note", note(request.note())).query(Boolean.class).single();
    }

    void create(UUID point, ScheduleRequest request) {
        if (request.id() == null) throw ApiError.invalid("Не указан номер расчёта.");
        LocalDate from = RequestDates.parse(request.from());
        LocalDate to = RequestDates.parse(request.to());
        if (from.isAfter(to)) throw ApiError.invalid("Дата окончания должна быть не раньше начала периода.");
        int inserted = db.sql("""
                INSERT INTO payroll_calculation (id, point_id, period_from, period_to, note)
                VALUES (:id, :point, :from, :to, :note)
                ON CONFLICT (id) DO NOTHING
                """).param("id", request.id()).param("point", point).param("from", from).param("to", to)
                .param("note", note(request.note())).update();
        if (inserted == 0) throw ApiError.conflict("Расчёт уже существует. Обновите страницу.");
        db.sql("""
                INSERT INTO payroll_calculation_member
                    (point_id, calculation_id, member_id, shift_count, hour_minutes, gross)
                SELECT m.point_id, :calculation, m.id, COALESCE(s.shift_count, 0), COALESCE(s.hour_minutes, 0),
                    COALESCE(s.gross, 0)
                FROM point_member m LEFT JOIN (
                    SELECT member_id, count(*) FILTER (WHERE kind <> 'hour') AS shift_count,
                        sum(EXTRACT(EPOCH FROM (end_time - start_time)) / 60) FILTER (WHERE kind = 'hour') AS hour_minutes,
                        sum(pay) AS gross
                    FROM shift WHERE point_id = :point AND shift_date BETWEEN :from AND :to
                    GROUP BY member_id
                ) s ON s.member_id = m.id
                WHERE m.point_id = :point AND (m.in_roster OR s.member_id IS NOT NULL)
                """).param("calculation", request.id()).param("point", point).param("from", from).param("to", to).update();
    }

    void update(UUID point, ScheduleRequest request) {
        if (request.id() == null) throw ApiError.invalid("Выберите расчёт.");
        boolean legacy = db.sql("SELECT legacy FROM payroll_calculation WHERE point_id = :point AND id = :id")
                .param("point", point).param("id", request.id()).query(Boolean.class).optional()
                .orElseThrow(ApiError::forbidden);
        if ("note".equals(request.operation())) {
            db.sql("UPDATE payroll_calculation SET note = :note WHERE point_id = :point AND id = :id")
                    .param("note", note(request.note())).param("point", point).param("id", request.id()).update();
            return;
        }
        if (legacy) throw ApiError.invalid("Суммы старых выплат доступны для просмотра.");
        if (request.memberId() == null) throw ApiError.invalid("Выберите сотрудника.");
        var update = switch (request.operation()) {
            case "fine" -> db.sql("""
                    UPDATE payroll_calculation_member SET adjustment = :amount
                    WHERE point_id = :point AND calculation_id = :id AND member_id = :member AND paid_at IS NULL
                    """).param("amount", PointSettings.money(request.amount(), false));
            case "mark" -> db.sql("""
                    UPDATE payroll_calculation_member SET paid_amount = gross - adjustment, paid_at = now()
                    WHERE point_id = :point AND calculation_id = :id AND member_id = :member
                        AND paid_at IS NULL AND gross > adjustment
                    """);
            case "unmark" -> db.sql("""
                    UPDATE payroll_calculation_member SET paid_amount = NULL, paid_at = NULL
                    WHERE point_id = :point AND calculation_id = :id AND member_id = :member AND paid_at IS NOT NULL
                    """);
            default -> throw ApiError.invalid("Неизвестная операция с выплатой.");
        };
        int changed = update.param("point", point).param("id", request.id()).param("member", request.memberId()).update();
        if (changed != 1) throw ApiError.conflict("Выплата или сумма уже изменились. Проверьте расчёт.");
    }

    private static String note(String raw) {
        return PointSettings.text(raw == null ? "" : raw, 0, 250);
    }
}
