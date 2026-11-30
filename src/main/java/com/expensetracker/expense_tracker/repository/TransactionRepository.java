package com.expensetracker.expense_tracker.repository;

import com.expensetracker.expense_tracker.entity.Transaction;
import com.expensetracker.expense_tracker.entity.TransactionType;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

@Repository
public interface TransactionRepository
        extends JpaRepository<Transaction, Long> {

    List<Transaction> findByUserId(Long userId, Sort sort);

    List<Transaction> findByUserIdAndType(Long userId, TransactionType type, Sort sort);

    List<Transaction> findByUserIdAndCategoryIgnoreCase(Long userId, String category, Sort sort);

    List<Transaction> findByUserIdAndTypeAndCategoryIgnoreCase(
            Long userId, TransactionType type, String category, Sort sort);

    Optional<Transaction> findByIdAndUserId(Long id, Long userId);

    /** Total for one user, currency and type, computed by the database. Null when there are no rows. */
    @Query("select sum(t.amount) from Transaction t "
            + "where t.userId = :userId and t.currency = :currency and t.type = :type")
    BigDecimal sumAmount(@Param("userId") Long userId,
                         @Param("currency") String currency,
                         @Param("type") TransactionType type);

    /** Hands transactions saved before accounts existed to the first account created. */
    @Modifying
    @Transactional
    @Query("update Transaction t set t.userId = :userId where t.userId is null")
    int claimUnowned(@Param("userId") Long userId);
}
