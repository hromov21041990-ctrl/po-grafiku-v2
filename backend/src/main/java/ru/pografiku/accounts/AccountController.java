package ru.pografiku.accounts;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.Collections;
import java.util.Map;

import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.LoginAudit;
import ru.pografiku.shared.RequestLimits;

@RestController
class AccountController {
    record Request(String action, String email, String password, String token) {}

    private final Accounts accounts;
    private final RequestLimits limits;
    private final LoginAudit audit;
    AccountController(Accounts accounts, RequestLimits limits, LoginAudit audit) {
        this.accounts = accounts;
        this.limits = limits;
        this.audit = audit;
    }

    @PostMapping(value = "/api/account", consumes = "application/json")
    ResponseEntity<?> auth(@RequestBody Request request, @CookieValue(name = Accounts.COOKIE, required = false) String cookie,
                           HttpServletRequest http) {
        if (request.action() == null) {
            throw ApiError.invalid("Укажите действие.");
        }
        String password = request.password() == null ? "" : request.password();
        return switch (request.action()) {
            case "signup", "resetRequest" -> {
                limits.check("mail-ip", http.getRemoteAddr(), 20);
                String email = Accounts.email(request.email());
                limits.check("mail-account", email, 5);
                if (request.action().equals("signup")) {
                    accounts.register(email, password);
                } else {
                    accounts.requestReset(email);
                }
                yield ok(Map.of());
            }
            case "confirm" -> {
                limits.check("confirm", http.getRemoteAddr(), 50);
                accounts.confirm(request.token());
                yield ok(Map.of());
            }
            case "login" -> {
                String ip = http.getRemoteAddr();
                var signed = audit.owner(request.email(), ip, () -> {
                    limits.check("owner-login-ip", ip, 60);
                    String email = Accounts.email(request.email());
                    limits.check("owner-login-account", email, 15);
                    return accounts.login(email, password);
                });
                yield withCookie(signed.token()).body(session(signed.user()));
            }
            case "session" -> ok(session(request.token() == null ? accounts.current(cookie) : accounts.recovery(request.token())));
            case "logout" -> {
                accounts.logout(cookie);
                yield withCookie("").body(Map.of());
            }
            case "password" -> {
                if (request.token() == null) {
                    accounts.changePassword(cookie, password);
                    yield ok(Map.of());
                }
                limits.check("reset-password", http.getRemoteAddr(), 30);
                accounts.reset(request.token(), password);
                yield withCookie("").body(Map.of());
            }
            default -> throw ApiError.invalid("Неизвестное действие.");
        };
    }

    private static Map<String, Object> session(Accounts.User user) {
        return Collections.singletonMap("session", user == null ? null : Map.of("user", user));
    }

    private static ResponseEntity<?> ok(Object body) {
        return ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store").body(body);
    }

    private ResponseEntity.BodyBuilder withCookie(String value) {
        return ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header(HttpHeaders.SET_COOKIE, accounts.sessionCookie(value));
    }
}
