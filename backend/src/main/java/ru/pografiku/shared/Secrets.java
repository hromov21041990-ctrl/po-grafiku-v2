package ru.pografiku.shared;

import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.regex.Pattern;

public final class Secrets {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Pbkdf2PasswordEncoder PASSWORDS = Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
    private static final Pattern PASSWORD_CHARACTERS = Pattern.compile("(?s)(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).*");

    private Secrets() {}

    public static String random(int bytes) {
        byte[] value = new byte[bytes];
        RANDOM.nextBytes(value);
        return HexFormat.of().formatHex(value);
    }

    public static String digest(String value) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException(error);
        }
    }

    public static String passwordHash(String password) {
        if (password.length() < 8 || password.length() > 128) {
            throw ApiError.invalid("Пароль должен содержать от 8 до 128 символов.");
        }
        if (!PASSWORD_CHARACTERS.matcher(password).matches()) {
            throw ApiError.invalid("Пароль должен содержать хотя бы одну цифру, одну строчную и одну заглавную латинскую букву.");
        }
        return PASSWORDS.encode(password);
    }

    public static String dummyPasswordHash() {
        return PASSWORDS.encode(random(32));
    }

    public static boolean matches(String password, String hash) {
        return !password.isEmpty() && password.length() <= 128 && PASSWORDS.matches(password, hash);
    }
}
