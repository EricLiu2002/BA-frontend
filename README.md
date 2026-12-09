# BookingApp

BookingApp is a family ledger. It records every cent a family spends and every penny it earns, then shows where the money goes each month.

> **Status:** MVP complete. Backend (`backend/`) and frontend (`frontend/`) are implemented; see the Roadmap for what comes next.
>
> **No authentication yet.** Anyone who can reach the app can read and change the ledger. The backend listens on `127.0.0.1` only by default; keep it that way until authentication lands.

## Features

- **Dashboard** — total income versus total outcome for the family, with two pie charts breaking down spending (and earnings): one for the selected month and one for its whole calendar year. Each chart's panel shows that period's income, outcome and balance under its heading. For costs, slices combine categories by their prefix (for example `EN - Sports` and `EN - Lottery` form one `EN` slice), and each group's categories are listed beneath it with their amounts; earnings show one slice per category. Each slice shows its share as a whole percentage, and a slice has the same colour in both charts. The Dashboard reloads its figures from the server whenever you open it.
- **Monthly list** — every cost recorded in the current month, newest first.
- **Add / edit page** — create or update a cost. The same page can also record an earning.
- **CSV import** — add many transactions at once from a spreadsheet export, including files that use the old Chinese category names. Every row is previewed and checked before anything is saved. See [Importing from CSV](#importing-from-csv).
- **Exact money handling** — amounts are stored and calculated in the smallest currency unit (cents/pence), so totals never drift because of floating-point rounding.

## Tech Stack

| Layer     | Technology                                   |
| --------- | -------------------------------------------- |
| Frontend  | React 19, Vite, Apollo Client, MUI, MUI X    |
| Backend   | Spring Boot 4.1.1, Java 25, GraphQL (Spring for GraphQL) |
| Database  | SQLite (one local file, no server)           |

## Architecture

```
┌─────────────┐   GraphQL over HTTP   ┌──────────────────────┐   JDBC / JPA   ┌────────────────────┐
│   React UI  │ ───────────────────▶ │  Spring Boot API     │ ─────────────▶ │  SQLite file       │
│ (dashboard, │ ◀────────────────────│  (GraphQL schema,    │ ◀───────────── │  bookingapp.db     │
│  list, add) │                       │   services, JPA)     │                │  (transactions,    │
└─────────────┘                       └──────────────────────┘                │   categories)      │
                                                                              └────────────────────┘
```

- The React app talks only to the GraphQL endpoint.
- The backend owns all business rules, including money calculations and validation.
- The ledger is a single SQLite file, `~/.bookingapp/bookingapp.db` by default (on Windows, `C:\Users\<you>\.bookingapp\bookingapp.db`). It is the same file however the backend is started. Schema changes are managed with Flyway (`backend/src/main/resources/db/migration`). The file uses only portable types (dates as ISO text, money as integer minor units), so other SQLite readers, such as a future Android app, can open it.

## Core Concepts

| Term        | Meaning                                                                 |
| ----------- | ----------------------------------------------------------------------- |
| Transaction | A single money movement. Either a **cost** (outcome) or an **earning** (income). |
| Category    | A label such as _FO - Groceries_, _HO - Phone & Internet_, _IN - Sa_ (salary). The prefix groups it: `CL` clothing, `FO` food, `HO` housing, `TR` transport, `KI` kids, `EN` entertainment, `HE` health, `IN` income. Used for the pie chart. |
| Amount      | Stored as a whole number of minor units (e.g. `1999` = $19.99 / £19.99). |
| Month       | The calendar month a transaction is dated in. The list page defaults to the current month. |

## GraphQL API (draft)

```graphql
type Query {
  dashboard(month: YearMonth!): Dashboard!
  yearSummary(year: Int!): YearSummary!   # calendar year, 1 January to 31 December; year 1–9999
  transactions(month: YearMonth!, type: TransactionType): [Transaction!]!
  transaction(id: ID!): Transaction
  categories: [Category!]!
  previewImport(csv: String!): ImportPreview!   # parses and checks a CSV; saves nothing
}

type Mutation {
  createTransaction(input: TransactionInput!): Transaction!
  updateTransaction(id: ID!, input: TransactionInput!): Transaction!
  deleteTransaction(id: ID!): Boolean!
  importTransactions(input: [TransactionInput!]!): ImportResult!   # all or nothing, at most 5000
}

input TransactionInput {
  type: TransactionType!     # COST or EARNING
  amountMinor: Long!         # cents / pence, must be > 0
  date: Date!
  categoryId: ID!
  note: String
}

type Dashboard {
  month: YearMonth!
  totalIncomeMinor: Long!
  totalOutcomeMinor: Long!
  balanceMinor: Long!
  byCategory: [CategoryTotal!]!   # feeds the monthly pie chart
}

type YearSummary {
  year: Int!
  totalIncomeMinor: Long!
  totalOutcomeMinor: Long!
  balanceMinor: Long!
  byCategory: [CategoryTotal!]!   # feeds the yearly pie chart
}
```

_TBD: pagination, authentication, and multi-family support._

## Data Model

```sql
CREATE TABLE category (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT    NOT NULL UNIQUE
);

CREATE TABLE transaction_entry (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    type         TEXT    NOT NULL CHECK (type IN ('COST', 'EARNING')),
    amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
    entry_date   TEXT    NOT NULL,                  -- '2026-11-04'
    category_id  INTEGER NOT NULL REFERENCES category (id),
    note         TEXT,                              -- up to 500 characters (checked by the API)
    created_at   TEXT    NOT NULL,                  -- UTC, '2026-11-04T19:22:48.189000Z'
    updated_at   TEXT    NOT NULL
);

CREATE INDEX ix_transaction_entry_date_created ON transaction_entry (entry_date, created_at);
```

## Getting Started

### Prerequisites

- Java 25 (JDK 25). The Maven wrapper (`./mvnw`) downloads Maven and Spring Boot 4.1.1.
- Node.js 20+ and npm
- Nothing to install for the database. The SQLite engine ships inside the backend's JDBC driver. To look inside the file yourself, you can optionally use [DB Browser for SQLite](https://sqlitebrowser.org) or the `sqlite3` command-line tool.

### 1. Configure (optional)

Settings go in `.env` in the repo root. The backend and frontend both read it. `.env` is git-ignored; never commit it. Everything has a default, so this file is optional:

```properties
# Where the ledger file lives (default: ~/.bookingapp/bookingapp.db). Use an absolute path.
BOOKINGAPP_DB_PATH=C:/Users/me/Documents/bookingapp.db
VITE_CURRENCY=USD
```

### 2. Database

The first time the backend starts, it creates the database file and its folder. Flyway then creates the tables and seeds the default categories. Don't create the tables by hand.

Make every schema change as a new migration file (`V3__....sql`) in `backend/src/main/resources/db/migration`. Never edit a migration that has already been applied: Flyway refuses to start when an applied file's checksum changes.

**Backing up or copying the ledger.** All your data is the one `bookingapp.db` file:

1. Stop the backend.
2. Copy `bookingapp.db`. It is complete on its own whenever the backend is stopped. If a `bookingapp.db-journal` file is next to it, the backend was interrupted mid-write: start and stop the backend once, then copy.
3. To use a different copy, for example one exported from a phone, stop the backend, replace the file, and start the backend again. Never replace the file while the backend is running.

> **Moved from SQL Server.** Earlier versions used a SQL Server database. Its data was not migrated; the SQLite file starts with only the default categories. The SQL Server password that used to be in `application.yml` is still in git history, so rotate it.

### 3. Backend

```bash
cd backend
./mvnw spring-boot:run                                        # API + GraphiQL (dev profile by default)
SPRING_PROFILES_ACTIVE=prod ./mvnw spring-boot:run            # API only
```

- GraphQL endpoint: `http://localhost:8080/graphql`
- GraphiQL (`dev` profile, the default when no profile is set): `http://localhost:8080/graphiql`

Run the tests (unit tests plus integration tests):

```bash
./mvnw test
```

The integration tests never touch your ledger: each run creates a throwaway SQLite file in the system temp folder. Each test runs in a transaction that is rolled back, so tests don't see each other's data.

### 4. Frontend

```bash
cd frontend
npm install
npm start      # dev server on http://localhost:3000, proxies /graphql to the backend
npm test       # unit and component tests
```

### Configuration

Set these in `.env` or as environment variables. Real environment variables override `.env`.

| Variable                         | Default / example                                                                                   | Description                         |
| -------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `BOOKINGAPP_DB_PATH`             | `~/.bookingapp/bookingapp.db`                                                                       | Ledger file; created if missing     |
| `SPRING_PROFILES_ACTIVE`         | _(unset, so `dev`)_                                                                                 | `dev` enables GraphiQL; set another profile (e.g. `prod`) to turn it off |
| `SERVER_ADDRESS`                 | `127.0.0.1`                                                                                         | Interface the backend listens on    |
| `VITE_CURRENCY`                  | `USD`                                                                                               | Display currency in the UI          |

## Importing from CSV

Open **Import** in the navigation, choose a `.csv` (or `.txt`) file, check the preview, then click **Import**.

**Format.** One transaction per line: `date, amount, category[, note]`.

```
2026/9/4,$27.25,住-日杂
2026/9/5,124.01,食-食材,Costco
2026-09-30,"$3,500.00",IN - Sa,September salary
```

- **Separators:** commas or tabs, detected from the first line. Put a field in double quotes if it contains the separator, and write `""` for a quote inside it.
- **Date:** either US month/day/year (for example `2/23/2026`) or year, month and day (for example `2026/9/4` or `2026-09-04`), separated by `/` or `-`.
- **Amount:** a positive number with at most two decimals. A leading `$` and `,` thousands separators are allowed.
- **Header row:** an optional first line is skipped, as long as its date and amount columns contain no digits (for example `日期,金额,目录,备注`).
- **Ignored:** blank lines, and any columns after the fourth.
- **Type:** every row is a cost, except rows in an income category (`IN - Sa`, `IN - Ot`, `IN - Bo`), which are earnings.
- **Size limit:** at most 5,000 rows and 2 MB per file.

**Encoding.** UTF-8 (with or without a BOM) and GB18030/GBK, which Excel uses for "CSV" on Chinese Windows, are both detected automatically. If Chinese text looks garbled in the preview, save the sheet as **CSV UTF-8** and choose it again.

**Categories.** You can use the current category name (any letter case) or one of these old names:

| In the file | Category | In the file | Category |
| --- | --- | --- | --- |
| 衣-服装 | CL - Apparel | 行-保险 | TR - Insurance |
| 衣-清洁 | CL - Laundry & Cleaning | 行-维修 | TR - Repairs |
| 衣-理发 | CL - Haircuts | 行-车贷 | TR - Car Loan |
| 食-EO | FO - Eating Out | 行-停车 | TR - Parking |
| 食-食材 | FO - Groceries | 行-公共交通 | TR - Public Transit |
| 住-房贷 | HO - Mortgage | 娃-玩具 | KI - Toys |
| 住-保险 | HO - Insurance | 娃-教育 | KI - Education |
| 住-房税 | HO - Property Tax | 娱-运动 | EN - Sports |
| 住-维修 | HO - Repairs | 娱-旅游 | EN - Travel |
| 住-装修 | HO - Renovation | 娱-书 | EN - Books |
| 住-日杂 | HO - Household Supplies | 娱-彩票 | EN - Lottery |
| 住-通讯 | HO - Phone & Internet | 健康-医疗 | HE - Medical |
| 住-绿植 | HO - Plants | 健康-药 | HE - Medicine |
| 住-礼品 | HO - Gifts | 健康-保险 | HE - Insurance |
| 行-汽油 | TR - Gas | | |

The mapping is in `backend/src/main/java/com/bookingapp/importing/CategoryAliases.java`.

**What happens on Import:**

- **All or nothing.** If any row is invalid (bad date, bad amount, unknown category, or a note over 500 characters), the preview lists each problem with its line number and the Import button stays disabled. Fix the file and choose it again.
- **Possible duplicates.** A row is flagged when the ledger already has a transaction with the same date, amount, category and type; notes are ignored. Flagged rows are left out unless you tick **Include**, because two identical purchases on the same day can be genuine. Importing the same file twice therefore flags every row.
- **After an import**, the page links to the Monthly List for the earliest imported month. The lists and the Dashboard show the new transactions straight away. Imported rows are ordinary transactions, so you can edit or delete them one at a time.

## Project Structure

```
bookingApp/
├── backend/                     # Spring Boot + GraphQL
│   └── src/
│       ├── main/java/com/bookingapp/
│       │   ├── category/        # Category entity, repository, GraphQL controller
│       │   ├── transaction/     # Transaction entity, service, GraphQL controller
│       │   ├── dashboard/       # Monthly and yearly aggregation
│       │   ├── importing/       # CSV import: parser, category aliases, preview and batch save
│       │   └── common/          # Scalars, error mapping, SQLite helpers
│       ├── main/resources/
│       │   ├── graphql/         # *.graphqls schema files
│       │   ├── db/migration/    # Flyway migrations
│       │   └── application.yml
│       └── test/                # Unit and integration tests
├── frontend/                    # React (Vite + TypeScript)
│   └── src/
│       ├── pages/               # Dashboard, MonthlyList, TransactionForm, Import
│       ├── components/          # Layout, MonthPicker, status states
│       ├── graphql/             # Queries and mutations
│       └── lib/                 # Money, month and chart helpers
├── openspec/                    # Specs and change proposals
└── README.md
```

## Roadmap

- [x] Backend: entities, repositories, and the transaction service
- [x] Backend: GraphQL schema and resolvers
- [x] Frontend: monthly list page
- [x] Frontend: add / edit page (cost and earning)
- [x] Frontend: dashboard with pie chart
- [x] Dashboard: yearly pie chart beside the monthly one, with slice percentages
- [ ] Category management
- [ ] Authentication for family members
- [ ] Export to CSV

## License

_TBD_
