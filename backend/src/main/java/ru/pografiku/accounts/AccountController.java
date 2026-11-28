package ru.pografiku.accounts;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.Collections;
import java.util.Map;

import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.RequestLimits;

@RestController
class AccountController {
    record Request(String action, String email, String password, String token) {}

    private final Accounts accounts;
    private final RequestLimits limits;
    private final boolean secure;

    AccountController(Accounts accounts, RequestLimits limits, @Value("${PG_SECURE_COOKIES:true}") boolean secure) {
        this.accounts = accounts;
        this.limits = limits;
        this.secure = secure;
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
                limits.check("owner-login-ip", http.getRemoteAddr(), 60);
                String email = Accounts.email(request.email());
                limits.check("owner-login-account", email, 15);
                var signed = accounts.login(email, password);
                yield withCookie(signed.token(), Accounts.SESSION_AGE).body(session(signed.user()));
            }
            case "session" -> ok(session(request.token() == null ? accounts.current(cookie) : accounts.recovery(request.token())));
            case "logout" -> {
                accounts.logout(cookie);
                yield withCookie("", Duration.ZERO).body(Map.of());
            }
            case "password" -> {
                if (request.token() == null) {
                    accounts.changePassword(cookie, password);
                    yield ok(Map.of());
                }
                limits.check("reset-password", http.getRemoteAddr(), 30);
                accounts.reset(request.token(), password);
                yield withCookie("", Duration.ZERO).body(Map.of());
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

    private ResponseEntity.BodyBuilder withCookie(String value, Duration maxAge) {
        String header = ResponseCookie.from(Accounts.COOKIE, value).path("/api").httpOnly(true).secure(secure)
                .sameSite("Strict").maxAge(maxAge).build().toString();
        return ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store").header(HttpHeaders.SET_COOKIE, header);
    }
}
