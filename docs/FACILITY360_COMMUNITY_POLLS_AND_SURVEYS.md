# FACILITY360 — Community Polls & Surveys

- **Model:** `CommunityPoll` with `isAnonymous`, `category`, `status`, `allowMultipleChoices`, and `PollOption` / `PollVote`.
- **Privacy (`GET /community/polls/:id/results`):** Returns aggregate option vote counts and percentages only; never exposes `userId` voter identities.
