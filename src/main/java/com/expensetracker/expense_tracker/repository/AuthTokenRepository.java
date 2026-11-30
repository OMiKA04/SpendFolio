package com.expensetracker.expense_tracker.repository;

import com.expensetracker.expense_tracker.entity.AuthToken;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Optional;

public interface AuthTokenRepository extends JpaRepository<AuthToken, Long> {

    Optional<AuthToken> findByTokenHash(String tokenHash);

    void deleteByTokenHash(String tokenHash);

    void deleteByUserIdAndExpiresAtBefore(Long userId, Instant cutoff);
}
