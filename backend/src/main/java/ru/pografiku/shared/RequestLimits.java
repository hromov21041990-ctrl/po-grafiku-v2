package ru.pografiku.shared;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

@Service
public class RequestLimits {
    private final JdbcClient database;

    RequestLimits(JdbcClient database) {
        this.database = database;
    }

    public void check(String area, String identity, int limit) {
        check(area, identity, limit, 900);
    }

    public void check(String area, String identity, int limit, int seconds) {
        int attempts = database.sql("""
                INSERT INTO request_limit (bucket, attempt_count, expires_at)
                VALUES (:bucket, 1, now() + make_interval(secs => :seconds))
                ON CONFLICT (bucket) DO UPDATE SET
                    attempt_count = CASE WHEN request_limit.expires_at <= now() THEN 1
                                         ELSE request_limit.attempt_count + 1 END,
                    expires_at = CASE WHEN request_limit.expires_at <= now() THEN EXCLUDED.expires_at
                                      ELSE request_limit.expires_at END
                RETURNING attempt_count
                """).param("bucket", area + ":" + Secrets.digest(identity)).param("seconds", seconds).query(Integer.class).single();
        if (attempts > limit) {
            throw new ApiError(HttpStatus.TOO_MANY_REQUESTS, "Слишком много попыток. Повторите позже.");
        }
    }
}
