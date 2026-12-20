package ru.pografiku.shared;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.function.Supplier;

@Service
public class LoginAudit {
    private static final Logger LOG = LoggerFactory.getLogger(LoginAudit.class);
    private static final String RETENTION_CUTOFF = "now() - interval '7 days'";

    public record Attempt(String loginKind, String identifier, String pointCode, String ipAddress,
                          String outcome, OffsetDateTime createdAt) {}

    private final JdbcClient db;

    LoginAudit(JdbcClient db) {
        this.db = db;
    }

    public <T> T owner(String email, String ip, Supplier<T> login) {
        return record("owner", normalize(email, 254), null, ip, login);
    }

    public <T> T member(String loginName, String pointCode, String ip, Supplier<T> login) {
        return record("member", normalize(loginName, 40), normalize(pointCode, 32), ip, login);
    }

    private <T> T record(String kind, String identifier, String pointCode, String ip, Supplier<T> login) {
        String outcome = "error";
        try {
            T result = login.get();
            outcome = "success";
            return result;
        } catch (ApiError error) {
            if (error.status() == HttpStatus.TOO_MANY_REQUESTS) outcome = "rate_limited";
            else if (error.status().is4xxClientError()) outcome = "rejected";
            throw error;
        } finally {
            try {
                db.sql("""
                        INSERT INTO login_attempt (login_kind, identifier, point_code, ip_address, outcome)
                        VALUES (:kind, :identifier, :point, CAST(:ip AS inet), :outcome)
                        """).param("kind", kind).param("identifier", identifier).param("point", pointCode)
                        .param("ip", ip.split("%", 2)[0]).param("outcome", outcome).update();
            } catch (DataAccessException failure) {
                LOG.warn("Could not save login audit entry ({})", failure.getClass().getSimpleName());
            }
        }
    }

    public List<Attempt> recent() {
        return db.sql("""
                SELECT login_kind, identifier, point_code, host(ip_address) AS ip_address, outcome, created_at
                FROM login_attempt WHERE created_at >= %s
                ORDER BY created_at DESC, id DESC LIMIT 50
                """.formatted(RETENTION_CUTOFF)).query(Attempt.class).list();
    }

    @Scheduled(fixedDelay = 900_000)
    void removeExpired() {
        db.sql("DELETE FROM login_attempt WHERE created_at < " + RETENTION_CUTOFF).update();
    }

    private static String normalize(String value, int maxLength) {
        if (value == null) return null;
        String normalized = value.strip().toLowerCase(Locale.ROOT);
        if (normalized.isEmpty() || normalized.length() > maxLength || normalized.codePoints().anyMatch(Character::isISOControl)) {
            return null;
        }
        return normalized;
    }
}
