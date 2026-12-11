# RIAINTRA — Development to-do list

Last reviewed: 2026-12-10 (New York time)

## Release baseline

- [x] PR #200: desktop and mobile employee access redesign; separate verification and account assistance; optional 30-day device trust; shared-device sign-in; preserve SK-ID, RBAC, approved return routes and universal receiver. Merged into main; Wix publication reported by the owner.
- [ ] PR #201: challenge isolation, original trust-choice binding, secure resend and countdown. Source committed and pushed; CI passed (599/599 tests, website compilation successful). PR open as of this review. Merge and publish together: `src/pages/RIAINTRA.rc14z.js`, `src/backend/SKANDI_CORE/staffOtp.js`, `src/backend/SKANDI_CORE/staffOtp.web.js`. Existing receiver remains unchanged.
- [ ] Verify actual Wix login on desktop and mobile, OTP delivery, resend/cooldown, expiry, failed-attempt limit, trusted and shared-device sign-in, password reset, deep-link return, inactivity and logout on leaving RIAINTRA. Existing v2 challenges must restart after phase 2 publication.

## P0 — Authentication and authorization integrity

- [ ] Establish a verified session-bound staff authentication factor at the canonical backend authorization boundary; alternate Wix member sign-in must not bypass staff MFA. Audit every privileged staff backend entry point and preserve Club/staff separation and RBAC. Fail closed.
- [ ] Implement authoritative server-side inactivity enforcement (existing 30-minute inactivity policy) and session revocation. Do not rely solely on the browser activity marker.
- [ ] Implement transactionally enforced initial verification issuance limits and appropriate account/device/IP abuse controls; phase 2 initial issuance limit is best-effort only (five challenges per 15 minutes). Preserve atomic per-challenge resend limits and attempt consumption.
- [ ] Verify production email automation and authorization behavior end to end without exposing secrets or weakening access controls.

## P1 — Employee Security Center (next planned feature)

Place within staff MyProfile in RIAINTRA/SuccessFactors, not the public SKANDI Club profile. Reuse canonical staff services and existing navigation; do not introduce a duplicate identity store.

- [ ] Trusted devices: device description, last used, trust creation, expiry, current device where reliably identifiable, revoke individual or all devices; enforce ownership server-side and audit revocation.
- [ ] Active sessions: list only verified sessions, identify current session when supported, terminate individual or other sessions; do not claim revocation until server-side enforcement is implemented.
- [ ] Recent sign-in history: employee's own successful/failed sign-ins, verification and trust events, timestamps, safe device information; no secret/token/code disclosure. Verify data retention and authorized access.
- [ ] Password and verification-method management; route to approved recovery flows.
- [ ] Security notifications for meaningful events (new device, credential change, revocation); use established communication systems and safe generic messaging.
- [ ] Inactivity expiry warning with accessible countdown, explicit continue or sign out; no automatic activity renewal; preserve validated return path.

## P2 — Stronger authentication and account recovery

- [ ] Evaluate and implement supported passkeys (WebAuthn) with verified relying-party domain, enrollment, assertion validation, recovery and revocation. Face ID/Touch ID only through supported platform passkeys; never collect biometrics.
- [ ] Authenticator application enrollment and verification, recovery codes and safe recovery/re-enrollment. Do not present unavailable methods as functional.
- [ ] Privileged role step-up authentication for sensitive actions.
- [ ] Dedicated IT service desk and branded account recovery for forgotten SK-ID, inaccessible registered email, locked account, first-time access, lost device and expired reset links; prevent account enumeration.
- [ ] Authorized IT/HR security administration with least privilege and audited actions.

## P3 — Experience and operational visibility

- [ ] Multilingual login and verification experience using established master language configuration, including error/recovery messages and accessible labels.
- [ ] Live service status integration backed by verified operational signals; show unknown/unavailable when status cannot be confirmed.
- [ ] Validate desktop/mobile accessibility, keyboard navigation, focus, reduced motion, screen-reader announcements and safe-area behavior.

## Delivery and acceptance

- [ ] Inspect latest main, relevant source, HTML_REF, controller, backend and deployment configuration before each implementation.
- [ ] Use current builder and test suite; add regression tests for changed behavior, permissions, concurrency and failure cases.
- [ ] Commit/push through existing branch/PR workflow; keep this checklist and relevant page INFO/LOG current. Mark an item complete only with evidence; distinguish source/CI from production verification.
- [ ] Keep Wix publication with the owner unless explicitly authorized; no live schema/data/permission changes without approval.
- [ ] Provide only necessary Wix runtime files and destinations when manual installation is required; retain the existing universal receiver unless integration changes require it.

## References

- [Phase 1 — PR #200](https://github.com/skanditravels/SKANDI-TRAVELS/pull/200)
- [Phase 2 — PR #201](https://github.com/skanditravels/SKANDI-TRAVELS/pull/201)
- [Phase 2 CI](https://github.com/skanditravels/SKANDI-TRAVELS/actions/runs/48715888753)
- [Active login implementation and rollout notes](../riaintra-embeds/riaintra/README.md)
- [Login INFO / LOG](../riaintra-embeds/riaintra/references/riaintra-riaintra-login-md/README.md)
