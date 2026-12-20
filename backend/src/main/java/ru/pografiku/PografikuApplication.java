package ru.pografiku;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class PografikuApplication {
    public static void main(String[] args) {
        SpringApplication.run(PografikuApplication.class, args);
    }
}
