package ru.pografiku.schedule;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import ru.pografiku.accounts.Accounts;
import ru.pografiku.shared.ApiError;

@Service
class Members {
    record SignedIn(Map<String, Object> entry, String accountToken) {}
    record AccessRow(UUID accountId, String employee, String login, String role, boolean active) {}

    private final Points points;
    private final PointRoster roster;
    private final Accounts accounts;

    Members(Points points, PointRoster roster, Accounts accounts) {
        this.points = points;
        this.roster = roster;
        this.accounts = accounts;
    }

    @Transactional
    public SignedIn login(ScheduleRequest request) {
        String login = request.login() == null ? "" : request.login().strip().toLowerCase(Locale.ROOT);
        String password = request.password() == null ? "" : request.password();
        var signed = accounts.loginMember(login, password);
        return new SignedIn(Map.of("points", points.list(signed.user().id()), "canCreate", false), signed.token());
    }

    Map<String, Object> list(UUID account, UUID point) {
        var access = points.access(account, point);
        access.requireOwner();
        return Map.of("members", roster.members(access.point()).stream().filter(PointRoster.Member::inRoster)
                .map(member -> new AccessRow(member.accountId(), member.name(), member.login(), member.role(), member.active()))
                .toList());
    }

    static String role(String role) {
        if (!"point_admin".equals(role) && !"staff".equals(role)) throw ApiError.invalid("Выберите роль сотрудника.");
        return role;
    }
}
