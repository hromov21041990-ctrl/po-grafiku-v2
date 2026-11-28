package ru.pografiku.support;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.Set;

import ru.pografiku.accounts.Accounts;
import ru.pografiku.admin.ServiceAdminAccess;
import ru.pografiku.schedule.Points;
import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.RequestLimits;
import ru.pografiku.shared.Secrets;

@RestController
class SupportController {
    private static final Set<String> ADMIN = Set.of("adminList", "adminRead", "adminSeen", "adminCount", "adminReply");
    private final Support support;
    private final ServiceAdminAccess adminAccess;
    private final Accounts accounts;
    private final Points points;
    private final RequestLimits limits;
    private final SupportNotifications notifications;

    SupportController(Support support, ServiceAdminAccess adminAccess, Accounts accounts, Points points,
                      RequestLimits limits, SupportNotifications notifications) {
        this.support = support;
        this.adminAccess = adminAccess;
        this.accounts = accounts;
        this.points = points;
        this.limits = limits;
        this.notifications = notifications;
    }

    @PostMapping(value = "/api/support", consumes = "application/json")
    ResponseEntity<?> handle(@RequestBody Support.Request request, @CookieValue(name = Accounts.COOKIE, required = false) String cookie,
                             HttpServletRequest http) {
        if (request.action() == null) throw ApiError.invalid("Укажите действие.");
        boolean admin = ADMIN.contains(request.action());
        var account = accounts.current(cookie);
        if (admin && !adminAccess.isAllowed(account)) throw ApiError.forbidden();
        Support.Visitor visitor = admin ? null : visitor(request, account);
        Object result = switch (request.action()) {
            case "adminCount" -> Map.of("unread", support.unread());
            case "supportList", "adminList" -> support.list(request, visitor);
            case "supportRead", "adminRead" -> support.read(request, visitor);
            case "supportSeen", "adminSeen" -> {
                support.seen(request, visitor);
                yield Map.of("ok", true);
            }
            case "supportReply", "adminReply" -> {
                if (visitor != null) {
                    limits.check("reply-user", visitor.key(), 30, 3600);
                    limits.check("reply-ip", http.getRemoteAddr(), 60, 3600);
                }
                support.reply(request, visitor);
                yield Map.of("ok", true);
            }
            case "supportSubmit" -> {
                if (request.website() != null && !request.website().isBlank()) yield Map.of("ok", true);
                if (request.requestId() == null) throw ApiError.invalid("Проверьте номер запроса.");
                var existing = support.existing(visitor, request.requestId());
                if (existing != null) yield Map.of("ok", true, "ticketId", existing);
                limits.check("submit-ip", http.getRemoteAddr(), 5, 3600);
                limits.check("submit-user", visitor.key(), 5, 3600);
                var submitted = support.submit(request, visitor);
                if (submitted.created()) notifications.notify(submitted.id(), request, visitor);
                yield Map.of("ok", true, "ticketId", submitted.id());
            }
            default -> throw ApiError.invalid("Неизвестное действие.");
        };
        return ResponseEntity.ok().header(HttpHeaders.CACHE_CONTROL, "no-store").body(result);
    }

    private Support.Visitor visitor(Support.Request request, Accounts.User account) {
        if (request.transport() != null && request.transport().token() != null) {
            var session = points.sessionIdentity(request.transport().token());
            String identity = session.accountId() != null ? "account:" + session.accountId() : "member:" + session.memberId();
            return visitor(identity, session.role(), session.pointCode());
        }
        if (account != null) return visitor("account:" + account.id(), "owner", "");
        if (request.guestKey() == null || !request.guestKey().matches("[a-f0-9]{64}")) throw ApiError.unauthorized();
        return visitor("guest:" + request.guestKey(), "guest", "");
    }

    private Support.Visitor visitor(String identity, String role, String code) {
        return new Support.Visitor(Secrets.digest("support:" + identity), role, code);
    }
}
