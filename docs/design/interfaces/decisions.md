# Decisions

Some questions tolva must not answer itself: whether a change that needs a decision may land, whether
a learned suppression is right, which approach a spec takes. Every such question is a **decision**,
and every decision works the same way, wherever it is asked and however a person answers it.
[Verdict](verdicts.md) overrides, decision issues, and Build approvals are kinds of decision, not
separate mechanisms.

```
code asks ──► decision ──► people answer ──► code resolves ──► chosen option ──► reconcile acts
 (a finding,    question,      /tolva <verb>     authority, version,   or the default
  a breach,     options,       in a comment      first valid answer    after the deadline
  a spec)       default
```

## Decision

What tolva asks. Built entirely by code, never by a model; a model can only propose one through a
`decision` [intent](agent-contract.md#intents), which code may drop.

| Field      | Example                                  | Notes                                                                         |
| ---------- | ---------------------------------------- | ----------------------------------------------------------------------------- |
| `id`       | `9f2c…`                                  | Fingerprint of the topic and the subject; stable, so asking twice is a no-op  |
| `topic`    | `verdict`                                | The kind of decision (below); fixes the options and who may answer            |
| `subject`  | `{ kind: pull, number: 154 }`            | A pull request, an issue, a spec, an indicator (`id`), or the repository      |
| `version`  | `c3f8bb0…`                               | What the answer is bound to: a head SHA, a spec revision, or none             |
| `question` | `Accept 2,428 changed lines over 1,000?` | One line for people, rendered by code                                         |
| `options`  | `accept`, `reject`                       | Verbs a person can answer with, each with what tolva then does                |
| `default`  | `wait`                                   | What tolva does when nobody answers, and after how long                       |
| `where`    | the pull request                         | Where it is asked: the subject's pull request, a decision or discussion issue |

### Topics

| Topic         | Asked on                                         | Version         | Options                                      | Default                |
| ------------- | ------------------------------------------------ | --------------- | -------------------------------------------- | ---------------------- |
| `verdict`     | A pull request with `decide` or `block` findings | Head SHA        | `accept [fingerprint]`, `reject [reason]`    | `wait`                 |
| `suppression` | A decision issue                                 | Proposal digest | `accept`, `reject`                           | `reject` after 14 days |
| `breach`      | A decision issue                                 | Indicator value | `accept` (raise tolerance), `hold`, `wait`   | `wait`                 |
| `idea`        | The idea's issue                                 | none            | `discuss`, `park`, `drop`                    | `wait`                 |
| `spec`        | The discussion issue                             | Spec revision   | `approve`, `choose <option>`, `park`, `drop` | `wait`                 |
| `work-type`   | A planned issue or a pull request                | none            | `type <work-type>`                           | `wait`                 |
| `tradeoff`    | A pull request whose trade-off is unsettled      | Head SHA        | `accept [fingerprint]`, `reject [reason]`    | `wait`                 |
| `release`     | A release candidate                              | Head SHA        | `accept [fingerprint]`, `reject [reason]`    | `wait`                 |

A topic is registered in code with its options, the effect of each, and its default. A plugin adds
topics through `topics:` ([providers](providers.md#topic)), named `<plugin>:<topic>` so they never
shadow a built-in one; `stage:decide`, `repo:decisions`, and the daemon's deadlines resolve them like
the built-in topics. A plugin asks decisions through `asks:` ([asker](providers.md#asker)), of its own
topics or built-in ones, and may give the effect of an option as writes. The verdict on a pull
request is always the built-in `verdict` topic. Repository policy may change a default and its
deadline, never who may answer.

`idea` is asked in the triage
comment [`repo:triage`](cli/repo.md#repotriage) leaves on the idea's issue, which carries no
fingerprint: a `tolva:idea` issue with a triage label and without `tolva:discussing` asks it.
`repo:triage` applies its answers (`discuss` labels the issue `tolva:discussing`, `park` labels it
`tolva:parked` and leaves it open, `drop` closes it), and `tolva decide <issue> <verb>` answers it.
`spec` is asked in every Build round comment [`stage:build`](cli/stage.md#stagebuild-idea-alias-build)
leaves on an idea in discussion, once it has taken a round (the body's running summary records the
round and, with a draft, the spec revision the decision is bound to); its answers count once written
after tolva's latest comment there. `stage:build` applies them before taking a round: `drop` closes
the idea, `park` swaps `tolva:discussing` for `tolva:parked` (so the `idea` decision is asked again
and `/tolva discuss` resumes it), and `approve`, only while a draft exists, labels the idea
`tolva:spec-approved` and records the approval; later runs turn the approved spec into `goal`
features and then planned issues ([discussion](../structure/issues.md#discussion)). `choose <option>` (`1a`, `2b`: an option of a question in the
last round) ends nothing: it is input to the next round, like a reply in free form. When several
answers count, `drop` wins over `park`, and `park` over `approve`.

`work-type` records how [classification](../work/classification.md) typed a planned issue or a
[pull request](../work/classification.md#pull-requests). It is never asked and never blocks: the
classification applies until someone answers. Anyone with write access answers it with
`/tolva type <work-type>`, at any time, since it has no version; the latest answer naming a known
work type wins over every rule, and an answer naming another one is ignored.

| Subject       | Known work types                         | Effect of an answer                                                                                       |
| ------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Planned issue | Those with a recipe Build can run        | The type of its next implementation; once its pull request is open, the type it was implemented as stays  |
| Pull request  | Every registered work type with a recipe | The settings (`recipes.<workType>`) of the next `stage:verify` and `stage:review` runs, whatever the head |

The Verify and Review reports say the type and how to change it. A `/tolva type` comment on a pull
request is not a verdict answer, so the Verify report does not list it among the answers that did
not count.

`tradeoff` is asked by `stage:verify` in place of the `verdict` question when the pull request's
[trade-off](../stages/verify/tradeoff.md) is neutral and a trade-off finding no offsetting rule
settled still blocks or needs a decision. It takes the verdict's verbs and is answered by the same
comments: an answer is an override of the verdict, and the verdict's resolution is recorded for the
`tradeoff` decision too, so one comment settles both.

`release` is asked by `stage:verify` on every [release candidate](../stages/release.md#approval),
in place of the `verdict` question: the candidate always carries a `release/approval` finding, so
its verdict needs a decision until the owner accepts it. Like `tradeoff`, it takes the verdict's
verbs and is answered by the same comments, and the verdict's resolution is recorded for it too.
Once accepted, Land merges the candidate and `stage:release` tags it; tolva's own comments never
count, so tolva never approves its own release.

## Answer

A person answers with a command on its own line in a comment where the decision was asked:

```
/tolva <verb> [argument] [reason…]
```

`/tolva accept 9f2c…`, `/tolva reject the budget is wrong for this change`, `/tolva choose b`. The
first word after the verb is the argument when the option takes one; the rest is the reason, kept
with the answer. One parser reads every command; an unknown verb or one that is not an option of an
open decision is ignored, and the next report says which verbs the open decisions take.

An answer counts only when all of these hold:

| Rule      | Check                                                                                   |
| --------- | --------------------------------------------------------------------------------------- |
| Authority | The author has write access to the repository (`spec` and `idea`: the owners in policy) |
| Not tolva | The comment carries none of tolva's markers ([issues](../structure/issues.md#rules))    |
| Current   | Written after the version it answers existed (for a head: after its committer date)     |
| Open      | The decision is still asked: its version is current and it has not been answered        |

No configuration names owners, so a topic answered by `owners` (`idea`, `spec`) takes everyone with
write access. An `idea` has no version; its answers count once written after tolva's latest comment on the
issue (the triage comment, or the one saying which answer it applied).

Valid answers on one version add up: `accept` answers for different fingerprints each count. Any
valid `reject` on the version wins over every `accept`, because stopping is always safe; withdrawing
it takes a new version or deleting the comment. Once tolva has acted on a decision (merged, closed
the issue), later answers are recorded but change nothing.

### Channels

The forge is the source of truth for answers, so a lost run log or a second machine never loses
one. Answers from other places become comments:

| Channel        | How it reaches the forge                                             |
| -------------- | -------------------------------------------------------------------- |
| Comment        | Directly                                                             |
| `tolva decide` | Posts the command as a comment with the owner's own credentials      |
| Web UI         | Same as `tolva decide` (`POST /api/stage:decide` of `operate:serve`) |

Comments written with tolva's App identity never count as answers, so a channel must post as the
person, not as tolva: `tolva decide` ([`stage:decide`](cli/stage.md)) uses the forge's person
credential and refuses when only the App is configured.

### Notifications

Answers come back through the forge, but the question can also go out to the owner where they look.
After every pass, `operate:daemon` reads the run log and tells the owner's channels about each new
thing that waits for a person:

| Reason       | Read from                                                               | Key (one notification per)          |
| ------------ | ----------------------------------------------------------------------- | ----------------------------------- |
| `decision`   | `decision/asked`: a verdict that needs a decision, a decision issue     | decision id and version             |
| `escalation` | an applied `label` write adding `tolva:needs-human` (Land, Revise)      | subject and head                    |
| `learn`      | an applied `pull-open` write of `stage:learn` (a suppression to review) | pull request                        |
| `budget`     | `work/limited` because a daily budget is spent                          | UTC day and scope (machine or repo) |
| `daemon`     | `daemon/exit` with reason `error` or `crashed` (the daemon died)        | that daemon's pid and exit time     |

A decision resolved after it was asked is not sent. Each send is recorded as a `notification` event
per item and channel ([run log](../structure/run-log.md#kinds)), which is what dedupes: an item goes
to a channel once, a failed send is retried on later passes up to three times, and items older than
seven days are never sent. A notification is a message to the owner, never a forge write and never an
answer: it carries the question and where to answer, and the owner still answers by comment or
`tolva decide`. It does not go through the [writer](../structure/writes.md#notifications), so the
hold and the write limits do not apply, and `--dry-run` logs it without sending or recording.

Channels and when they fire are set only in the owner config; a repository's `.tolva/config.yml`
rejects `notifications`, so a pull request cannot redirect the owner's messages or read the secrets.

```yaml
# ~/.config/tolva/config.yml
notifications:
  channels:
    - { notifier: webhook, url: https://hooks.example/tolva, secret: … } # HMAC-SHA256 signed JSON
    - { notifier: slack, name: team, url: https://hooks.slack.com/services/… }
    - notifier: email # SMTP; credentials from the environment variables named here
      host: smtp.example.com
      from: tolva@example.com
      to: [owner@example.com]
      userEnv: TOLVA_SMTP_USER
      passwordEnv: TOLVA_SMTP_PASSWORD
    - { notifier: desktop } # a toast on the machine the daemon runs on
  digest: daily # one message a day with every pending item; one per item when omitted
  at: '09:00' # when the digest goes out, local time
  quiet: { from: '22:00', to: '07:00' } # nothing is sent between these; it waits until after
  timeZone: Asia/Tokyo # for `at` and `quiet`; the machine's when omitted
```

Each channel names a registered [notifier](providers.md#notifier) and gives it its own settings;
`name` tells two channels of one notifier apart and defaults to the notifier id. The daemon refuses
to start on an unknown notifier. URLs and secrets are never logged: notifiers fail with a status
only, and the daemon masks every configured string in an error before it is logged or recorded.

A notifier can pace its channels: `email` sends at most one message per `intervalMinutes` (15 by
default), so items that come within that time wait and go out together in one message. The pacing
is read from the run log like the digest, so it holds across restarts; a failed send does not
count. With `digest: daily` the day's one message wins.

`email` speaks SMTP itself over `node:tls`: `security: starttls` (port 587, the default) upgrades a
plain connection and refuses a server that offers no STARTTLS, `security: tls` (port 465) connects
over TLS; certificates are verified and there is no plain-text mode, so credentials only ever cross
TLS. The user name and password come from the environment variables `userEnv` and `passwordEnv`
name; a channel with `user` or `password` in the config is refused, and SMTP errors carry the step
and reply code only. `desktop` shows a toast with `notify-send` on Linux, `osascript` on macOS, and
a PowerShell toast on Windows; under WSL it shows a Windows toast through `powershell.exe` and falls
back to `notify-send` when that is missing. The text is passed as arguments (base64 for PowerShell),
never through a shell.

## Resolution

A pure function turns a decision, the comments on its subject, the writers, and `now` into one of:

| State        | Means                                        | What reconcile does                                |
| ------------ | -------------------------------------------- | -------------------------------------------------- |
| `open`       | No valid answer, deadline not reached        | Waits; Land shows "needs a decision"               |
| `answered`   | A valid answer chose an option               | Applies the option's effect                        |
| `defaulted`  | The deadline passed with no answer           | Applies the default and says so where it was asked |
| `superseded` | The version moved (a push, a new spec draft) | Drops it; the next pass asks again if still needed |

Resolution runs inside the [reconcile](../structure/reconcile.md) snapshot: answers are facts read from the forge,
and the decided option is an input to `decide`, like a verdict.

## Asking

- **One open decision per topic and subject.** The id makes asking idempotent; a pass that would ask
  again updates the existing question instead.
- **Questions stay where the work is.** A decision about a pull request is asked in its verify report
  and summary comment; an issue is opened only when no pull request fits ([issues](../structure/issues.md#decision)).
- **Quiet by default.** At most one new decision issue per repository per day, and none while one is
  open for the same subject.
- **The default is always stated.** Every question says what tolva will do without an answer, and
  when.
- **Plugins ask through code too.** An [asker](providers.md#asker) returns plain decisions (subject,
  version, title, question, facts) from the measured default branch; `repo:decisions` asks them after
  the breach decisions under the same rules, renders the options and the default from the topic,
  and, once an option applies, hands it to the asker's `apply`, whose writes go through the writer
  before the issue closes. An asker without `apply`, or one returning nothing, records the answer
  only.

## Recording

Asking, every answer (valid or not, with the reason it was ignored), and the resolution go to the run
log with the decision id. Answers per topic, origin, and module are the evidence for tuning
[verdict](verdicts.md) rules and for raising [trust levels](../overview/concepts.md#trust-level): a kind of
change that people always accept is a candidate for `inform`.
