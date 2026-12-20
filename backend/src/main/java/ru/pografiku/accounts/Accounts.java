package ru.pografiku.accounts;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.Secrets;

@Service
public class Accounts {
    public static final String COOKIE = "pg_account";
    static final Duration SESSION_AGE = Duration.ofDays(7);
    private static final String DUMMY_PASSWORD_HASH = Secrets.dummyPasswordHash();

    public record User(UUID id, String email, boolean owner) {}
    public record SignedIn(User user, String token) {}
    private record Identity(UUID id, String email, String hash, boolean confirmed, boolean owner, boolean blocked) {}

    private final JdbcClient db;
    private final ObjectProvider<JavaMailSender> mail;
    private final String sender;
    private final String publicUrl;
    private final boolean secure;

    Accounts(JdbcClient db, ObjectProvider<JavaMailSender> mail,
             @Value("${pografiku.mail-from}") String sender, @Value("${pografiku.public-url}") String publicUrl,
             @Value("${PG_SECURE_COOKIES:true}") boolean secure) {
        this.db = db;
        this.mail = mail;
        this.sender = sender;
        this.publicUrl = publicUrl.endsWith("/") ? publicUrl : publicUrl + "/";
        this.secure = secure;
    }

    public static String email(String value) {
        String normalized = value == null ? "" : value.strip().toLowerCase(Locale.ROOT);
        if (normalized.length() > 254 || !normalized.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) {
            throw ApiError.invalid("Укажите корректный email.");
        }
        return normalized;
    }

    @Transactional
    public void register(String email, String password) {
        String passwordHash = Secrets.passwordHash(password);
        var account = db.sql("""
                INSERT INTO account (id, email, password_hash) VALUES (:id, :email, :password)
                ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
                WHERE account.owner_registration AND NOT account.verified
                RETURNING id
                """).param("id", UUID.randomUUID()).param("email", email).param("password", passwordHash)
                .query(UUID.class).optional();
        if (account.isPresent()) {
            String token = replaceLink(account.get(), "confirm", Duration.ofHours(24));
            send(email, "Подтверждение email — По графику", "Подтвердите email в «По графику»:\n"
                    + publicUrl + "#type=confirm&token=" + token);
        }
    }

    @Transactional
    public void confirm(String token) {
        UUID account = consume(token, "confirm");
        db.sql("UPDATE account SET verified = true WHERE id = :id").param("id", account).update();
    }

    @Transactional
    public SignedIn login(String email, String password) {
        var account = identity("email", email).filter(Identity::owner);
        boolean correct = Secrets.matches(password, account.map(Identity::hash).orElse(DUMMY_PASSWORD_HASH));
        if (!correct || account.isEmpty()) {
            throw new ApiError(HttpStatus.UNAUTHORIZED, "Неверный email или пароль.", Map.of("code", "invalid_credentials"));
        }
        Identity identity = account.orElseThrow();
        if (!identity.confirmed()) {
            throw new ApiError(HttpStatus.FORBIDDEN, "Подтвердите email по ссылке из письма.", Map.of("code", "email_not_confirmed"));
        }
        return new SignedIn(new User(identity.id(), identity.email(), true), issue(identity.id(), "session", SESSION_AGE));
    }

    @Transactional
    public SignedIn loginMember(String login, String password) {
        var identity = identity("login", login).filter(account -> !account.owner());
        var hash = identity.map(Identity::hash).filter(value -> !value.isEmpty()).orElse(DUMMY_PASSWORD_HASH);
        boolean correct = Secrets.matches(password, hash);
        if (!correct || identity.isEmpty() || identity.get().hash().isEmpty() || identity.get().blocked()) {
            throw new ApiError(HttpStatus.UNAUTHORIZED, "Неверный логин или пароль либо доступ заблокирован.");
        }
        var account = identity.orElseThrow();
        return new SignedIn(new User(account.id(), account.email(), account.owner()), issue(account.id(), "session", SESSION_AGE));
    }

    public UUID createParticipant(UUID owner, String name, String login, String rawEmail, String password) {
        String email = rawEmail == null || rawEmail.isBlank() ? null : email(rawEmail);
        UUID id = UUID.randomUUID();
        try {
            db.sql("""
                    INSERT INTO account (id, name, login, email, password_hash, owner_registration, created_by)
                    VALUES (:id, :name, :login, :email, :password, false, :owner)
                    """).param("id", id).param("name", name).param("login", login).param("email", email)
                    .param("password", Secrets.passwordHash(password)).param("owner", owner).update();
        } catch (DuplicateKeyException error) {
            throw ApiError.conflict("Этот логин или email уже используется.");
        }
        return id;
    }

    public void resetParticipantPassword(UUID owner, UUID account, String password) {
        if (db.sql("""
                SELECT id FROM account WHERE id = :id AND created_by = :owner AND NOT owner_registration FOR UPDATE
                """).param("id", account).param("owner", owner).query(UUID.class).optional().isEmpty()) {
            throw ApiError.forbidden();
        }
        updatePassword(account, Secrets.passwordHash(password));
    }

    public void setParticipantBlocked(UUID owner, UUID account, boolean blocked) {
        int changed = db.sql("""
                UPDATE account SET blocked = :blocked
                WHERE id = :id AND created_by = :owner AND NOT owner_registration
                """).param("blocked", blocked).param("id", account).param("owner", owner).update();
        if (changed == 0) throw ApiError.forbidden();
        if (blocked) {
            db.sql("DELETE FROM account_token WHERE account_id = :id")
                    .param("id", account).update();
        }
    }

    private Optional<Identity> identity(String column, Object value) {
        return db.sql("SELECT id, email, password_hash, verified, owner_registration, blocked FROM account WHERE " + column + " = :value FOR UPDATE")
                .param("value", value).query((rs, row) -> new Identity(rs.getObject("id", UUID.class), rs.getString("email"),
                        rs.getString("password_hash"), rs.getBoolean("verified"), rs.getBoolean("owner_registration"),
                        rs.getBoolean("blocked"))).optional();
    }

    public String sessionCookie(String value) {
        return ResponseCookie.from(COOKIE, value).path("/api").httpOnly(true).secure(secure)
                .sameSite("Strict").maxAge(value.isEmpty() ? Duration.ZERO : SESSION_AGE).build().toString();
    }

    public User current(String token) {
        return tokenUser(token, "session");
    }

    public User require(String token) {
        User user = current(token);
        if (user == null) {
            throw ApiError.unauthorized();
        }
        return user;
    }

    public User requireOwner(String token) {
        var user = require(token);
        if (!user.owner()) throw ApiError.forbidden();
        return user;
    }

    User recovery(String token) {
        return tokenUser(token, "reset");
    }

    private User tokenUser(String token, String purpose) {
        if (token == null || !token.matches("[a-f0-9]{64}")) {
            return null;
        }
        return db.sql("""
                SELECT a.id, a.email, a.owner_registration FROM account a JOIN account_token t ON t.account_id = a.id
                WHERE t.token_hash = :hash AND t.purpose = :purpose AND t.expires_at > now() AND NOT a.blocked AND (a.verified OR (t.purpose = 'session' AND NOT a.owner_registration))
                """).param("hash", Secrets.digest(token)).param("purpose", purpose)
                .query((rs, row) -> new User(rs.getObject("id", UUID.class), rs.getString("email"), rs.getBoolean("owner_registration")))
                .optional().orElse(null);
    }

    void logout(String token) {
        if (token != null) {
            db.sql("DELETE FROM account_token WHERE token_hash = :hash AND purpose = 'session'")
                    .param("hash", Secrets.digest(token)).update();
        }
    }

    @Transactional
    public void requestReset(String email) {
        var account = db.sql("SELECT id FROM account WHERE email = :email AND verified AND owner_registration FOR UPDATE")
                .param("email", email).query(UUID.class).optional();
        if (account.isPresent()) {
            String token = replaceLink(account.get(), "reset", Duration.ofHours(1));
            send(email, "Восстановление доступа — По графику", "Задайте новый пароль для «По графику»:\n"
                    + publicUrl + "#type=recovery&token=" + token);
        }
    }

    @Transactional
    public void reset(String token, String password) {
        String hash = Secrets.passwordHash(password);
        User account = recovery(token);
        if (account == null) {
            throw ApiError.invalid("Ссылка недействительна или истекла. Запросите новое письмо.");
        }
        db.sql("SELECT id FROM account WHERE id = :id FOR UPDATE").param("id", account.id()).query(UUID.class).single();
        updatePassword(consume(token, "reset"), hash);
    }

    @Transactional
    public void changePassword(String token, String password) {
        String hash = Secrets.passwordHash(password);
        UUID account = require(token).id();
        db.sql("SELECT id FROM account WHERE id = :id FOR UPDATE").param("id", account).query(UUID.class).single();
        require(token);
        db.sql("UPDATE account SET password_hash = :hash WHERE id = :id").param("id", account).param("hash", hash).update();
        db.sql("DELETE FROM account_token WHERE account_id = :id AND token_hash <> :current")
                .param("id", account).param("current", Secrets.digest(token)).update();
    }

    public void resetFromPoint(UUID account, String password) {
        updatePassword(account, Secrets.passwordHash(password));
    }

    private void updatePassword(UUID account, String hash) {
        db.sql("UPDATE account SET password_hash = :hash WHERE id = :id").param("id", account).param("hash", hash).update();
        db.sql("DELETE FROM account_token WHERE account_id = :id").param("id", account).update();
    }

    private String replaceLink(UUID account, String purpose, Duration duration) {
        db.sql("DELETE FROM account_token WHERE account_id = :id AND purpose = :purpose")
                .param("id", account).param("purpose", purpose).update();
        return issue(account, purpose, duration);
    }

    private String issue(UUID account, String purpose, Duration age) {
        String token = Secrets.random(32);
        db.sql("INSERT INTO account_token (token_hash, account_id, purpose, expires_at) VALUES (:hash, :id, :purpose, :expires)")
                .param("hash", Secrets.digest(token)).param("id", account).param("purpose", purpose)
                .param("expires", OffsetDateTime.now(ZoneOffset.UTC).plus(age)).update();
        return token;
    }

    private UUID consume(String token, String purpose) {
        if (token == null || !token.matches("[a-f0-9]{64}")) {
            throw ApiError.invalid("Ссылка недействительна или истекла. Запросите новое письмо.");
        }
        return db.sql("""
                DELETE FROM account_token WHERE token_hash = :hash AND purpose = :purpose AND expires_at > now()
                RETURNING account_id
                """).param("hash", Secrets.digest(token)).param("purpose", purpose).query(UUID.class).optional()
                .orElseThrow(() -> ApiError.invalid("Ссылка недействительна или истекла. Запросите новое письмо."));
    }

    private void send(String address, String subject, String body) {
        JavaMailSender smtp = mail.getIfAvailable();
        if (smtp == null || sender.isBlank()) {
            throw new ApiError(HttpStatus.SERVICE_UNAVAILABLE, "Отправка писем пока недоступна.");
        }
        var message = new SimpleMailMessage();
        message.setFrom(sender);
        message.setTo(address);
        message.setSubject(subject);
        message.setText(body);
        try {
            smtp.send(message);
        } catch (org.springframework.mail.MailException error) {
            throw new ApiError(HttpStatus.SERVICE_UNAVAILABLE, "Не удалось отправить письмо. Повторите позже.");
        }
    }
}
