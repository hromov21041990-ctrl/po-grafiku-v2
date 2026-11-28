package ru.pografiku.shared;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;

public final class RequestDates {
    private RequestDates() {}

    public static LocalDate parse(String raw) {
        try {
            if (raw == null || !raw.matches("20[0-9]{2}-[0-9]{2}-[0-9]{2}")) throw ApiError.invalid("Неверная дата.");
            return LocalDate.parse(raw);
        } catch (DateTimeParseException error) {
            throw ApiError.invalid("Неверная дата.");
        }
    }
}
