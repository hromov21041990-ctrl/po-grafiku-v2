package ru.pografiku.support;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;

@Component
class SupportNotifications {
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    private final JdbcClient db;
    private final ObjectMapper json;
    private final String token;
    private final String chat;

    SupportNotifications(JdbcClient db, ObjectMapper json,
                         @Value("${SUPPORT_TELEGRAM_BOT_TOKEN:${TELEGRAM_BOT_TOKEN:}}") String token,
                         @Value("${SUPPORT_TELEGRAM_CHAT_ID:${TELEGRAM_CHAT_ID:}}") String chat) {
        this.db = db;
        this.json = json;
        this.token = token;
        this.chat = chat;
    }

    void notify(UUID ticket, Support.Request info, Support.Visitor visitor) {
        if (token.isBlank() || chat.isBlank()) return;
        if (!token.matches("[0-9]{5,}:[a-zA-Z0-9_-]{20,}")) {
            mark(ticket, "invalid_configuration");
            return;
        }
        String point = visitor.code().isEmpty() ? info.pointCode() : visitor.code();
        String text = "По графику · новое обращение «" + info.category() + "»\n"
                + "Номер: " + ticket + "\nТочка: " + (point == null ? "" : point) + "\n" + info.title().strip();
        var request = HttpRequest.newBuilder(URI.create("https://api.telegram.org/bot" + token + "/sendMessage"))
                .timeout(Duration.ofSeconds(5)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(Map.of("chat_id", chat, "text", text)))).build();
        try {
            var response = client.send(request, HttpResponse.BodyHandlers.discarding());
            if (response.statusCode() != 200) mark(ticket, "http_" + response.statusCode());
        } catch (IOException error) {
            mark(ticket, "connection_failed");
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            mark(ticket, "interrupted");
        }
    }

    private void mark(UUID ticket, String error) {
        db.sql("UPDATE support_ticket SET telegram_delivery_error = :error WHERE id = :id")
                .param("error", error).param("id", ticket).update();
    }
}
