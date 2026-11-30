package com.expensetracker.expense_tracker.security;

import com.expensetracker.expense_tracker.entity.AuthToken;
import com.expensetracker.expense_tracker.repository.AuthTokenRepository;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

/**
 * Issues and checks opaque bearer tokens. A token is 32 random bytes; the database keeps only its
 * SHA-256 hash, and signing out deletes the row, so tokens can be revoked at any time.
 */
@Service
public class TokenService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String PREFIX = "Bearer ";
    private static final int MAX_TOKEN_LENGTH = 100;

    private final AuthTokenRepository tokens;
    private final Duration lifetime;

    public TokenService(AuthTokenRepository tokens,
                        @Value("${spendfolio.auth.token-days:30}") long days) {
        this.tokens = tokens;
        this.lifetime = Duration.ofDays(days);
    }

    public String issue(Long userId) {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tokens.save(new AuthToken(hash(raw), userId, Instant.now().plus(lifetime)));
        return raw;
    }

    /** Returns the owning user id when the token exists and has not expired. */
    public Optional<Long> authenticate(String raw) {
        return tokens.findByTokenHash(hash(raw))
                .filter(token -> token.getExpiresAt().isAfter(Instant.now()))
                .map(AuthToken::getUserId);
    }

    @Transactional
    public void revoke(String raw) {
        tokens.deleteByTokenHash(hash(raw));
    }

    @Transactional
    public void purgeExpired(Long userId) {
        tokens.deleteByUserIdAndExpiresAtBefore(userId, Instant.now());
    }

    /** The token from an "Authorization: Bearer ..." header, or null. */
    public static String bearer(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        if (header == null || header.length() <= PREFIX.length() || header.length() > MAX_TOKEN_LENGTH + PREFIX.length()
                || !header.regionMatches(true, 0, PREFIX, 0, PREFIX.length())) {
            return null;
        }
        return header.substring(PREFIX.length()).trim();
    }

    static String hash(String raw) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is not available", exception);
        }
    }
}
