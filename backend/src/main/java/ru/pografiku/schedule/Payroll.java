package ru.pografiku.schedule;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.Map;

import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.RequestDates;

@Service
class Payroll {
    private final JdbcClient db;
    private final Points points;

    Payroll(JdbcClient db, Points points) {
        this.db = db;
        this.points = points;
    }

    @Transactional
    public Map<String, Object> change(ScheduleRequest request) {
        var point = points.lock(points.access(request.session()).point());
        points.access(request.session()).requireOwner();
        if (request.expectedVersion() == null || request.expectedVersion() != point.version()) {
            throw ApiError.conflict("Данные изменились. Обновите страницу.");
        }
        PointSettings settings = point.settings();
        String operation = request.operation();
        if (operation == null) throw ApiError.invalid("Выберите операцию.");
        boolean monthly = request.action().equals("payrollMonthly");
        if (monthly && operation.equals("mode")) {
            settings = settings.withMode(request.period());
        } else {
            String employee = PointSettings.text(request.employee(), 1, 80);
            if (!settings.employees().contains(employee) && !hasShifts(point, employee)) throw ApiError.invalid("Сотрудник не найден.");
            if (monthly) {
                monthly(point, request, employee);
            } else {
                weekly(point, request, employee);
            }
        }
        var updated = points.save(point, point.name(), settings);
        return Map.of("result", Map.of("payments", updated.payroll(), "config", updated.settings().config(), "version", updated.version()));
    }

    private void weekly(Points.Point point, ScheduleRequest request, String employee) {
        String week = request.week();
        LocalDate start = "all".equals(week) ? null : RequestDates.parse(week);
        if (start != null && start.getDayOfWeek() != DayOfWeek.MONDAY) throw ApiError.invalid("Выберите начало недели.");
        String key = week + "|" + employee;
        ObjectNode dates = section(point.payroll(), "__fines");
        switch (request.operation()) {
            case "fine" -> dates.put(key, PointSettings.money(request.amount(), false));
            case "mark" -> {
                BigDecimal fines = start == null ? fines(dates, "", employee) : dates.path(key).decimalValue(BigDecimal.ZERO);
                BigDecimal net = gross(point, employee, start, start == null ? null : start.plusDays(7)).subtract(fines);
                mark(point.payroll(), key, net);
            }
            case "unmark" -> point.payroll().remove(key);
            default -> throw ApiError.invalid("Неизвестная операция с выплатой.");
        }
    }

    private void monthly(Points.Point point, ScheduleRequest request, String employee) {
        YearMonth month = month(request.period());
        String key = month + "|" + employee;
        String salary = "salary|" + key;
        ObjectNode payment = point.payroll();
        ObjectNode dates = section(payment, "__fines");
        ObjectNode advances = section(payment, "__advances");
        JsonNode advance = advances.path(key);
        BigDecimal amount = advance.path("amount").decimalValue(BigDecimal.ZERO);
        switch (request.operation()) {
            case "fine" -> dates.put(key, PointSettings.money(request.amount(), false));
            case "advance" -> {
                if (advance.hasNonNull("at")) throw ApiError.conflict("Снимите отметку выплаты аванса, чтобы изменить сумму.");
                BigDecimal value = PointSettings.money(request.amount(), false);
                if (value.signum() < 0) throw ApiError.invalid("Аванс должен быть положительным или нулевым.");
                advances.putObject(key).put("amount", value);
            }
            case "advance_paid" -> mark(advances, key, amount);
            case "advance_unpaid" -> advances.putObject(key).put("amount", amount);
            case "salary_paid" -> {
                BigDecimal paidAdvance = advance.hasNonNull("at") ? amount : BigDecimal.ZERO;
                BigDecimal total = gross(point, employee, month.atDay(1), month.plusMonths(1).atDay(1))
                        .subtract(fines(dates, month.toString(), employee)).subtract(paidAdvance);
                if (total.signum() <= 0) throw ApiError.invalid("Нет положительной суммы к выплате.");
                mark(payment, salary, total);
            }
            case "salary_unpaid" -> payment.remove(salary);
            default -> throw ApiError.invalid("Неизвестная операция с выплатой.");
        }
    }

    private boolean hasShifts(Points.Point point, String employee) {
        return db.sql("SELECT EXISTS (SELECT 1 FROM shift WHERE point_id = :point AND employee = :employee)")
                .param("point", point.id()).param("employee", employee).query(Boolean.class).single();
    }

    private BigDecimal gross(Points.Point point, String employee, LocalDate start, LocalDate end) {
        var statement = db.sql("SELECT COALESCE(sum(pay), 0) FROM shift WHERE point_id = :point AND employee = :employee"
                + (start == null ? "" : " AND shift_date >= :start AND shift_date < :end"))
                .param("point", point.id()).param("employee", employee);
        if (start != null) statement.param("start", start).param("end", end);
        return statement.query(BigDecimal.class).single();
    }

    private static void mark(ObjectNode section, String key, BigDecimal value) {
        if (value.signum() < 0) throw ApiError.invalid("Сумма к выплате не может быть отрицательной.");
        if (section.path(key).hasNonNull("at")) throw ApiError.conflict("Выплата уже отмечена.");
        section.putObject(key).put("amount", value).put("at", Instant.now().toString());
    }

    private static BigDecimal fines(ObjectNode dates, String prefix, String employee) {
        return dates.properties().stream().filter(entry -> entry.getKey().startsWith(prefix) && entry.getKey().endsWith("|" + employee))
                .map(entry -> entry.getValue().decimalValue(BigDecimal.ZERO)).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static ObjectNode section(ObjectNode payments, String key) {
        return payments.get(key) instanceof ObjectNode data ? data : payments.putObject(key);
    }

    private static YearMonth month(String raw) {
        try {
            if (raw == null || !raw.matches("20[0-9]{2}-[0-9]{2}")) throw ApiError.invalid("Выберите месяц.");
            return YearMonth.parse(raw);
        } catch (DateTimeParseException error) {
            throw ApiError.invalid("Выберите корректный месяц.");
        }
    }
}
