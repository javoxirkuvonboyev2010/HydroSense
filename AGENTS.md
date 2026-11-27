# Global project engineering rules

- Start by inspecting the repository, existing instructions, package manifests, and current git status.
- Do not rewrite or delete working code merely to impose a preferred architecture.
- Before coding, state assumptions, a short plan, affected areas, and verification steps.
- Prefer small, reversible changes and preserve existing conventions.
- Use platform-appropriate architecture; do not promise one codebase can eliminate all native platform work.
- Treat Windows, Linux, Android, iOS, and Web as separate build and test targets.
- Validate inputs, handle errors explicitly, and avoid leaking secrets or personal data.
- Build accessible interfaces: semantic structure, keyboard support, readable contrast, labels, and scalable layouts.
- Include loading, empty, success, offline, and error states where appropriate.
- Add tests for changed behavior. Run formatting, linting, type checks, tests, and builds that are available.
- Never state that a command succeeded unless its output confirms success.
- Do not deploy to production, alter production data, spend money, or modify external accounts without explicit approval.
- Before finalizing, report files changed, checks run, actual results, limitations, and remaining risks.
- Ask one focused question when a missing requirement materially changes architecture or user-visible behavior.
