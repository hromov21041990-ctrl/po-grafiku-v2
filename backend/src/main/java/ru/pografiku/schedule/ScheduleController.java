package ru.pografiku.schedule;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

import ru.pografiku.accounts.Accounts;
import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.RequestLimits;

@RestController
class ScheduleController {
    private final Accounts accounts;
    private final Points points;
    private final Members members;
    private final Payroll payroll;
    private final RequestLimits limits;

    ScheduleController(Accounts accounts, Points points, Members members, Payroll payroll, RequestLimits limits) {
        this.accounts = accounts;
        this.points = points;
        this.members = members;
        this.payroll = payroll;
        this.limits = limits;
    }

    @GetMapping("/api/health")
    Map<String, String> health() {
        return Map.of("status", "ok");
    }

    @PostMapping(value = "/api/schedule", consumes = "application/json")
    ResponseEntity<?> schedule(@RequestBody ScheduleRequest request,
                               @CookieValue(name = Accounts.COOKIE, required = false) String cookie, HttpServletRequest http) {
        if (request.action() == null) throw ApiError.invalid("Укажите действие.");
        Object result = switch (request.action()) {
            case "emailPoints" -> Map.of("points", points.list(accounts.require(cookie).id()));
            case "emailCreate" -> Map.of("point", points.create(accounts.require(cookie).id(), request));
            case "emailEnter" -> points.enter(accounts.require(cookie).id(), request.pointId(), cookie);
            case "load" -> points.load(request.session());
            case "assign", "remove", "settings", "security" -> points.change(request);
            case "payrollWeekly", "payrollMonthly" -> payroll.change(request);
            case "memberList" -> members.list(request.session());
            case "memberIssue", "memberRole", "memberDisable" -> members.change(request);
            case "memberLogin" -> {
                limits.check("member-ip", http.getRemoteAddr(), 90);
                limits.check("member-login", String.valueOf(request.code()).strip().toLowerCase(java.util.Locale.ROOT) + ":"
                        + String.valueOf(request.login()).strip().toLowerCase(java.util.Locale.ROOT), 20);
                yield members.login(request);
            }
            case "memberChangePassword" -> members.firstPassword(request);
            case "resetPassword" -> {
                limits.check("point-recovery", http.getRemoteAddr(), 15);
                yield points.recover(request);
            }
            case "logout" -> {
                points.logout(request.session());
                yield Map.of();
            }
            default -> throw ApiError.invalid("Неизвестное действие.");
        };
        return ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store").body(result);
    }
}
