# STEP 7: Dashboard & Reporting Specifications

Every dashboard is driven by **real PostgreSQL aggregations** (cached cleanly in Redis with short TTLs / event invalidation where appropriate), scoped strictly to the user's authorised tenant & property access, and supports **date range filters, property/site filters, drill-down links, and CSV/PDF/XLSX export**.

---

## 1. Role-Specific Dashboards (9 Distinct Experiences)

### 1.1 Super Admin Dashboard (`PLATFORM_*`)
- **KPI Cards:** Total Organisations, Active, Trial, Paid, Cancelled, MRR (`₹`), ARR (`₹`), Total Properties, Total/Active Users, Storage Consumed (GB).
- **Operational & Risk Widgets:** Upcoming Renewals (7/30d), Failed Payments queue, API p95/error-rate chart, BullMQ failed jobs counter, Open Support Tickets by SLA, New Tenant Registrations trend.

### 1.2 Organisation Dashboard (`ORG_OWNER` / `DIRECTOR` / `GM` / `FINANCE` / `OPS`)
- **KPI Cards:** Total Clients, Active Contracts, Active Properties, Workforce Headcount & Today's Attendance %, Open/Overdue Work Orders, Overall SLA Compliance %, PM Completion %.
- **Financial & Supply Widgets:** Revenue vs. Expenses (Monthly Trend), Outstanding Client Invoices, Vendor Payables, Procurement Pipeline (PR/PO), Total Inventory Value, **Profitability by Client & by Property** stacked bar chart.

### 1.3 Property Manager Dashboard (`PROPERTY_MANAGER` / `FACILITY_MANAGER` / `SOCIETY_ADMIN`)
- **KPI Cards:** Buildings, Occupied vs. Vacant Units, Total Residents/Occupants, Visitors Today, Open Complaints, Pending Approvals, Active/Overdue Work Orders, Housekeeping Completion %, Workforce Attendance.
- **Operational & Financial Widgets:** Assets Due for PM, Upcoming Inspections, Events This Month, Amenity Bookings Today, Maintenance Collection % (Billed vs. Collected), Utility Consumption Trend (Electricity/Water/DG), Active Incidents, Recent Notices.

### 1.4 Resident Dashboard (`PROPERTY_OWNER` / `RESIDENT` / `TENANT` / `FAMILY_MEMBER`)
- **Adaptive Layout:** Family members see only community/visitor/complaint/event widgets (financial dues hidden unless owner delegated).
- **Widgets:** My Home Card (Property/Tower/Unit), Maintenance Balance Due + Pay Now CTA, Recent Payment History & Receipts, My Open Complaints tracker, Active Visitor Invitations & Pending Gate Approvals, Domestic Staff Attendance Today, Upcoming Society Events, Available Amenities & My Bookings, Community Notices, Emergency Contacts & Prominent SOS Button.

### 1.5 Office Employee Dashboard (`OFFICE_EMPLOYEE` / `DEPT_HEAD` / `OFFICE_ADMIN`)
- **Employee View:** My Workplace (Building/Floor/Dept), Today's Hot-Desk/Parking Reservation, Meeting Calendar & Quick Room Booking, Visitor Invitations, Facility/IT/Pantry Request Status, Office Notices & Events, Office Directory, Emergency Alerts.
- **Office Admin View Add-ons:** Floor Occupancy %, Meeting Room & Workspace Utilisation charts, Visitor Activity today, Housekeeping Status, Pending Office Complaints, Parking Utilisation.

### 1.6 Technician Dashboard (`TECHNICIAN`)
- **Mobile-First Minimalist UI:** Today's Assigned Work Orders, Priority/Overdue Jobs banner, Pending Checklists count, Asset Specs & Past History quick-view, Required Spare Parts status, Shift Attendance Check-in/out button, Completed Jobs counter.

### 1.7 Housekeeping Dashboard (`HOUSEKEEPING_STAFF` / `SITE_SUPERVISOR`)
- **Widgets:** Assigned Zones & Shift Roster, Daily Cleaning Schedule timeline, Pending vs. Completed Checklists, Supervisor Inspection Quality Score, Consumable Requests, Attendance status.

### 1.8 Guard / Reception Dashboard (`SECURITY_GUARD` / `RECEPTIONIST` / `SECURITY_SUPERVISOR`)
- **Real-Time WebSocket Updates:** Expected Visitors Today (with QR scan button), Pending Resident/Employee Approvals, Active Inside Premises count, Entry/Exit stream, Deliveries awaiting pickup, Domestic/Service Staff check-ins, Patrol Checkpoint Schedule, Instant Incident Report & Live SOS Alert Feed.

### 1.9 Event Organiser Dashboard (`EVENT_ORGANISER`)
- **Widgets:** My Events & Approval Status, Registration Count vs. Max Capacity, Waitlist count, Ticket Payments Collected, Guest List & Check-in Progress bar, Event Expenses vs. Budget, Post-Event Feedback Rating summary.

---

## 2. Standard Reporting & Export Engine

- **Async Exports:** Large reports (GST GSTR-1/3B registers, Monthly Maintenance Ledger, SLA Compliance Pack, Attendance Muster, Stock Valuation) enqueue a BullMQ `export_jobs` task producing downloadable CSV/XLSX/PDF stored privately in S3 with a signed URL notification.
- **Real-Time Channels:** Socket.IO room subscriptions (`tenant:{id}:property:{id}:gate`, `tenant:{id}:property:{id}:sos`, `user:{id}:notifications`) push instant updates to Guard, Resident, and Manager dashboards without polling.
