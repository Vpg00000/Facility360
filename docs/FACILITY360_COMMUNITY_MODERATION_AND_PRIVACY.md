# FACILITY360 — Community Moderation & Privacy

- **Feed Moderation:** Report, hide, block, and moderation queue in `FeedService`.
- **Lost & Found (`community_lost_found`):** Controlled `OPEN -> CLAIMED -> HANDED_OVER` lifecycle without publishing private contact details.
- **Emergency Alerts (`community_alerts`):** Scoped by `propertyId` and `tenantId` with explicit resolution (`POST /community/alerts/:id/resolve`).
