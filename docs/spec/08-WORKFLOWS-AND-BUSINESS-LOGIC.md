# STEP 8: Workflow & Business Logic Diagrams

All 8 mandatory workflows operate as explicit, server-enforced finite state machines with configurable approval rules, permission checks, audit logging, and notification hooks.

---

## Workflow 1: Complaint & Resolution Lifecycle

```mermaid
stateDiagram-v2
    [*] --> OPEN: Resident/Employee creates complaint
    OPEN --> ACKNOWLEDGED: Auto-route / Supervisor views
    ACKNOWLEDGED --> WORK_ORDER_CREATED: Convert to Work Order
    WORK_ORDER_CREATED --> ASSIGNED: Technician allocated
    ASSIGNED --> IN_PROGRESS: Technician starts job
    IN_PROGRESS --> PENDING_VERIFICATION: Checklist + Evidence uploaded
    PENDING_VERIFICATION --> IN_PROGRESS: Supervisor rejects quality
    PENDING_VERIFICATION --> RESOLVED: Supervisor approves
    RESOLVED --> CLOSED: Resident confirms or SLA auto-close
    RESOLVED --> REOPENED: Resident reopens within window
    REOPENED --> ASSIGNED: Re-assigned with escalation
    CLOSED --> [*]
```

---

## Workflow 2: Preventive Maintenance (PM)

```mermaid
flowchart LR
    A["PM Plan Created (Asset + Frequency)"] --> B["BullMQ Cron Calculates Next Due Date"]
    B --> C["Auto-Generate PM Work Order (T-3 days)"]
    C --> D["Assign Technician & Checklist"]
    D --> E["Technician Executes & Uploads Readings"]
    E --> F["Supervisor Inspection"]
    F -->|Pass| G["Update Asset History & Calculate Next Due Date"]
    F -->|Fail| D
```

---

## Workflow 3: Event Management & Check-In

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Organiser creates event
    DRAFT --> PENDING_APPROVAL: Submit for approval
    PENDING_APPROVAL --> REJECTED: Manager/Committee rejects
    PENDING_APPROVAL --> APPROVED: Configurable approver approves
    APPROVED --> PUBLISHED: Open for registration
    PUBLISHED --> REGISTRATION_CLOSED: Capacity full / cutoff reached
    REGISTRATION_CLOSED --> IN_PROGRESS: Event day QR check-in
    PUBLISHED --> IN_PROGRESS: Walk-in / ongoing registration
    IN_PROGRESS --> COMPLETED: Event ends
    COMPLETED --> ARCHIVED: Feedback & expense reconciliation done
```
*Waitlist rule:* When a confirmed attendee cancels before the refund cutoff, the next `WAITLISTED` registration is promoted automatically (or offered a payment window if paid).

---

## Workflow 4: Amenity & Workspace Booking (Zero Double-Booking)

```mermaid
sequenceDiagram
    participant U as User
    participant API as NestJS API
    participant DB as PostgreSQL
    participant PG as Razorpay
    U->>API: Request slot (amenity_id, start, end)
    API->>DB: BEGIN TRANSACTION + SELECT FOR UPDATE / Exclusion Check
    alt Slot Available & No Maintenance Block
        DB-->>API: Insert booking (status=HOLD, expires_at=+10m)
        API-->>U: Return hold_id + Payment/Approval step
        alt Paid Amenity
            U->>PG: Complete payment
            PG->>API: Verified Webhook (idempotent)
            API->>DB: Update status=CONFIRMED + Issue QR token
        else Free / Auto-approved
            API->>DB: Update status=CONFIRMED + Issue QR token
        end
    else Slot Conflict
        DB-->>API: Conflict error (409)
        API-->>U: Slot unavailable
    end
```

---

## Workflow 5: Visitor Management & Gate Entry

```mermaid
flowchart LR
    A["Host Creates Invite"] --> B["Signed QR Pass Issued"]
    B --> C["Visitor Arrives at Gate"]
    C --> D{"Guard Scans QR / Enters Phone"}
    D -->|Pre-Approved| E["Log Entry & Notify Host"]
    D -->|Walk-In| F["Send Real-Time Push Approval to Host"]
    F -->|Approved| E
    F -->|Denied| G["Deny Entry & Log"]
    E --> H["Guard Logs Exit + Duration"]
```

---

## Workflow 6: Procurement, Inventory & Vendor Payment

```mermaid
flowchart LR
    PR["Material Request / PR"] --> AP1{"Budget & Manager Approval"}
    AP1 -->|Approved| RFQ["RFQ & Vendor Quote Comparison"]
    RFQ --> PO["Purchase Order Issued"]
    PO --> GRN["Goods Receipt Note (GRN) at Store"]
    GRN --> STK["Atomic Stock Balance Increment"]
    GRN --> INV["Vendor Bill 3-Way Match (PO+GRN+Bill)"]
    INV --> PAY["Finance Payment Approval & Ledger Entry"]
```

---

## Workflow 7: SaaS Subscription Lifecycle

```mermaid
stateDiagram-v2
    [*] --> TRIAL: Org registers + selects plan
    TRIAL --> ACTIVE: Razorpay checkout verified
    TRIAL --> EXPIRED: Trial ends without payment
    ACTIVE --> PAST_DUE: Renewal payment fails (Grace period + retries)
    PAST_DUE --> ACTIVE: Retry succeeds
    PAST_DUE --> SUSPENDED_READONLY: Grace expires (Data preserved, paid modules locked)
    ACTIVE --> CANCELLED: User cancels at period end
```

---

## Workflow 8: Workforce Geo/QR Attendance

```mermaid
flowchart LR
    E["Employee Opens Workforce App"] --> S["Verify Active Shift Assignment"]
    S --> G{"Check Geofence / Site QR + Device Binding"}
    G -->|Valid| IN["Record Check-In Timestamp"]
    G -->|Out of Fence / Exception| SUP["Flag for Supervisor Approval"]
    IN --> OUT["Record Check-Out + Overtime Calc"]
    OUT --> RPT["Feed Attendance Muster & Payroll Export"]
```

---

## Financial, POS & GST Integrity Rules
1. **Effective-Dated Tax Engine:** Every invoice line looks up `tax_rules` effective on `invoice_date`, comparing supplier state vs. place-of-supply state (`CGST + SGST` intra-state vs. `IGST` inter-state) and stores an immutable snapshot on `invoice_items`.
2. **Document Immutability:** Once an invoice moves from `DRAFT` to `ISSUED`, amounts and tax lines are locked (`is_immutable = true`). Any post-issue change creates a `credit_note` or `debit_note` and balanced `journal_entries`.
