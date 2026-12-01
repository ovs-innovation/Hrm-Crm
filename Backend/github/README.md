# Engineering activity

Business dashboard of developer work. Data is read from GitHub, stored in MongoDB, and shown without Git internals.

## Connect

1. Open Engineering → Settings as an owner or admin.
2. Choose a personal access token or a GitHub App (App ID, installation ID, private key).
3. Tokens and keys are encrypted with `GITHUB_CREDENTIALS_KEY` (falls back to `JWT_SECRET`).
4. Pick organizations and repositories, then save and run a sync.

The first sync walks recent history. Later syncs request only changes after the saved cursor. A background job runs every minute and syncs each company on its interval (default 5 minutes).

## Webhooks

Point a GitHub organization webhook to `POST /api/github/webhooks`.

Events: push, pull_request, issues, pull_request_review, release, deployment, deployment_status, repository, member, membership.

Set the same secret in Settings. Signatures are checked with `X-Hub-Signature-256`. The API never returns stored tokens.

## Roles

| Role | Access |
| --- | --- |
| Founder, Owner, Admin | All pages, settings, sync, reports |
| HR | Team, people, summaries, timeline. No settings |
| Project Manager (`manager`) | Delivery pages and reports. No settings |
| Developer | Own linked work only. Link email to GitHub login in Settings |

## Indexes

```bash
node github/scripts/ensureIndexes.js
```

Indexes are also declared on the models and created by MongoDB on use.
