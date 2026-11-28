package ru.pografiku.support;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import ru.pografiku.accounts.Accounts;
import ru.pografiku.shared.ApiError;
import ru.pografiku.shared.RequestDates;

@Service
class Support {
    private static final Set<String> CATEGORIES = Set.of("bug", "question", "idea", "access");
    private static final Set<String> STATUSES = Set.of("new", "in_progress", "resolved");
    private static final String UNREAD = "(admin_seen_at IS NULL OR last_user_at > admin_seen_at)";
    private static final String COLUMNS = "id, company_code, category, title, message, contact_email, sender_role, status, support_version, "
            + String.join(", ", java.util.stream.Stream.of("created_at", "updated_at", "last_user_at", "last_admin_at", "admin_seen_at", "user_seen_at")
                    .map(Support::wireTime).toList());
    private static final Pattern SECRET = Pattern.compile(
            "(?:bearer\\s+[a-z0-9._-]{8,}|eyJ[a-z0-9_-]{8,}\\.[a-z0-9_-]{8,}\\.[a-z0-9_-]{8,}|"
            + "\\b[a-z][a-z0-9_]{1,15}_(?:secret|publishable)_[a-z0-9_-]{8,}\\b|\\b\\d{7,}:[a-z0-9_-]{25,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|"
            + "\\b[0-9a-f]{64}\\b|\\b[0-9a-f]{8}(?:-[0-9a-f]{8}){5}\\b|"
            + "(?:парол[ььяею]|password|токен|token|api[_ -]?key|секрет|secret|резервный\\s+код|код\\s+восстановления)"
            + "\\s*(?:[:=]\\s*|[«\"'])(?!\\[скрыто])\\S{3,}|https?://\\S*[#?](?:\\S*&)?(?:access_token|refresh_token|token|code)=)",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    record Request(String action, String category, String title, String message, String email, String pointCode,
                   String website, String guestKey, Transport transport, UUID requestId, UUID ticketId,
                   String status, String point, String from, String search, Integer offset, Integer eventOffset,
                   Integer version, String seenAt) {}
    record Transport(String token) {}
    record Visitor(String key, String role, String code) {}
    record Submitted(UUID id, boolean created) {}
    private record State(int version, String status) {}

    private final JdbcClient db;

    Support(JdbcClient db) {
        this.db = db;
    }

    long unread() {
        return db.sql("SELECT count(*) FROM support_ticket WHERE " + UNREAD).query(Long.class).single();
    }

    UUID existing(Visitor visitor, UUID request) {
        return db.sql("SELECT id FROM support_ticket WHERE requester_hash = :hash AND request_id = :request")
                .param("hash", visitor.key()).param("request", request).query(UUID.class).optional().orElse(null);
    }

    @Transactional
    public Submitted submit(Request request, Visitor visitor) {
        String title = bounded(request.title(), 4, 120);
        String message = bounded(request.message(), 15, 4000);
        String email = Accounts.email(bounded(request.email(), 1, 200));
        String code = visitor.code().isEmpty() ? clean(request.pointCode()) : visitor.code();
        if (request.category() == null || !CATEGORIES.contains(request.category()) || !code.matches("(?:[a-z0-9-]{4,32})?")) {
            throw ApiError.invalid("Проверьте тип обращения и ID точки.");
        }
        rejectSecrets(title + "\n" + message + "\n" + email);
        var inserted = db.sql("""
                INSERT INTO support_ticket (id, requester_hash, request_id, company_code, category, title, message, contact_email, sender_role)
                VALUES (:id, :hash, :request, :code, :category, :title, :message, :email, :role)
                ON CONFLICT (requester_hash, request_id) DO NOTHING RETURNING id
                """).param("id", UUID.randomUUID()).param("hash", visitor.key()).param("request", request.requestId())
                .param("code", code).param("category", request.category()).param("title", title).param("message", message)
                .param("email", email).param("role", visitor.role()).query(UUID.class).optional();
        if (inserted.isEmpty()) return new Submitted(existing(visitor, request.requestId()), false);
        UUID ticket = inserted.orElseThrow();
        event(ticket, null, "user", "", "new", "created");
        return new Submitted(ticket, true);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Map<String, Object> list(Request request, Visitor visitor) {
        var params = new LinkedHashMap<String, Object>();
        var filters = new ArrayList<String>();
        if (visitor != null) filter(filters, params, "requester_hash = :requester", "requester", visitor.key());
        String status = clean(request.status()), category = clean(request.category()), point = clean(request.point());
        String search = bounded(request.search(), 0, 120), from = clean(request.from());
        if (!status.isEmpty()) {
            if (!STATUSES.contains(status)) throw ApiError.invalid("Неизвестный статус обращения.");
            filter(filters, params, "status = :status", "status", status);
        }
        if (!category.isEmpty()) {
            if (!CATEGORIES.contains(category)) throw ApiError.invalid("Неизвестный тип обращения.");
            filter(filters, params, "category = :category", "category", category);
        }
        if (!point.isEmpty()) {
            if (!point.matches("[a-z0-9-]{1,32}")) throw ApiError.invalid("Неверный ID точки.");
            filter(filters, params, "company_code LIKE :point", "point", "%" + point + "%");
        }
        if (!from.isEmpty()) filter(filters, params, "created_at >= :from", "from", RequestDates.parse(from).atStartOfDay(java.time.ZoneOffset.ofHours(5)).toOffsetDateTime());
        if (!search.isEmpty()) {
            if (search.matches("[a-fA-F0-9-]{36}")) {
                try {
                    filter(filters, params, "id = :id", "id", UUID.fromString(search));
                } catch (IllegalArgumentException error) {
                    throw ApiError.invalid("Неверный номер обращения.");
                }
            } else {
                filter(filters, params, "strpos(lower(title), lower(:title)) > 0", "title", search);
            }
        }
        String where = filters.isEmpty() ? "" : " WHERE " + String.join(" AND ", filters);
        long total = db.sql("SELECT count(*) FROM support_ticket" + where).params(params).query(Long.class).single();
        var tickets = db.sql("SELECT " + COLUMNS + ", " + UNREAD + " AS admin_unread FROM support_ticket" + where
                + " ORDER BY updated_at DESC, id LIMIT 25 OFFSET :offset").params(params).param("offset", offset(request.offset())).query().listOfRows();
        return Map.of("tickets", tickets, "total", total);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Map<String, Object> read(Request request, Visitor visitor) {
        var ticket = db.sql("SELECT " + COLUMNS + " FROM support_ticket WHERE " + restriction(visitor)).param("ticket", ticket(request))
                .params(identity(visitor)).query().listOfRows().stream().findFirst().orElseThrow(Support::notFound);
        var events = db.sql("SELECT id, ticket_id, kind, sender, body, status, " + wireTime("created_at")
                + " FROM support_event WHERE ticket_id = :id ORDER BY id DESC LIMIT 100 OFFSET :offset")
                .param("id", request.ticketId()).param("offset", offset(request.eventOffset())).query().listOfRows();
        long total = db.sql("SELECT count(*) FROM support_event WHERE ticket_id = :id")
                .param("id", request.ticketId()).query(Long.class).single();
        return Map.of("ticket", ticket, "events", events.reversed(), "eventTotal", total);
    }

    void seen(Request request, Visitor visitor) {
        OffsetDateTime seen;
        try {
            seen = OffsetDateTime.parse(clean(request.seenAt()));
        } catch (DateTimeParseException error) {
            throw ApiError.invalid("Неверная дата.");
        }
        String column = visitor == null ? "admin_seen_at" : "user_seen_at";
        int changed = db.sql("UPDATE support_ticket SET " + column + " = GREATEST(" + column + ", LEAST(:seen, now())) WHERE " + restriction(visitor))
                .param("seen", seen).param("ticket", ticket(request)).params(identity(visitor)).update();
        if (changed == 0) throw notFound();
    }

    @Transactional
    public void reply(Request request, Visitor visitor) {
        boolean admin = visitor == null;
        String message = bounded(request.message(), admin ? 0 : 1, 4000);
        String requested = admin ? clean(request.status()) : "";
        if (message.isEmpty() && requested.isEmpty() || !requested.isEmpty() && !STATUSES.contains(requested)
                || request.version() == null || request.version() < 0 || request.requestId() == null) {
            throw ApiError.invalid("Проверьте текст ответа и статус обращения.");
        }
        rejectSecrets(message);
        var state = db.sql("SELECT support_version, status FROM support_ticket WHERE " + restriction(visitor) + " FOR UPDATE")
                .param("ticket", ticket(request)).params(identity(visitor))
                .query((rs, row) -> new State(rs.getInt("support_version"), rs.getString("status"))).optional().orElseThrow(Support::notFound);
        String sender = admin ? "admin" : "user";
        if (db.sql("SELECT EXISTS (SELECT 1 FROM support_event WHERE ticket_id = :id AND sender = :sender AND request_id = :request)")
                .param("id", request.ticketId()).param("sender", sender).param("request", request.requestId()).query(Boolean.class).single()) return;
        if (state.version() != request.version()) throw ApiError.conflict("Появилось новое сообщение. Обновите обращение перед отправкой.");
        String status = state.status();
        if (admin && !requested.isEmpty()) {
            status = requested;
        } else if ((admin && status.equals("new")) || (!admin && status.equals("resolved"))) {
            status = "in_progress";
        }
        if (!message.isEmpty()) event(request.ticketId(), request.requestId(), sender, message, status, "reply");
        if (!status.equals(state.status()) || message.isEmpty()) {
            event(request.ticketId(), message.isEmpty() ? request.requestId() : null, sender, "", status, "status");
        }
        String timestamp = admin ? "last_admin_at = now(), admin_seen_at = now()" : "last_user_at = now()";
        db.sql("UPDATE support_ticket SET status = :status, support_version = support_version + 1, updated_at = now(), "
                + timestamp + " WHERE id = :id").param("status", status).param("id", request.ticketId()).update();
    }

    private void event(UUID ticket, UUID request, String sender, String body, String status, String kind) {
        db.sql("""
                INSERT INTO support_event (ticket_id, request_id, sender, body, status, kind)
                VALUES (:ticket, :request, :sender, :body, :status, :kind)
                """).param("ticket", ticket).param("request", request).param("sender", sender)
                .param("body", body).param("status", status).param("kind", kind).update();
    }

    private static void filter(ArrayList<String> filters, Map<String, Object> params, String expression, String key, Object value) {
        filters.add(expression);
        params.put(key, value);
    }

    private static int offset(Integer offset) {
        return offset == null ? 0 : Math.clamp(offset, 0, 100_000);
    }

    private static String restriction(Visitor visitor) {
        return visitor == null ? "id = :ticket" : "id = :ticket AND requester_hash = :requester";
    }

    private static Map<String, Object> identity(Visitor visitor) {
        return visitor == null ? Map.of() : Map.of("requester", visitor.key());
    }

    private static UUID ticket(Request request) {
        if (request.ticketId() == null) throw ApiError.invalid("Укажите номер обращения.");
        return request.ticketId();
    }

    private static ApiError notFound() {
        return new ApiError(HttpStatus.NOT_FOUND, "Обращение не найдено.");
    }

    private static String clean(String value) { return value == null ? "" : value.strip(); }

    private static String wireTime(String column) {
        return "to_char(" + column + " AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS " + column;
    }

    private static String bounded(String value, int min, int max) {
        String text = clean(value);
        if (text.length() < min || text.length() > max || text.indexOf(0) >= 0) throw ApiError.invalid("Проверьте длину полей обращения.");
        return text;
    }

    private static void rejectSecrets(String text) {
        if (SECRET.matcher(text).find()) throw ApiError.invalid("Удалите пароли, токены и коды доступа из текста.");
    }
}
