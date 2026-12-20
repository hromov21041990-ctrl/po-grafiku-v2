package ru.pografiku.schedule;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import ru.pografiku.shared.ApiError;

record PointSettings(List<String> employees, Config config, Rates rates, List<Job> jobRoles,
                     Map<String, String> employeeRoles) {
    record Stored(Config config, Rates rates, List<Job> jobRoles) {
        PointSettings withRoster(List<PointRoster.Member> roster) {
            var ordered = roster.stream().filter(PointRoster.Member::inRoster).toList();
            var jobs = new java.util.LinkedHashMap<String, String>();
            for (var member : ordered) if (member.jobId() != null) jobs.put(member.name(), member.jobId());
            return new PointSettings(ordered.stream().map(PointRoster.Member::name).toList(), config, rates, jobRoles, jobs);
        }
    }

    Stored stored() { return new Stored(config, rates, jobRoles); }
    record WorkDay(Integer day, String opens, String closes) {}

    record Config(int positions, List<WorkDay> workHours, String payrollMode) {
        @JsonCreator
        static Config fromJson(@JsonProperty("positions") int positions,
                               @JsonProperty("workHours") List<WorkDay> workHours,
                               @JsonProperty("payrollMode") String payrollMode,
                               @JsonProperty("days") List<Integer> days,
                               @JsonProperty("opens") String opens,
                               @JsonProperty("closes") String closes) {
            // Older points stored a single interval together with the list of working days.
            if (workHours == null && days != null) {
                workHours = days.stream().map(day -> new WorkDay(day, opens, closes)).toList();
            }
            return new Config(positions, workHours, payrollMode);
        }

        Config withPayrollMode(String mode) {
            return new Config(positions, workHours, mode);
        }

        WorkDay hoursFor(int day) {
            return workHours.stream().filter(hours -> hours.day() == day).findFirst().orElse(null);
        }
    }

    record Rates(BigDecimal shift, BigDecimal half, BigDecimal hour) {}

    record Job(String id, String name, BigDecimal shift, BigDecimal half, BigDecimal hour) {
        BigDecimal rate(String kind) {
            return switch (kind) {
                case "shift" -> shift;
                case "half" -> half;
                case "hour" -> hour;
                default -> throw ApiError.invalid("Выберите вид оплаты.");
            };
        }
    }

    static PointSettings validate(PointSettings settings) {
        if (settings == null || settings.employees == null || settings.employees.size() > 50
                || settings.jobRoles == null || settings.jobRoles.size() > 40
                || settings.employeeRoles == null || settings.config == null) {
            throw ApiError.invalid("Заполните настройки точки и должности.");
        }
        List<String> employees = settings.employees.stream().map(value -> text(value, 1, 80)).toList();
        if (employees.stream().map(value -> value.toLowerCase(Locale.ROOT)).distinct().count() != employees.size()
                || employees.stream().anyMatch(value -> value.contains("|"))) {
            throw ApiError.invalid("Имена сотрудников должны быть уникальными и без символа |.");
        }
        var ids = new HashSet<String>();
        var names = new HashSet<String>();
        List<Job> jobs = settings.jobRoles.stream().map(job -> {
            if (job == null || job.id == null || !job.id.matches("[a-zA-Z0-9-]{1,90}") || !ids.add(job.id)) {
                throw ApiError.invalid("Неверная должность.");
            }
            String name = text(job.name, 2, 80);
            if (!names.add(name.toLowerCase(Locale.ROOT))) {
                throw ApiError.invalid("Названия должностей должны быть уникальными.");
            }
            return new Job(job.id, name, money(job.shift, true), money(job.half, true), money(job.hour, true));
        }).toList();
        if (!settings.employeeRoles.entrySet().stream().allMatch(pair -> employees.contains(pair.getKey()) && ids.contains(pair.getValue()))) {
            throw ApiError.invalid("Проверьте должности сотрудников.");
        }
        Rates rates = settings.rates;
        if (jobs.isEmpty() && rates != null) {
            rates = new Rates(money(rates.shift, true), money(rates.half, true), money(rates.hour, true));
        } else if (!jobs.isEmpty()) {
            Job first = jobs.getFirst();
            rates = new Rates(first.shift, first.half, first.hour);
        }
        return new PointSettings(employees, validateConfig(settings.config), rates,
                jobs, Map.copyOf(settings.employeeRoles));
    }

    private static Config validateConfig(Config config) {
        if (config.positions < 1 || config.positions > 10 || config.workHours == null
                || config.workHours.isEmpty() || config.workHours.size() > 7) {
            throw ApiError.invalid("Проверьте рабочие дни, время и число мест в смене.");
        }
        var days = new HashSet<Integer>();
        for (WorkDay hours : config.workHours) {
            if (hours == null || hours.day() == null || hours.day() < 0 || hours.day() > 6 || !days.add(hours.day())
                    || !time(hours.opens()).isBefore(time(hours.closes()))) {
                throw ApiError.invalid("Укажите один интервал с корректным временем для каждого рабочего дня.");
            }
        }
        return new Config(config.positions, List.copyOf(config.workHours),
                mode(config.payrollMode == null ? "weekly" : config.payrollMode));
    }

    PointSettings withMode(String mode) {
        return new PointSettings(employees, config.withPayrollMode(mode(mode)), rates, jobRoles, employeeRoles);
    }

    static String text(String value, int min, int max) {
        if (value == null || value.strip().length() < min || value.strip().length() > max || value.chars().anyMatch(Character::isISOControl)) {
            throw ApiError.invalid("Проверьте длину и формат текстовых полей.");
        }
        return value.strip();
    }

    static LocalTime time(String value) {
        try {
            if (value == null || !value.matches("[0-9]{2}:[0-9]{2}")) {
                throw ApiError.invalid("Укажите время в формате ЧЧ:ММ.");
            }
            return LocalTime.parse(value);
        } catch (DateTimeParseException error) {
            throw ApiError.invalid("Укажите корректное время.");
        }
    }

    static BigDecimal money(BigDecimal value, boolean positive) {
        if (value == null || value.abs().compareTo(BigDecimal.valueOf(1_000_000)) > 0
                || (positive && value.signum() <= 0) || value.stripTrailingZeros().scale() > 2) {
            throw ApiError.invalid("Укажите корректную сумму до 1 000 000 ₽ с точностью до копеек.");
        }
        return value.setScale(2, RoundingMode.UNNECESSARY);
    }

    private static String mode(String mode) {
        if (!"weekly".equals(mode) && !"monthly".equals(mode)) {
            throw ApiError.invalid("Выберите период расчёта зарплаты.");
        }
        return mode;
    }
}
