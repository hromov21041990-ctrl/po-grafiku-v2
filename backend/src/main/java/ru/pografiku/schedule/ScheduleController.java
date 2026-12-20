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
import ru.pografiku.shared.LoginAudit;
import ru.pografiku.shared.RequestLimits;

@RestController
class ScheduleController {
    private final Accounts accounts;
    private final Points points;
    private final Members members;
    private final Payroll payroll;
    private final RequestLimits limits;
    private final LoginAudit audit;

    ScheduleController(Accounts accounts, Points points, Members members, Payroll payroll, RequestLimits limits, LoginAudit audit) {
        this.accounts = accounts;
        this.points = points;
        this.members = members;
        this.payroll = payroll;
        this.limits = limits;
        this.audit = audit;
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
            case "emailPoints" -> {
                var account = accounts.require(cookie);
                yield Map.of("points", points.list(account.id()), "canCreate", account.owner());
            }
            case "emailCreate" -> Map.of("point", points.create(accounts.requireOwner(cookie).id(), request));
            case "emailEnter", "load" -> points.load(accounts.require(cookie).id(), request.pointId());
            case "assign", "remove", "settings", "security" -> points.change(accounts.require(cookie).id(), request);
            case "payrollWeekly", "payrollMonthly", "payrollCalculation" -> payroll.change(accounts.require(cookie).id(), request);
            case "memberList" -> members.list(accounts.require(cookie).id(), request.pointId());
            case "memberLogin" -> {
                String ip = http.getRemoteAddr();
                yield audit.member(request.login(), null, ip, () -> {
                    limits.check("member-ip", ip, 90);
                    limits.check("member-login", String.valueOf(request.login()).strip().toLowerCase(java.util.Locale.ROOT), 20);
                    return members.login(request);
                });
            }
            case "resetPassword" -> {
                limits.check("point-recovery", http.getRemoteAddr(), 15);
                yield points.recover(request);
            }
            default -> throw ApiError.invalid("Неизвестное действие.");
        };
        var response = ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store");
        if (result instanceof Members.SignedIn signed) {
            response.header(HttpHeaders.SET_COOKIE, accounts.sessionCookie(signed.accountToken()));
            return response.body(signed.entry());
        }
        return response.body(result);
    }
}
