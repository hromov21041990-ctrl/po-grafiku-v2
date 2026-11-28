package ru.pografiku.shared;

import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.HexFormat;

public final class Secrets {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Pbkdf2PasswordEncoder PASSWORDS = Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();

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
        if (password.length() < 10 || password.length() > 128) {
            throw ApiError.invalid("Пароль должен содержать от 10 до 128 символов.");
        }
        return PASSWORDS.encode(password);
    }

    public static boolean matches(String password, String hash) {
        return !password.isEmpty() && password.length() <= 128 && PASSWORDS.matches(password, hash);
    }
}
