package com.expensetracker.expense_tracker.support;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.Currency;
import java.util.Map;
import java.util.TreeMap;

/** Supported ISO 4217 currencies and how many decimal places each allows. */
public final class Currencies {

    public static final String DEFAULT = "LKR";
    private static final Map<String, Integer> CURRENCIES = new TreeMap<>();

    static {
        for (Currency currency : Currency.getAvailableCurrencies()) {
            String code = currency.getCurrencyCode();
            if (!code.equals("XXX") && !code.equals("XTS")) {
                int digits = currency.getDefaultFractionDigits();
                CURRENCIES.put(code, digits < 0 ? 4 : digits);
            }
        }
    }

    private Currencies() {
    }

    public static Map<String, Integer> all() {
        return Collections.unmodifiableMap(CURRENCIES);
    }

    public static int fractionDigits(String currency) {
        Integer digits = currency == null ? null : CURRENCIES.get(currency);
        if (digits == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported currency");
        }
        return digits;
    }

    public static void validateAmount(BigDecimal amount, String currency) {
        if (amount.stripTrailingZeros().scale() > fractionDigits(currency)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Amount has too many decimal places for " + currency);
        }
    }
}
