package ru.pografiku.schedule;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import ru.pografiku.accounts.Accounts;
import ru.pografiku.shared.ApiError;

@RestController
class PointMembershipController {
    record Request(String action, UUID pointId, UUID accountId, String name, String login, String email,
                   String password, List<PointMemberships.Grant> grants, Boolean blocked) {}

    private final Accounts accounts;
    private final PointMemberships memberships;

    PointMembershipController(Accounts accounts, PointMemberships memberships) {
        this.accounts = accounts;
        this.memberships = memberships;
    }

    @PostMapping(value = "/api/team", consumes = "application/json")
    ResponseEntity<?> handle(@RequestBody Request request, @CookieValue(name = Accounts.COOKIE, required = false) String cookie) {
        if (request.action() == null) throw ApiError.invalid("Укажите действие.");
        UUID owner = accounts.requireOwner(cookie).id();
        var response = ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store");
        return switch (request.action()) {
            case "list" -> response.body(Map.of("employees", memberships.list(owner)));
            case "options" -> response.body(memberships.options(owner, request.pointId(), request.accountId()));
            case "create" -> response.body(issued(memberships.create(owner, request.pointId(), request.name(),
                    request.login(), request.email(), request.password(), request.grants())));
            case "save" -> {
                memberships.saveAccess(owner, request.pointId(), request.accountId(), request.grants());
                yield response.body(Map.of());
            }
            case "changeDetails" -> {
                memberships.changeDetails(owner, request.accountId(), request.name(), request.login());
                yield response.body(Map.of());
            }
            case "setBlocked" -> {
                if (request.blocked() == null) throw ApiError.invalid("Укажите состояние доступа.");
                memberships.setBlocked(owner, request.accountId(), request.blocked());
                yield response.body(Map.of());
            }
            case "resetPassword" -> response.body(issued(memberships.resetPassword(owner, request.accountId())));
            default -> throw ApiError.invalid("Неизвестное действие.");
        };
    }

    private static Map<String, ?> issued(PointMemberships.IssuedCredentials credentials) {
        return credentials == null ? Map.of() : Map.of("credentials", credentials);
    }
}
