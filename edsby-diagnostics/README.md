# Edsby Diagnostic Companion v0.1.0

Status: synthetic-only candidate; live activation HOLD. Metadata matches only the designated Edsby HTTPS host, but the executable returns before observing or rendering anything on that host. Exact-byte hosted fixture injection on an intercepted loopback URL is the sole activation route. Do not change this guard or infer authorization from installation. No actual Edsby selectors, content, authentication, or runtime behavior has been validated.

Fixture contract: top-level /edsby-synthetic-fixture on 127.0.0.1, main[data-labs-fixture-native="1"], data-page enum home/child-activity/classroom/school-news. Native item ancestry is explicitly marked data-labs-native-item; data-labs-extension excludes its subtree. Feed items use data-labs-feed-item; loading uses data-labs-loading. Password inputs or data-labs-auth force pause/inactivity. These markers are invented, not claims about Edsby.

Diagnostics capture enumerated interaction categories, counts, relative timings and page transitions only. No raw content, attributes, identifiers, credentials, persistent storage or remote requests. Start is explicit, export user-initiated; clear and pause available. Full reload starts a fresh buffer. Export schema is versioned. All fixtures synthetic; browser validation uses intercepted loopback only. Rollback is removal of this new project/index entry; no migration.

Release requires D1-D8, F1-F7, G1-G6 as accepted in SPEC, including privacy, runtime and exact artifact. Live operational acceptance is intentionally not attempted.
