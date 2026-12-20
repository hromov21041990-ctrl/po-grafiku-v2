package ru.pografiku.admin;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.RequestLimits;

@RestController
class ServiceAdminSessionController {
    record Request(String action, String login, String password) {}

    private final ServiceAdminAccess access;
    private final RequestLimits limits;

    ServiceAdminSessionController(ServiceAdminAccess access, RequestLimits limits) {
        this.access = access;
        this.limits = limits;
    }

    @PostMapping(value = "/api/admin/session", consumes = "application/json")
    ResponseEntity<?> handle(@RequestBody Request request,
                             @CookieValue(name = ServiceAdminAccess.COOKIE, required = false) String cookie,
                             HttpServletRequest http) {
        if (request.action() == null) throw ApiError.invalid("Укажите действие.");
        String token = switch (request.action()) {
            case "login" -> {
                limits.check("service-admin-login", http.getRemoteAddr(), 15);
                yield access.login(request.login(), request.password());
            }
            case "logout" -> {
                access.logout(cookie);
                yield "";
            }
            default -> throw ApiError.invalid("Неизвестное действие.");
        };
        return ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store")
                .header(HttpHeaders.SET_COOKIE, access.cookie(token)).body(Map.of());
    }
}
