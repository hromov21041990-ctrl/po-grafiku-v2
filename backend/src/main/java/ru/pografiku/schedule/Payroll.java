package ru.pografiku.schedule;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.UUID;

import ru.pografiku.shared.ApiError;

@Service
class Payroll {
    private final Points points;
    private final PayrollJournal journal;

    Payroll(Points points, PayrollJournal journal) {
        this.points = points;
        this.journal = journal;
    }

    @Transactional
    public Map<String, Object> change(UUID account, ScheduleRequest request) {
        var point = points.lock(points.access(account, request.pointId()).point());
        var access = points.access(account, point.id());
        access.requireOwner();
        if (!"payrollCalculation".equals(request.action())) {
            throw ApiError.conflict("Обновите страницу, чтобы пользоваться новым журналом выплат.");
        }
        String operation = request.operation();
        if (operation == null) throw ApiError.invalid("Выберите операцию.");
        if (operation.equals("create") && journal.alreadyCreated(point.id(), request)) {
            return result(point, access);
        }
        if (request.expectedVersion() == null || request.expectedVersion() != point.version()) {
            throw ApiError.conflict("Данные изменились. Обновите страницу.");
        }
        if (operation.equals("create")) {
            journal.create(point.id(), request);
        } else {
            journal.update(point.id(), request);
        }
        return result(points.save(point, point.name(), point.settings()), access);
    }

    private Map<String, Object> result(Points.Point point, Points.Access access) {
        return Map.of("result", Map.of("calculations", journal.list(access), "version", point.version()));
    }
}
