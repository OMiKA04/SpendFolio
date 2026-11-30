# Spendfolio

Spendfolio is a personal expense tracker with a React dashboard and a Spring Boot API. It records income and expenses in ISO 4217 currencies and shows an all-time balance and six months of cash flow for the selected currency. Transaction history can show all currencies or filter by code. Amounts stay in their original currency.

Existing transactions are automatically assigned Sri Lankan rupees (LKR) when Hibernate updates the database schema. The database user needs permission to alter the transactions table on first startup after updating.

API clients can fetch supported currency codes and their decimal precision from `GET /api/transactions/currencies`. Set `currency` when creating or editing a transaction. Creates without a currency default to LKR, and edits without a currency retain the saved currency. Use `GET /api/transactions/summary?currency=USD` for a single currency summary. The default summary is in LKR.

## Accounts and privacy

Each person signs in with their own account, and transactions and budgets are private to it. On first start the dashboard shows a sign-in screen where you can create an account.

- **Upgrading an existing database:** transactions saved before accounts existed have no owner. The first account ever created automatically takes them over, so create your own account first.
- **Passwords** are at least 8 characters and stored as bcrypt hashes. Sign-in tokens are random, kept in the database only as hashes, last 30 days (`spendfolio.auth.token-days`) and are revoked when you sign out.
- **Closing sign-ups:** once your accounts exist, set `SPENDFOLIO_ALLOW_REGISTRATION=false` so strangers cannot create their own on a public server.
- **Not included yet:** limits on repeated failed sign-ins, password reset and email verification. Put the app behind HTTPS, and ideally a rate-limiting proxy, before exposing it publicly.

API clients send `Authorization: Bearer <token>` on every `/api` request except `POST /api/auth/register` and `POST /api/auth/login`, which both return `{ "token", "username" }`. `POST /api/auth/logout` revokes the token and `GET /api/auth/me` returns the signed-in username. Errors come back as `{ "message": "..." }`.

## Budgets

Set a monthly limit for a category and currency from the Overview page. Spendfolio compares it with that calendar month's expenses in the same category (ignoring upper and lower case) and shows what is left, warning from 80% used and again once the limit is passed. API clients use `GET`, `POST`, `PUT` and `DELETE` on `/api/budgets` with `{ "category", "currency", "monthlyLimit" }`. There is one budget per category and currency.

## Run locally

Use JDK 27, MySQL, Node.js 22.12 or newer, and pnpm. Create a MySQL database named `expense_tracker` and set `DB_USERNAME` and `DB_PASSWORD` for a database user that can manage its tables. For a different database URL, set `SPRING_DATASOURCE_URL`.

From the repository root:

```sh
./mvnw spring-boot:run
```

In a second terminal:

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by Vite. It proxies `/api` to Spring Boot at port 8080. Set `SPENDFOLIO_API_TARGET` before starting Vite if your backend listens elsewhere.

## Build and run the bundled application

```sh
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend build
./mvnw clean package
java -jar target/expense-tracker-0.0.1-SNAPSHOT.jar
```

Open `http://localhost:8080`. The packaged application serves the dashboard and API from the same origin. Run the backend tests with `./mvnw test`. They use an in-memory H2 database, so MySQL is not needed. Run the frontend tests with `pnpm test` from `frontend/`.

Run the server over HTTPS when it is reachable from the internet, because sign-in tokens travel in request headers.

## Android and iOS

The native projects in `frontend/android` and `frontend/ios` bundle the same dashboard and use the Spring Boot API for transaction storage. Use a trusted HTTPS origin that is reachable from the device and serves `/api/transactions` directly. Mobile builds require a backend connection. A physical phone cannot reach the development computer at `localhost`.

From `frontend/`, install dependencies and sync both projects. Replace the example origin with your server:

```sh
pnpm install --frozen-lockfile
SPENDFOLIO_MOBILE_API_ORIGIN=https://spendfolio.example.com pnpm mobile:sync
```

The origin is included in the compiled app. Keep credentials out of it. Running the normal web build still uses same-origin API requests and does not require the mobile setting.

- **Android** uses Android Studio 2025.2.1 or newer, Android SDK 36, and Android Studio’s bundled JDK. Run `pnpm exec cap open android` and select a device or emulator.
- **iOS** uses Xcode 26 or newer and Swift Package Manager. Run `pnpm exec cap open ios` and select a simulator. For a physical device or archive, select your Apple signing team in Xcode.

Sign in from the app with the same account you use on the web. Both projects use `com.omika04.spendfolio`. Distribution requires platform signing and a backend with appropriate access controls. Run the sync command again after editing the shared frontend or changing the API origin.
