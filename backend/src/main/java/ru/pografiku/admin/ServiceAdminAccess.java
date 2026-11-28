package ru.pografiku.admin;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import ru.pografiku.accounts.Accounts;

@Service
public class ServiceAdminAccess {
    private final JdbcClient db;

    ServiceAdminAccess(JdbcClient db) {
        this.db = db;
    }

    public boolean isAllowed(Accounts.User account) {
        return account != null && db.sql("SELECT EXISTS (SELECT 1 FROM service_admin WHERE account_id = :id)")
                .param("id", account.id()).query(Boolean.class).single();
    }
}
