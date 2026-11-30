package com.expensetracker.expense_tracker.controller;

import com.expensetracker.expense_tracker.entity.Budget;
import com.expensetracker.expense_tracker.repository.BudgetRepository;
import com.expensetracker.expense_tracker.security.CurrentUser;
import com.expensetracker.expense_tracker.support.Currencies;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

/** Monthly spending limits per category. Each user sees and changes only their own. */
@RestController
@RequestMapping("/api/budgets")
public class BudgetController {

    private final BudgetRepository budgets;

    public BudgetController(BudgetRepository budgets) {
        this.budgets = budgets;
    }

    @GetMapping
    public List<Budget> list() {
        return budgets.findByUserIdOrderByCategoryAsc(CurrentUser.id());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Budget create(@Valid @RequestBody Budget budget) {
        Long userId = CurrentUser.id();
        String currency = budget.getCurrency() == null ? Currencies.DEFAULT : budget.getCurrency();
        String category = budget.getCategory().trim();
        Currencies.validateAmount(budget.getMonthlyLimit(), currency);
        rejectDuplicate(userId, currency, category, null);

        budget.setId(null);
        budget.setUserId(userId);
        budget.setCurrency(currency);
        budget.setCategory(category);
        return budgets.save(budget);
    }

    @PutMapping("/{id}")
    public Budget update(@PathVariable Long id, @Valid @RequestBody Budget updated) {
        Long userId = CurrentUser.id();
        Budget budget = findOwned(id, userId);
        String currency = updated.getCurrency() == null ? budget.getCurrency() : updated.getCurrency();
        String category = updated.getCategory().trim();
        Currencies.validateAmount(updated.getMonthlyLimit(), currency);
        rejectDuplicate(userId, currency, category, id);

        budget.setCurrency(currency);
        budget.setCategory(category);
        budget.setMonthlyLimit(updated.getMonthlyLimit());
        return budgets.save(budget);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        budgets.delete(findOwned(id, CurrentUser.id()));
    }

    private Budget findOwned(Long id, Long userId) {
        return budgets.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Budget not found"));
    }

    /** One budget per category and currency; "food" and "Food" are the same category. */
    private void rejectDuplicate(Long userId, String currency, String category, Long ignoreId) {
        budgets.findByUserIdAndCurrencyAndCategoryIgnoreCase(userId, currency, category)
                .filter(existing -> !existing.getId().equals(ignoreId))
                .ifPresent(existing -> {
                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                            "There is already a " + currency + " budget for " + existing.getCategory() + ".");
                });
    }
}
