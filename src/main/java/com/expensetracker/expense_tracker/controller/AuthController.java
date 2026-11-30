package com.expensetracker.expense_tracker.controller;

import com.expensetracker.expense_tracker.security.CurrentUser;
import com.expensetracker.expense_tracker.security.TokenService;
import com.expensetracker.expense_tracker.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    public record Credentials(
            @NotBlank @Size(min = 3, max = 50)
            @Pattern(regexp = "[A-Za-z0-9._-]+", message = "can only contain letters, numbers, dots, dashes and underscores")
            String username,
            @NotBlank @Size(max = 200) String password) {
    }

    private final AuthService auth;
    private final TokenService tokens;

    public AuthController(AuthService auth, TokenService tokens) {
        this.auth = auth;
        this.tokens = tokens;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthService.Session register(@Valid @RequestBody Credentials credentials) {
        return auth.register(credentials.username(), credentials.password());
    }

    @PostMapping("/login")
    public AuthService.Session login(@Valid @RequestBody Credentials credentials) {
        return auth.login(credentials.username(), credentials.password());
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest request) {
        String token = TokenService.bearer(request);
        if (token != null) {
            tokens.revoke(token);
        }
    }

    @GetMapping("/me")
    public Map<String, String> me() {
        return Map.of("username", auth.usernameOf(CurrentUser.id()));
    }
}
