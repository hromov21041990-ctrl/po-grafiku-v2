package ru.pografiku.admin;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.Secrets;

@Service
public class ServiceAdminAccess {
    public static final String COOKIE = "pg_service_admin";
    private static final Duration SESSION_AGE = Duration.ofHours(8);
    private final ConcurrentHashMap<String, Instant> sessions = new ConcurrentHashMap<>();
    private final byte[] credentials;
    private final boolean enabled;
    private final boolean secure;

    ServiceAdminAccess(@Value("${pografiku.service-admin.login}") String login,
                       @Value("${pografiku.service-admin.password}") String password,
                       @Value("${PG_SECURE_COOKIES:true}") boolean secure) {
        this.enabled = !login.isBlank() && !password.isBlank();
        this.credentials = digest(login, password);
        this.secure = secure;
    }

    String login(String login, String password) {
        if (!enabled) throw new ApiError(HttpStatus.SERVICE_UNAVAILABLE, "Вход в панель сервиса пока не настроен.");
        if (login == null || password == null || !MessageDigest.isEqual(credentials, digest(login, password))) {
            throw new ApiError(HttpStatus.UNAUTHORIZED, "Неверный логин или пароль администратора сервиса.");
        }

        Instant now = Instant.now();
        sessions.entrySet().removeIf(session -> !session.getValue().isAfter(now));
        String token = Secrets.random(32);
        sessions.put(Secrets.digest(token), now.plus(SESSION_AGE));
        return token;
    }

    public boolean isAllowed(String token) {
        if (!enabled || token == null || !token.matches("[a-f0-9]{64}")) return false;
        String hash = Secrets.digest(token);
        Instant expires = sessions.get(hash);
        if (expires == null) return false;
        if (expires.isAfter(Instant.now())) return true;
        sessions.remove(hash, expires);
        return false;
    }

    void logout(String token) {
        if (token != null && token.matches("[a-f0-9]{64}")) sessions.remove(Secrets.digest(token));
    }

    String cookie(String value) {
        return ResponseCookie.from(COOKIE, value).path("/api").httpOnly(true).secure(secure)
                .sameSite("Strict").maxAge(value.isEmpty() ? Duration.ZERO : SESSION_AGE).build().toString();
    }

    private static byte[] digest(String login, String password) {
        return Secrets.digest(login.length() + ":" + login + password).getBytes(StandardCharsets.US_ASCII);
    }
}
