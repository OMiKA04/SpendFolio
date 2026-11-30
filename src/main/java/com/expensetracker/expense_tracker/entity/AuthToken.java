package com.expensetracker.expense_tracker.entity;

import jakarta.persistence.*;

import java.time.Instant;

/** A sign-in token. Only the SHA-256 hash is stored, so a database leak does not expose usable tokens. */
@Entity
@Table(name = "auth_tokens", indexes = @Index(name = "idx_auth_tokens_user", columnList = "user_id"))
public class AuthToken {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "token_hash", nullable = false, unique = true, length = 64)
    private String tokenHash;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    protected AuthToken() {
    }

    public AuthToken(String tokenHash, Long userId, Instant expiresAt) {
        this.tokenHash = tokenHash;
        this.userId = userId;
        this.expiresAt = expiresAt;
    }

    public Long getUserId() {
        return userId;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }
}
