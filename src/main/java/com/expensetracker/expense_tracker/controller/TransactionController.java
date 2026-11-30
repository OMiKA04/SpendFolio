package com.expensetracker.expense_tracker.controller;

import com.expensetracker.expense_tracker.entity.Transaction;
import com.expensetracker.expense_tracker.entity.TransactionType;
import com.expensetracker.expense_tracker.repository.TransactionRepository;
import com.expensetracker.expense_tracker.security.CurrentUser;
import com.expensetracker.expense_tracker.support.Currencies;
import jakarta.validation.Valid;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/** Every endpoint works only on the signed-in user's own transactions. */
@RestController
@RequestMapping("/api/transactions")
public class TransactionController {

    private static final Sort NEWEST_FIRST = Sort.by(Sort.Direction.DESC, "date").and(Sort.by(Sort.Direction.DESC, "id"));

    private final TransactionRepository transactionRepository;

    public TransactionController(TransactionRepository transactionRepository) {
        this.transactionRepository = transactionRepository;
    }

    @PostMapping
    public Transaction addTransaction(@Valid @RequestBody Transaction transaction) {
        String currency = transaction.getCurrency() == null ? Currencies.DEFAULT : transaction.getCurrency();
        Currencies.validateAmount(transaction.getAmount(), currency);
        transaction.setCurrency(currency);
        // A client-supplied id would make save() overwrite that existing row.
        transaction.setId(null);
        transaction.setUserId(CurrentUser.id());
        return transactionRepository.save(transaction);
    }

    @GetMapping("/currencies")
    public Map<String, Integer> getCurrencies() {
        return Currencies.all();
    }

    @GetMapping
    public List<Transaction> getAllTransactions(
            @RequestParam(required = false) TransactionType type,
            @RequestParam(required = false) String category) {

        Long userId = CurrentUser.id();
        if (type != null && category != null) {
            return transactionRepository.findByUserIdAndTypeAndCategoryIgnoreCase(userId, type, category, NEWEST_FIRST);
        }
        if (type != null) {
            return transactionRepository.findByUserIdAndType(userId, type, NEWEST_FIRST);
        }
        if (category != null) {
            return transactionRepository.findByUserIdAndCategoryIgnoreCase(userId, category, NEWEST_FIRST);
        }
        return transactionRepository.findByUserId(userId, NEWEST_FIRST);
    }

    @PutMapping("/{id}")
    public Transaction updateTransaction(
            @PathVariable Long id,
            @Valid @RequestBody Transaction updatedTransaction) {

        Transaction transaction = findOwned(id);

        String currency = updatedTransaction.getCurrency() == null
                ? transaction.getCurrency() : updatedTransaction.getCurrency();
        Currencies.validateAmount(updatedTransaction.getAmount(), currency);

        transaction.setCurrency(currency);
        transaction.setTitle(updatedTransaction.getTitle());
        transaction.setAmount(updatedTransaction.getAmount());
        transaction.setType(updatedTransaction.getType());
        transaction.setCategory(updatedTransaction.getCategory());
        transaction.setDate(updatedTransaction.getDate());
        transaction.setDescription(updatedTransaction.getDescription());

        return transactionRepository.save(transaction);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteTransaction(@PathVariable Long id) {
        transactionRepository.delete(findOwned(id));
    }

    @GetMapping("/summary")
    public Map<String, BigDecimal> getSummary(
            @RequestParam(defaultValue = Currencies.DEFAULT) String currency) {
        Currencies.fractionDigits(currency);

        Long userId = CurrentUser.id();
        BigDecimal totalIncome = orZero(transactionRepository.sumAmount(userId, currency, TransactionType.INCOME));
        BigDecimal totalExpenses = orZero(transactionRepository.sumAmount(userId, currency, TransactionType.EXPENSE));

        return Map.of(
                "totalIncome", totalIncome,
                "totalExpenses", totalExpenses,
                "balance", totalIncome.subtract(totalExpenses)
        );
    }

    /** Someone else's transaction looks exactly like one that does not exist. */
    private Transaction findOwned(Long id) {
        return transactionRepository.findByIdAndUserId(id, CurrentUser.id())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Transaction not found"));
    }

    private static BigDecimal orZero(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }
}
