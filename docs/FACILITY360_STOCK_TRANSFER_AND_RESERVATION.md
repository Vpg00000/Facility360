# FACILITY360 — Stock Transfer & Reservation

- **Concurrency-Safe Reservations (`POST /procurement/reservations`):** Uses `SELECT ... FROM stock_balances ... FOR UPDATE` inside a tenant transaction and checks `onHand - activeReserved >= quantity` to block concurrent over-reservation.
- **Inter-Store Transfers (`POST /procurement/transfers`, `/:id/dispatch`, `/:id/receive`):** Dispatch deducts source `StockBalance` and transitions transfer to `IN_TRANSIT`; receipt credits destination `StockBalance` and transitions to `RECEIVED`.
