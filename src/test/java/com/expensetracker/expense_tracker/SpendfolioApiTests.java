package com.expensetracker.expense_tracker;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end API tests on an in-memory H2 database. Every test signs up its own users with
 * random names, so tests do not depend on each other or on cleanup.
 */
@SpringBootTest
@ActiveProfiles("test")
class SpendfolioApiTests {

    private static final String PASSWORD = "correct-horse-battery";

    @Autowired
    private WebApplicationContext context;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    // ---- helpers -------------------------------------------------------------------------

    private static String newUsername() {
        return "user" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }

    private static String credentials(String username, String password) {
        return "{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}";
    }

    /** Creates an account and returns its bearer token. */
    private String signUp(String username) throws Exception {
        String body = mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(credentials(username, PASSWORD)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.token");
    }

    private String signUp() throws Exception {
        return signUp(newUsername());
    }

    private static MockHttpServletRequestBuilder as(String token, MockHttpServletRequestBuilder request) {
        return request.header("Authorization", "Bearer " + token);
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private static String transactionJson(String title, String amount, String currency, String type, String category) {
        return "{\"title\":\"" + title + "\",\"amount\":" + amount + ",\"currency\":\"" + currency
                + "\",\"type\":\"" + type + "\",\"category\":\"" + category + "\",\"date\":\"2026-11-01\"}";
    }

    private static String budgetJson(String category, String limit, String currency) {
        return "{\"category\":\"" + category + "\",\"currency\":\"" + currency + "\",\"monthlyLimit\":" + limit + "}";
    }

    private long createTransaction(String token, String json) throws Exception {
        String body = mvc.perform(json(as(token, post("/api/transactions")), json))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(body, "$.id")).longValue();
    }

    private BigDecimal summaryValue(String token, String currency, String field) throws Exception {
        String body = mvc.perform(as(token, get("/api/transactions/summary")).param("currency", currency))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return new BigDecimal(String.valueOf((Object) JsonPath.read(body, "$." + field)));
    }

    private static void assertAmount(String expected, BigDecimal actual) {
        assertEquals(0, new BigDecimal(expected).compareTo(actual), "expected " + expected + " but was " + actual);
    }

    // ---- accounts ------------------------------------------------------------------------

    @Test
    void apiRequiresSignIn() throws Exception {
        mvc.perform(get("/api/transactions")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/transactions/summary")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/budgets")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
        mvc.perform(as("not-a-real-token", get("/api/transactions"))).andExpect(status().isUnauthorized());
    }

    @Test
    void signUpSignInAndSignOut() throws Exception {
        String username = newUsername();
        String firstToken = signUp(username);

        mvc.perform(as(firstToken, get("/api/auth/me")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(username));

        // Usernames are not case sensitive.
        String loginBody = mvc.perform(json(post("/api/auth/login"), credentials(username.toUpperCase(), PASSWORD)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String secondToken = JsonPath.read(loginBody, "$.token");

        mvc.perform(as(secondToken, post("/api/auth/logout"))).andExpect(status().isNoContent());
        mvc.perform(as(secondToken, get("/api/auth/me"))).andExpect(status().isUnauthorized());
        // Signing out one device leaves the others signed in.
        mvc.perform(as(firstToken, get("/api/auth/me"))).andExpect(status().isOk());
    }

    @Test
    void rejectsBadCredentialsAndDuplicates() throws Exception {
        String username = newUsername();
        signUp(username);

        mvc.perform(json(post("/api/auth/login"), credentials(username, "the-wrong-password")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Incorrect username or password."));
        mvc.perform(json(post("/api/auth/login"), credentials(newUsername(), PASSWORD)))
                .andExpect(status().isUnauthorized());

        mvc.perform(json(post("/api/auth/register"), credentials(username, PASSWORD)))
                .andExpect(status().isConflict());
        mvc.perform(json(post("/api/auth/register"), credentials(newUsername(), "short")))
                .andExpect(status().isBadRequest());
        mvc.perform(json(post("/api/auth/register"), credentials("no spaces allowed", PASSWORD)))
                .andExpect(status().isBadRequest());
    }

    // ---- transactions --------------------------------------------------------------------

    @Test
    void usersOnlySeeAndChangeTheirOwnTransactions() throws Exception {
        String alice = signUp();
        String bob = signUp();
        long id = createTransaction(alice, transactionJson("Salary", "100", "USD", "INCOME", "Pay"));

        mvc.perform(as(alice, get("/api/transactions")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
        mvc.perform(as(bob, get("/api/transactions")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        mvc.perform(json(as(bob, put("/api/transactions/" + id)),
                        transactionJson("Hacked", "1", "USD", "INCOME", "Pay")))
                .andExpect(status().isNotFound());
        mvc.perform(as(bob, delete("/api/transactions/" + id))).andExpect(status().isNotFound());

        mvc.perform(as(alice, get("/api/transactions")))
                .andExpect(jsonPath("$[0].title").value("Salary"));
        mvc.perform(as(alice, delete("/api/transactions/" + id))).andExpect(status().isNoContent());
    }

    @Test
    void postIgnoresAClientSuppliedId() throws Exception {
        String token = signUp();
        long first = createTransaction(token, transactionJson("Original", "10", "LKR", "EXPENSE", "Food"));

        String sneaky = "{\"id\":" + first + ",\"title\":\"Replacement\",\"amount\":99,\"currency\":\"LKR\","
                + "\"type\":\"EXPENSE\",\"category\":\"Food\",\"date\":\"2026-11-02\"}";
        String body = mvc.perform(json(as(token, post("/api/transactions")), sneaky))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        long second = ((Number) JsonPath.read(body, "$.id")).longValue();

        assertEquals(false, first == second, "POST must create a new row, not overwrite the existing one");
        mvc.perform(as(token, get("/api/transactions")))
                .andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void summaryAndFiltersRunPerUserAndCurrency() throws Exception {
        String token = signUp();
        createTransaction(token, transactionJson("Pay", "100", "USD", "INCOME", "Work"));
        createTransaction(token, transactionJson("Lunch", "30.50", "USD", "EXPENSE", "Food"));
        createTransaction(token, transactionJson("Dinner", "10", "USD", "EXPENSE", "food"));
        createTransaction(token, transactionJson("Bus", "5", "LKR", "EXPENSE", "Transport"));

        assertAmount("100", summaryValue(token, "USD", "totalIncome"));
        assertAmount("40.5", summaryValue(token, "USD", "totalExpenses"));
        assertAmount("59.5", summaryValue(token, "USD", "balance"));
        assertAmount("5", summaryValue(token, "LKR", "totalExpenses"));
        assertAmount("0", summaryValue(token, "EUR", "balance"));
        // A new account starts at zero, whatever other accounts hold.
        assertAmount("0", summaryValue(signUp(), "USD", "balance"));

        mvc.perform(as(token, get("/api/transactions/summary")).param("currency", "NOPE"))
                .andExpect(status().isBadRequest());

        mvc.perform(as(token, get("/api/transactions")).param("type", "EXPENSE"))
                .andExpect(jsonPath("$.length()").value(3));
        mvc.perform(as(token, get("/api/transactions")).param("category", "FOOD"))
                .andExpect(jsonPath("$.length()").value(2));
        mvc.perform(as(token, get("/api/transactions")).param("type", "INCOME").param("category", "food"))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void rejectsAmountsWithTooManyDecimalPlaces() throws Exception {
        String token = signUp();
        // The yen has no minor unit.
        mvc.perform(json(as(token, post("/api/transactions")),
                        transactionJson("Ramen", "10.5", "JPY", "EXPENSE", "Food")))
                .andExpect(status().isBadRequest());
        mvc.perform(json(as(token, post("/api/transactions")),
                        transactionJson("Ramen", "-5", "JPY", "EXPENSE", "Food")))
                .andExpect(status().isBadRequest());
        createTransaction(token, transactionJson("Ramen", "1000", "JPY", "EXPENSE", "Food"));
    }

    // ---- budgets -------------------------------------------------------------------------

    @Test
    void budgetsCanBeCreatedChangedAndDeleted() throws Exception {
        String token = signUp();

        String body = mvc.perform(json(as(token, post("/api/budgets")), budgetJson("Groceries", "20000", "LKR")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.category").value("Groceries"))
                .andReturn().getResponse().getContentAsString();
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();

        // Same category in another currency is allowed; the same category and currency is not.
        mvc.perform(json(as(token, post("/api/budgets")), budgetJson("Groceries", "50", "USD")))
                .andExpect(status().isCreated());
        mvc.perform(json(as(token, post("/api/budgets")), budgetJson("groceries", "1", "LKR")))
                .andExpect(status().isConflict());

        mvc.perform(json(as(token, put("/api/budgets/" + id)), budgetJson("Groceries", "25000.50", "LKR")))
                .andExpect(status().isOk());
        mvc.perform(as(token, get("/api/budgets")))
                .andExpect(jsonPath("$.length()").value(2));

        mvc.perform(as(token, delete("/api/budgets/" + id))).andExpect(status().isNoContent());
        mvc.perform(as(token, get("/api/budgets")))
                .andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void budgetsArePrivateAndValidated() throws Exception {
        String alice = signUp();
        String bob = signUp();

        String body = mvc.perform(json(as(alice, post("/api/budgets")), budgetJson("Rent", "65000", "LKR")))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long id = ((Number) JsonPath.read(body, "$.id")).longValue();

        mvc.perform(as(bob, get("/api/budgets"))).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(json(as(bob, put("/api/budgets/" + id)), budgetJson("Rent", "1", "LKR")))
                .andExpect(status().isNotFound());
        mvc.perform(as(bob, delete("/api/budgets/" + id))).andExpect(status().isNotFound());
        // Bob can make his own budget for the same category.
        mvc.perform(json(as(bob, post("/api/budgets")), budgetJson("Rent", "1000", "LKR")))
                .andExpect(status().isCreated());

        mvc.perform(json(as(alice, post("/api/budgets")), budgetJson("Fun", "-5", "LKR")))
                .andExpect(status().isBadRequest());
        mvc.perform(json(as(alice, post("/api/budgets")), budgetJson("Fun", "10", "NOPE")))
                .andExpect(status().isBadRequest());
        mvc.perform(json(as(alice, post("/api/budgets")), budgetJson("  ", "10", "LKR")))
                .andExpect(status().isBadRequest());
    }
}
