# Store one Notification row per recipient

A course's first publish notifies every Student who exists at that moment, so one event can fan out to thousands of people. We still write one `notifications` row per recipient, in the same transaction as the event, rather than one shared broadcast row. Writing the rows fixes the recipients at publish time for free, and keeps the unread count, "mark all as read" and 90-day expiry as single-table queries on the recipient's own rows. A single SQLite writer inserts that many rows in milliseconds at our scale.

## Considered Options

- **One broadcast row plus per-person read receipts, expanded at read time**: rejected, because every read path (unread count, mark all read, expiry) has to merge broadcasts with receipts, and "who existed at publish time" has to be reconstructed from sign-up dates.
