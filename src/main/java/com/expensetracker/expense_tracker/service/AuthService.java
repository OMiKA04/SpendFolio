package com.expensetracker.expense_tracker.service;

import com.expensetracker.expense_tracker.entity.AppUser;
import com.expensetracker.expense_tracker.repository.TransactionRepository;
import com.expensetracker.expense_tracker.repository.UserRepository;
import com.expensetracker.expense_tracker.security.TokenService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

@Service
public class AuthService {

    public record Session(String token, String username) {
    }

    static final int MIN_PASSWORD_LENGTH = 8;
    /** bcrypt only looks at the first 72 bytes, so longer passwords are refused rather than truncated. */
    static final int MAX_PASSWORD_BYTES = 72;

    private final UserRepository users;
    private final TransactionRepository transactions;
    private final TokenService tokens;
    private final PasswordEncoder encoder;
    private final boolean registrationEnabled;
    /** Checked when the username does not exist, so a wrong username takes as long as a wrong password. */
    private final String decoyHash;

    public AuthService(UserRepository users, TransactionRepository transactions, TokenService tokens,
                       PasswordEncoder encoder,
                       @Value("${spendfolio.registration.enabled:true}") boolean registrationEnabled) {
        this.users = users;
        this.transactions = transactions;
        this.tokens = tokens;
        this.encoder = encoder;
        this.registrationEnabled = registrationEnabled;
        this.decoyHash = encoder.encode("spendfolio-decoy-password");
    }

    @Transactional
    public Session register(String rawUsername, String password) {
        if (!registrationEnabled) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Creating accounts is turned off on this server.");
        }
        if (password.length() < MIN_PASSWORD_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Use a password with at least " + MIN_PASSWORD_LENGTH + " characters.");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "That password is too long.");
        }
        String username = normalize(rawUsername);
        if (users.existsByUsername(username)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That username is already taken.");
        }

        boolean first = users.count() == 0;
        AppUser user = users.save(new AppUser(username, encoder.encode(password)));
        if (first) {
            // Transactions saved before accounts existed belong to whoever sets the app up.
            transactions.claimUnowned(user.getId());
        }
        return new Session(tokens.issue(user.getId()), user.getUsername());
    }

    @Transactional
    public Session login(String rawUsername, String password) {
        AppUser user = users.findByUsername(normalize(rawUsername)).orElse(null);
        boolean tooLong = password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES;
        boolean matches = !tooLong && encoder.matches(password, user == null ? decoyHash : user.getPasswordHash());
        if (user == null || !matches) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Incorrect username or password.");
        }
        tokens.purgeExpired(user.getId());
        return new Session(tokens.issue(user.getId()), user.getUsername());
    }

    public String usernameOf(Long userId) {
        return users.findById(userId)
                .map(AppUser::getUsername)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to continue."));
    }

    private static String normalize(String username) {
        return username.trim().toLowerCase(Locale.ROOT);
    }
}
