# RupeeFlow

RupeeFlow is a personal expense tracker with a React dashboard and a Spring Boot API. It records income and expenses in rupees and shows an all-time balance, six months of cash flow, and a searchable transaction history.

## Run locally

Use JDK 27, MySQL, Node.js 22.12 or newer (Node.js 20.19 also works with Vite), and pnpm. Create a MySQL database named `expense_tracker` and set `DB_USERNAME` and `DB_PASSWORD` for a database user that can manage its tables. For a different database URL, set `SPRING_DATASOURCE_URL`.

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

Open the URL printed by Vite. It proxies `/api` to Spring Boot at port 8080. Set `RUPEEFLOW_API_TARGET` before starting Vite if your backend listens elsewhere.

## Build and run the bundled application

```sh
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend build
./mvnw clean package
java -jar target/expense-tracker-0.0.1-SNAPSHOT.jar
```

Open `http://localhost:8080`. The packaged application serves the dashboard and API from the same origin. The Maven test phase starts the Spring context and requires the configured MySQL database.

The existing API serves a single shared ledger. Run it behind access controls for private use. A public, multi-user deployment requires authentication and per-user data isolation.
