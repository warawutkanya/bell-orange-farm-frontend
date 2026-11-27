# Orange Farm Database Model and Data Flow

## Database boundary

The authenticated frontend reads and writes a versioned `farm_state` snapshot
through `GET` and `PUT /api/state`. Each update locks the snapshot row,
validates the caller's role and stock reservations, then updates the snapshot,
and the normalized ERP tables in one database transaction. State changes also
write an audit record.
The revision check rejects stale writes from another device. `localStorage` is
only a browser cache; it is not the authoritative store.

Passwords are stored as salted scrypt hashes in `users`. Session cookies contain
random tokens, while `sessions` stores only the SHA-256 token hash. TiDB runs on
port 4000 with TLS enabled.

## Entity relationship diagram

The schema currently expresses these relationships as application-level
relationships (the SQL tables do not declare foreign-key constraints).

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : authenticates
    USERS ||--o{ AUDIT_LOGS : performs
    USERS ||--o{ FARM_STATE : updates
    CUSTOMERS ||--o{ ORDERS : places
    CUSTOMERS ||--o{ BASKETS : owes
    CUSTOMERS ||--o{ BASKET_MOVEMENTS : has
    CUSTOMERS ||--o{ CLAIMS : files
    CUSTOMERS ||--o{ REFUND_HISTORY : receives
    ORDERS ||--|{ ORDER_ITEMS : contains
    ORDERS ||--o{ STOCK_RESERVATIONS : reserves
    ORDERS ||--o{ CLAIMS : may_have
    ORDERS ||--o{ TRANSFERS : source_or_destination
    ORDERS ||--o{ REFUND_HISTORY : may_be_refunded
    PRODUCTS ||--o{ CHANNEL_PRICING : priced_by
    PRODUCTS ||--o{ ORDER_ITEMS : sold_as
    HARVEST_FORECASTS ||--o| STOCK_LOTS : received_as
    STOCK_LOTS ||--o{ STOCK_RESERVATIONS : reserved_from
    STOCK_LOTS ||--o{ RECEIVING_RECORDS : received_as
    PAYABLES ||--o{ RECEIVING_RECORDS : may_pay_for
    BASKETS ||--o{ BASKET_MOVEMENTS : movement_history

    USERS {
      varchar user_id PK
      varchar username UK
      varchar password_hash
      varchar role
      boolean active
    }
    SESSIONS {
      varchar session_id PK
      varchar user_id FK
      char token_hash UK
      datetime expires_at
    }
    CUSTOMERS {
      varchar customer_id PK
      varchar name
      varchar phone
      decimal lifetime_sales
      decimal claim_credit_balance
      int outstanding_baskets
    }
    PRODUCTS {
      varchar product_id PK
      varchar name
      varchar format
      varchar grade
      json prices_by_channel
      boolean active
    }
    CHANNEL_PRICING {
      varchar product_id PK
      varchar channel PK
      decimal unit_price
    }
    STOCK_LOTS {
      varchar lot_id PK
      varchar source
      date received_at
      decimal received_kg
      decimal remaining_kg
      json remaining_kg_by_grade
    }
    HARVEST_FORECASTS {
      varchar forecast_id PK
      date expected_date
      decimal estimated_kg
      json grade_allocations
      varchar status
      varchar received_lot_id FK
    }
    ORANGE_KG_STOCK {
      varchar grade PK
      decimal quantity_kg
    }
    INVENTORY_BOXES {
      varchar box_type PK
      int quantity
      decimal unit_cost
    }
    BOX_STOCK {
      varchar box_type PK
      int quantity
    }
    BASKETS {
      varchar basket_id PK
      varchar customer_id FK
      int quantity_outstanding
      date last_movement
    }
    BASKET_MOVEMENTS {
      varchar movement_id PK
      varchar basket_id FK
      varchar customer_id FK
      varchar movement_type
      int quantity
      date movement_date
    }
    ORDERS {
      varchar order_id PK
      varchar customer_id FK
      varchar channel
      decimal total_amount
      varchar payment_method
      varchar payment_status
      boolean pre_order
      varchar status
    }
    ORDER_ITEMS {
      varchar order_id PK
      int item_index PK
      varchar product_id FK
      decimal quantity
      decimal unit_price
      decimal line_total
    }
    STOCK_RESERVATIONS {
      varchar reservation_id PK
      varchar order_id FK
      varchar lot_id FK
      varchar grade
      varchar box_type
      decimal quantity
      varchar status
    }
    RECEIVING_RECORDS {
      varchar receiving_id PK
      varchar lot_id FK
      varchar payable_id FK
      decimal received_kg
      decimal cost_amount
    }
    OUTBOUND_RECORDS {
      varchar outbound_id PK
      varchar outbound_type
      varchar destination
      decimal orange_kg
      int basket_count
    }
    CLAIMS {
      varchar claim_id PK
      varchar order_id FK
      varchar customer_id FK
      varchar action
      decimal resolution_amount
      varchar status
    }
    TRANSFERS {
      varchar transfer_id PK
      varchar source_order_id FK
      varchar destination_order_id FK
      decimal orange_kg
    }
    PAYABLES {
      varchar payable_id PK
      varchar payable_type
      varchar supplier
      decimal amount
      boolean paid
    }
    REFUND_HISTORY {
      varchar refund_id PK
      varchar order_id FK
      varchar customer_id FK
      decimal amount
      date refund_date
    }
    AUDIT_LOGS {
      varchar audit_id PK
      varchar actor_user_id FK
      varchar action
      varchar entity_type
      json details
    }
    SYSTEM_SETTINGS {
      varchar setting_key PK
      json setting_value
      varchar updated_by FK
    }
    FARM_STATE {
      varchar state_id PK
      bigint revision
      json state_json
      varchar updated_by FK
    }
```

`inventory_boxes` includes unit costs; `box_stock` is the current quantity
projection used by the stock API. `orange_kg_stock` is the current total by
grade, while `stock_lots` preserves FIFO lot balances. `farm_state` is the
atomic frontend aggregate and the normalized tables are transactionally
updated projections for reporting and domain APIs.

## Main transaction flow

```mermaid
flowchart TD
    A[Receive order] --> B{Order type}
    B -->|Cash or AR| C[Validate stock and reserve FIFO lots and boxes]
    B -->|Pre-order| D[Save without stock reservation]
    C --> E[Write order, items, reservations and customer totals]
    D --> F[Receive harvest lot]
    F --> G[Add lot and stock; create orchard payable when applicable]
    G --> H[Allocate pre-order]
    H --> C
    E --> I[Packing queue]
    I --> J[Ready]
    J --> K[Sent]
    K --> L{After-sale action}
    L -->|Claim / replacement| M[Create claim and replacement order or stock write-off]
    L -->|Reduce AR / credit| N[Record claim resolution and refund or customer credit]
    K --> O[Transfer remaining oranges]
    O --> P[Create transfer record and destination packing order]
    I --> Q[Update basket debt and movement history]
    E --> R{Payment}
    R -->|Cash collected| S[Cash-basis sales]
    R -->|AR unpaid| T[Receivable; excluded from sales]
    T --> U[Admin records AR payment]
    U --> S
    N --> V[Subtract resolved reduction from net sales]
    S --> W[Sales dashboard]
    V --> W
    G --> X[AP due / paid tracking]
```

Every `/api/state` write is wrapped in a TiDB transaction and guarded by a
row lock plus revision check. Stock changes must match the order reservation
ledger. Role checks are enforced both at the UI boundary and on the API:
administrative operations are rejected for `order_taker` and `staff`.

The API exposes module resources for pre-orders, claims, transfers, receiving,
outbound, stock, products/pricing, harvest forecasts, payables/refunds, finance,
settings, sales, and audit records. Module writes carry the current snapshot
`revision` and are validated and committed through the same transaction
boundary.

## Setup and migration

Create the target database in TiDB, then configure the backend environment
variables from [`backend/.env.example`](./backend/.env.example). Set
`TIDB_HOST`, `TIDB_USER`, `TIDB_PASSWORD`, `TIDB_DATABASE`, `TIDB_PORT=4000`,
and `DB_SSL=true`. `APP_USERS_JSON` must define initial passwords for all
three roles; use strong, unique values and keep the file out of Git.

From `backend`, run `npm run migrate`, then `npm run seed`. The seed creates
the initial users with password hashes and inserts default master data. Do not
run migration or seed until valid TiDB credentials are configured. The
application itself listens on `PORT` (3000 by default); deploy the frontend
and backend behind the same-origin `/api` proxy to enable session cookies and
the authenticated `/api/events` WebSocket.
