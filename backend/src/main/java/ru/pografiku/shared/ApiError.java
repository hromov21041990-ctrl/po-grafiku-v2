package ru.pografiku.shared;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.LinkedHashMap;
import java.util.Map;

public class ApiError extends RuntimeException {
    private final HttpStatus status;
    private final Map<String, Object> details;

    public ApiError(HttpStatus status, String message) {
        this(status, message, Map.of());
    }

    public ApiError(HttpStatus status, String message, Map<String, Object> details) {
        super(message);
        this.status = status;
        this.details = details;
    }

    HttpStatus status() {
        return status;
    }

    public static ApiError invalid(String message) {
        return new ApiError(HttpStatus.BAD_REQUEST, message);
    }

    public static ApiError unauthorized() {
        return new ApiError(HttpStatus.UNAUTHORIZED, "Войдите в аккаунт снова.");
    }

    public static ApiError forbidden() {
        return new ApiError(HttpStatus.FORBIDDEN, "Недостаточно прав для этого действия.");
    }

    public static ApiError conflict(String message) {
        return new ApiError(HttpStatus.CONFLICT, message);
    }

    @RestControllerAdvice
    static class Handler {
        @ExceptionHandler(ApiError.class)
        ResponseEntity<Map<String, Object>> handle(ApiError error) {
            var response = new LinkedHashMap<>(error.details);
            response.put("error", error.getMessage());
            return ResponseEntity.status(error.status).header("Cache-Control", "no-store").body(response);
        }

        @ExceptionHandler(HttpMessageNotReadableException.class)
        ResponseEntity<Map<String, Object>> handleInvalidBody() {
            return handle(ApiError.invalid("Неверный формат запроса."));
        }
    }
}
