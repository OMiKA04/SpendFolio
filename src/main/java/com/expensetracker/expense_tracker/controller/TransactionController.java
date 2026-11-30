
package com.expensetracker.expense_tracker.controller;

import com.expensetracker.expense_tracker.entity.Transaction;
import com.expensetracker.expense_tracker.repository.TransactionRepository;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import com.expensetracker.expense_tracker.entity.TransactionType;
import java.math.BigDecimal;
import java.util.Currency;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

@RestController
@RequestMapping("/api/transactions")
public class TransactionController {

    private static final String DEFAULT_CURRENCY = "LKR";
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

    private final TransactionRepository transactionRepository;

    public TransactionController(TransactionRepository transactionRepository) {
        this.transactionRepository = transactionRepository;
    }

    @PostMapping
    public Transaction addTransaction(@Valid @RequestBody Transaction transaction) {
        String currency = transaction.getCurrency() == null ? DEFAULT_CURRENCY : transaction.getCurrency();
        validateAmount(transaction.getAmount(), currency);
        transaction.setCurrency(currency);
        // A client-supplied id would make save() overwrite that existing row.
        transaction.setId(null);
        return transactionRepository.save(transaction);
    }


    @GetMapping("/currencies")
    public Map<String, Integer> getCurrencies() {
        return CURRENCIES;
    }

    @GetMapping
    public List<Transaction> getAllTransactions(
            @RequestParam(required = false) TransactionType type,
            @RequestParam(required = false) String category) {

        List<Transaction> transactions = transactionRepository.findAll();

        return transactions.stream()
                .filter(t -> type == null || t.getType() == type)
                .filter(t -> category == null ||
                        t.getCategory().equalsIgnoreCase(category))
                .toList();
    }



    @PutMapping("/{id}")
    public Transaction updateTransaction(
            @PathVariable Long id,
            @Valid @RequestBody Transaction updatedTransaction) {

        Transaction transaction = transactionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Transaction not found"));

        String currency = updatedTransaction.getCurrency() == null
                ? transaction.getCurrency() : updatedTransaction.getCurrency();
        validateAmount(updatedTransaction.getAmount(), currency);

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

        if (!transactionRepository.existsById(id)) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Transaction not found");
        }

        transactionRepository.deleteById(id);
    }

    @GetMapping("/summary")
    public Map<String, BigDecimal> getSummary(
            @RequestParam(defaultValue = DEFAULT_CURRENCY) String currency) {
        fractionDigits(currency);

        List<Transaction> transactions = transactionRepository.findAll();

        BigDecimal totalIncome = BigDecimal.ZERO;
        BigDecimal totalExpenses = BigDecimal.ZERO;

        for (Transaction transaction : transactions) {
            if (!currency.equals(transaction.getCurrency())) continue;

            if (transaction.getType() == TransactionType.INCOME) {
                totalIncome = totalIncome.add(transaction.getAmount());
            }

            if (transaction.getType() == TransactionType.EXPENSE) {
                totalExpenses = totalExpenses.add(transaction.getAmount());
            }
        }

        BigDecimal balance = totalIncome.subtract(totalExpenses);

        return Map.of(
                "totalIncome", totalIncome,
                "totalExpenses", totalExpenses,
                "balance", balance
        );
    }

    private static int fractionDigits(String currency) {
        Integer digits = CURRENCIES.get(currency);
        if (digits == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported currency");
        }
        return digits;
    }

    private static void validateAmount(BigDecimal amount, String currency) {
        if (amount.stripTrailingZeros().scale() > fractionDigits(currency)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Amount has too many decimal places for " + currency);
        }
    }
}
