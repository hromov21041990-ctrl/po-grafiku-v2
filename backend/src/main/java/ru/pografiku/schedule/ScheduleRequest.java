package ru.pografiku.schedule;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

record ScheduleRequest(String action, String name, List<String> employees, PointSettings.Config config,
                       PointSettings.Rates rates, List<PointSettings.Job> jobRoles, Map<String, String> employeeRoles,
                       UUID pointId, Long expectedVersion, String date, Integer position, Integer employeeIndex,
                       String kind, String start, String end, String jobRoleId, UUID id, String employee,
                       String operation, String week, String period, BigDecimal amount, String code, String login,
                       String password, String newPassword, String memberRole, Boolean rotateRecovery,
                       String recoveryCode, Transport transport) {
    record Transport(String token) {}

    PointSettings settings() {
        return new PointSettings(employees, config, rates, jobRoles, employeeRoles);
    }

    String session() {
        return transport == null ? null : transport.token();
    }
}
