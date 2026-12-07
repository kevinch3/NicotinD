# Privacy & data protection

Consent, access, erasure and retention for the data NicotinD holds about a person (issue #454).

Until the listening log shipped, this app held almost nothing personal: a username, a password hash,
per-user settings, playlists. `play_events` ([listening-history.md](listening-history.md)) changed
that — it is a per-user, timestamped, indefinitely-retained behavioural record. That is personal
data in a way a playlist is not, and a self-hoster running an instance for family or friends is,
strictly, a controller. This gives them the tools rather than leaving it to them.

| Piece | File |
| --- | --- |
| Consent, export, erasure, retention | `packages/api/src/services/privacy.ts` |
| User-facing endpoints | `packages/api/src/routes/privacy.ts` → `/api/privacy` |
| Write-path enforcement | `packages/api/src/routes/history.ts` |
| Instance controls | `packages/api/src/routes/admin.ts` → `/api/admin/history-privacy` |
| Env floor | `config.historyEnabled`, env `NICOTIND_HISTORY=off` |
| Settings page | `packages/web/src/app/pages/settings/privacy/` |
| Client back-off | `services/listening-queue.service.ts` |

## Consent: opt-out, three levels

```
env NICOTIND_HISTORY=off   →  hard floor, no one collects
instance setting = false   →  off for every user on this server
user setting = false       →  off for that user
otherwise                  →  ON  (the opt-out default)
```

`resolveHistoryCollection(env, instance, user)` is pure and holds that precedence on its own.

**Opt-out, not opt-in**, and the reasoning is worth keeping: opt-in is the safer legal posture, but
the Stats tab and the radio recency demotion would silently do nothing until every user found a
toggle — and on a personal instance you would be opting in to your own data. The visible Privacy
page plus a one-click off switch is the honest middle.

**The env var is a hard floor an admin cannot lift**, exactly like the acquisition kill-switch
(#235). An operator who disabled behavioural logging must not be overridden by whoever happens to
hold an admin account. `historyCollectionState` reports the *most restrictive* blocker so the UI can
explain rather than offer a control that silently does nothing.

**Enforcement is server-side**, in `POST /api/history/plays`. A device on an old bundle, or one
whose toggle hasn't synced, must not be able to write history the user turned off. The response
carries the collection state rather than a bare success, so the client stops buffering instead of
retrying forever — `ListeningQueueService` sets an in-memory `collectionDisabled` flag and drops the
refused batch. Retrying rejected events forever is worse than losing history the user asked us not
to keep.

## Access (Art. 15)

`GET /api/privacy/export` (`exportUserData` in `services/privacy.ts`) returns everything tied to the
caller as JSON, `Content-Disposition: attachment` so a browser saves it.

Columns are read from `PRAGMA table_info` at runtime rather than hardcoded — the same technique as
the admin config export. A schema change must not silently start omitting a column from someone's
data request. Tables absent from the running schema are reported in `skipped`, so a gap is visible
rather than silent.

**One exception, and it is a trap.** That runtime column discovery covers the `USER_TABLES` list
only. The `users` row itself is not in that list (it is keyed by `id`, not a `user_id`) and is
projected by an explicit `SELECT` into a hardcoded `UserDataExport['user']` shape — so **a new
`users` column must be added to both by hand or it is silently missing from the export**.
`last_seen_at` is the first column that hit this, and there is a test pinning it.

`last_seen_at` (the Admin user list's "last connection", see
[docs/presence-tracking.md](presence-tracking.md)) is personal data and is exported. It is
**operational metadata, not listening history**, so the history consent chain above does not gate
it: it records that an account connected, never what it played. It is removed with the user row.

`recommendation_feedback` (the listener's "don't recommend this" votes and the radio chip's variety
votes, [radio.md](radio.md) "Per-user exclusions") is in `USER_TABLES` and exported. It is a
**preference, not a log**: erasure below leaves it alone, and Settings → Recommendations is its own
undo. Explicit votes are stored regardless of the history consent chain — the listener asked for
them by name — while the *derived* skip exclusions read `play_events` and therefore vanish with it.

`discover_dismissals` (the artists a person marked "Not interested" in Get → Discover,
[discover.md](discover.md)) is in `USER_TABLES` and exported, and the person's Discover preferences
are exported with the rest of their `user_settings` row (`discover_prefs`). Both are **preferences,
not a log**: erasure below leaves them alone, Settings → Discover is their undo, and both are
removed with the account. What Discover stores about *artists* (`discover_artist_fetches`,
`discover_artist_albums`) is shared by every user and keyed by a MusicBrainz id, never by a person.

`redact` names columns whose *value* is a secret (today: `agent_tokens.token_hash`). The export
shows that a credential exists — it is the user's data — without handing over the credential. The
list is explicit rather than name-pattern-matched, so a rename breaks a test instead of quietly
starting to leak.

## Email addresses (mail send log)

Email delivery ([email-invitations.md](email-invitations.md), increment 3) is the first feature to
store email addresses. `mail_send_log` keeps one row per attempted send — `kind`, the **recipient
address**, `status` (`sent`/`failed`/`refused`), the failure `reason` and the provider's message id
— because the daily cap is counted locally, never asked of the provider. It never stores a
subject, a body or a token, and there is a test (`mailer.test.ts`, "logs who, never what") that a
link's token does not reach it. The rows are not keyed by a user (an invitee has no account yet), so
they are not in `USER_TABLES` and not in a user's export; they are kept until a retention sweep
exists for them.

**Accounts have an email since increment 4.** `users.email` (lower-cased, unique among accounts
that have one) and `users.email_verified_at` are personal data: both are in the Art. 15 export's
hand-projected `user` row (`email`, `emailVerifiedAt` — the trap described above, pinned by a test)
and go with the user row on deletion. An emailed invite stores its recipient in `invites.email`
until the invite row goes. The admin users list shows the address to admins; the audit log records
only *whether* an invite was emailed, never to whom.

**Verification and notices (increment 5).** A user's own address change waits in
`email_verifications` — the *pending* address, a sha256 of the link's token, expiry and when it was
used — until the link is opened; it is in `USER_TABLES` with `token_hash` redacted, and cascades
with the user. Rows are not swept yet. Every password change (own, reset link, admin) sends a short
"your password was changed" notice to a **verified** address only, while mail is on; it carries no
link. "Forgot password" mails only verified addresses and answers the same for every input, so it
cannot be used to learn whether an account or address exists.

Sending hands the recipient address and the message body to whichever SMTP provider the admin
configured — a third party in the same sense as the metadata sources below, but one that sees an
identity. Bodies exist on disk only under the test-only `outbox` transport (`mail_outbox`, selected
by `NICOTIND_MAIL_TRANSPORT=outbox`, never by the UI).

## Erasure (Art. 17)

`DELETE /api/privacy/history` (`deleteUserHistory`) wipes the caller's `play_events` and returns the
count. It deliberately does **not** flip the consent flag — "forget what I listened to" is not the
same ask as "stop recording".

**Scoped to the listening log, deliberately.** It does not touch the account, playlists, likes or
recommendation feedback:
"stop remembering what I listened to" is the realistic ask, `play_events` is regenerable by
listening, and nothing else references it. Account deletion stays with the admin route.

It also **does not flip the consent flag** — "forget what I listened to" and "stop recording" are
different asks, and silently doing the second when asked for the first is its own surprise.

Audit-logged like every destructive action, recording only that the user erased their own history
and how many rows — never what was in them. A ledger must not become a copy of the thing just
erased; there is a test for that.

**Account deletion was audited, not assumed.** `playlist_visibility.created_by`/`modified_by`
reference `users(id)` *without* `ON DELETE CASCADE`, which looks like it would make
`DELETE FROM users` fail under `PRAGMA foreign_keys=ON`. Tested empirically: it doesn't, because
`owner_id` on the same table cascades, so the row is gone before the non-cascading columns matter.
No fix needed — recorded here so the next person doesn't re-derive it.

## Retention

Instance-wide `history_retention_days`; **0 = keep forever, the default and the pre-#454 policy**.
A year review needs multi-year data, so this exists so an operator who wants a bound can set one,
not to impose one.

Swept once a day by `maybeRunDailyHistoryRetention` on the processor tick, marker-guarded in
`library_sync_state` alongside the backup / orphan / cover-cache passes — housekeeping must not
depend on enrichment being enabled. Unlike the orphan prune there is **no grace period and no
mark/sweep**: an event past the cap is past the cap, and the point is that it stops existing.

Failures are caught so a retention error can never break the processing tick — but they are
**logged**. Swallowing silently is how a missing `updated_at` in the marker insert looked exactly
like "nothing to prune" instead of a bug during development.

## Transparency

Settings → Privacy states in plain language what is stored, that history is private to the user,
that admins see only a total count, and which third parties the app can contact (MusicBrainz,
ListenBrainz, Discogs, LRCLIB, Lidarr — those carry track and artist names, never identity).
Playing music never leaves the server.

It is prose on the page rather than a link to this file: someone deciding whether to turn
collection off should not have to leave the app to find out what it does.

## Deliberately not built

- **Self-service account deletion.** A foot-gun on a shared instance, and the admin route exists.
- **Admin access to a user's history.** There is no route, by design — that is the surveillance
  surface this work exists to avoid. Admins see `totalEvents`, a count.
- **Anonymised cross-user analytics.** Phase 4 of the listening roadmap. Note the caveat recorded in
  [listening-history.md](listening-history.md): on a three-user instance "most played across all
  users" is not meaningfully anonymous. Settle that before building it.
