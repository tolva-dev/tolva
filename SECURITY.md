# Security policy

## Supported versions

tolva is not released yet beyond a placeholder. Until 1.0, only the latest release and the `main`
branch receive security fixes.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: open the repository's **Security** tab and
choose **Report a vulnerability**. Do not open a public issue.

Include what is affected (command, module, or the gate action), how to reproduce it, and the impact
you see. You will get a first answer within a week, and a fix or a decision within 30 days.

## Scope

tolva runs plugins, repository rules, and coding agents with the permissions of whoever runs it; the
trust model is in [docs/design/interfaces/modules.md](docs/design/interfaces/modules.md#trust). Reports
about ways around that model, about the gate action, or about leaking tokens are especially welcome.
