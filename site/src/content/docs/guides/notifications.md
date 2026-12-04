---
title: Notifications
description: Have the daemon tell you by webhook, Slack, email, or a desktop toast when a decision, an escalation, or a spent budget waits for you.
sidebar:
  order: 6
---

After every pass, `operate:daemon` tells your channels about each new thing that waits for a
person. A notification carries the question and where to answer; you still answer on GitHub, by
comment or `tolva decide`.

## What is sent

| Reason       | When                                                              |
| ------------ | ----------------------------------------------------------------- |
| `decision`   | A verdict needs a decision, or a decision issue was opened        |
| `escalation` | Land or Revise labeled a pull request `tolva:needs-human`         |
| `learn`      | `stage:learn` opened a pull request with ignore entries to review |
| `budget`     | A daily model budget is spent, for the machine or a repository    |

Each item goes to each channel once. A decision resolved before it was sent is not sent, a failed
send is retried on later passes up to three times, and items older than seven days are never sent.

## Configure channels

Channels live only in the owner config. A repository's `.tolva/config.yml` cannot set
`notifications`, so a pull request can neither redirect your messages nor read the secrets.

```yaml
# ~/.config/tolva/config.yml
notifications:
  channels:
    - { notifier: webhook, url: https://hooks.example/tolva, secret: … } # HMAC-SHA256 signed JSON
    - { notifier: slack, name: team, url: https://hooks.slack.com/services/… }
    - notifier: email
      host: smtp.example.com
      from: tolva@example.com
      to: [owner@example.com]
      userEnv: TOLVA_SMTP_USER # the environment variable that holds the user name
      passwordEnv: TOLVA_SMTP_PASSWORD # and the one that holds the password
    - { notifier: desktop }
  digest: daily # one message a day with every pending item; one message per item when omitted
  at: '09:00' # when the digest goes out, local time
  quiet: { from: '22:00', to: '07:00' } # nothing is sent between these; it waits until after
  timeZone: Asia/Tokyo # for `at` and `quiet`; the machine's when omitted
```

| Notifier  | Settings                                                                                       |
| --------- | ---------------------------------------------------------------------------------------------- |
| `webhook` | `url`, and an optional `secret` that signs the JSON body with HMAC-SHA256                      |
| `slack`   | `url`: a Slack incoming webhook                                                                |
| `email`   | `host`, `from`, `to`; optional `security`, `port`, `userEnv`, `passwordEnv`, `intervalMinutes` |
| `desktop` | none                                                                                           |

`name` tells two channels of one notifier apart and defaults to the notifier id. The daemon refuses
to start when a channel names a notifier no plugin registers. Other notifiers are plugins
([writing plugins](plugins.md)).

### Email

`email` sends plain text over SMTP. `security` is `starttls` (port 587, the default), which refuses a
server that does not offer STARTTLS, or `tls` (port 465); certificates are verified and there is no
unencrypted mode. Credentials never go in the config: `userEnv` and `passwordEnv` name the
environment variables the daemon reads them from, and a channel with `user` or `password` is
refused. Leave both out for a relay that needs no login.

A channel sends at most one email per `intervalMinutes` (15 by default). Items that come in between
wait and go out together in one email, so a busy pass does not flood your inbox.

### Desktop

`desktop` shows a toast on the machine the daemon runs on: `notify-send` on Linux (libnotify),
`osascript` on macOS, and a PowerShell toast on Windows. Under WSL it shows a Windows toast through
`powershell.exe`, and uses `notify-send` when `powershell.exe` is not reachable.

## Secrets stay out of logs

URLs and secrets are never logged: notifiers fail with a status only, and the daemon masks every
configured string in an error before it is logged or recorded. With `--dry-run` the daemon logs what
it would send, and sends and records nothing.

## Not a forge write

Notifications do not go through tolva's writer, so the `tolva:hold` switch and the write rate
limits do not apply to them. Each send is recorded in the run log as a `notification` event.
