# riaintra

## 2026-12-10 — Verification hardening (phase 2, source only)

- OTP verification now requires the exact database challenge UUID and the original random device token. The backend-only v3 digest envelope binds the device, original trust choice, issue time and resend counter. Wrong-device requests do not consume another challenge's attempts. Distinct device challenges no longer invalidate one another.
- Dedicated resend rotates the existing challenge atomically, retaining the five-attempt budget, with 60-second cooldown, maximum two resends, five-minute code validity and 15-minute maximum challenge lifetime. Resend and verification compare the same previous envelope and attempt count. Reauthentication issuance has a best-effort five-challenge/15-minute ceiling; a globally atomic account/IP limiter remains outstanding. No password is retained in the browser for resend.
- Existing live schema was inspected read-only: challenge ID is UUID, code is text, expiry and creation are timestamptz, attempts integer. No schema or data mutations were made. The v3 envelope uses the existing code column and canonical Supabase transport.
- Publish `staffOtp.js`, `staffOtp.web.js`, and `RIAINTRA.rc14z.js` together; the updated compiled embed detects the new resend capability. In-flight v2 challenges must restart sign-in after the update. No receiver change. Live email delivery and Wix auth are still unverified by this change. Portal-wide session-bound MFA, authenticator apps, passkeys, server inactivity enforcement and employee security center remain separate work.
- The prior phase (#200) is merged and the user reports Wix publication.

## 2026-12-10 — Employee Access Portal (source upgrade, pending deployment)

- Active triplet redesigned as a responsive enterprise sign-in, dedicated verification and account-assistance interface. Retains master branding, receiver, component identity and correlated bridge. Login waits for the parent readiness notice; failures and stalled requests are recoverable without retrying an in-flight authentication. OTP supports native autofill. Existing recovery still uses Wix password reset; support routes remain the existing approved destinations. Requesting a new code requires re-entering the password; it is not a dedicated resend service.
- The controller advertises `deviceTrustChoice` in its ready notice and holds a transient challenge token and opt-in choice until verification. Shared-device default removes the local trust token and uses a fresh token; backend bypasses existing trust and does not create a trusted-device record unless explicitly requested. Existing trust records are not revoked by clearing the browser token. A new token is persisted only after authorized sign-in. Existing five-minute validity and five-attempt consumption remain unchanged.
- New UI detects an older Wix controller and displays an honest compatibility warning instead of offering unsupported device choice. Publish the updated `RIAINTRA.rc14z.js` and `staffOtp.js` together with the compiled login. No receiver replacement if already installed. The route, RBAC, inactivity marker and logout-on-exit remain unchanged.
- Remaining security work: email factor is not phishing-resistant; alternate Wix sessions are not bound to a verified factor at the server-side staff boundary. A production-safe solution requires a verified session-bound identity-provider design and audit of every privileged backend entry point. The existing five-attempt implementation can also be exhausted by a different device token; robust challenge targeting and server-side resend throttling require separate security work. No claim of portal-wide MFA or server-enforced idle timeout. Passkeys, authenticator enrollment, device/session revocation UI, dedicated IT desk, status feed, multilingual interface, and employee security center are not implemented by this change. Do not present unsupported controls.
- Verification: run the canonical PR workflow (route inventory, Node regression tests and website compiler); after source publication test actual Wix desktop and phone rendering, trusted and untrusted login, OTP mail delivery, password recovery, return path, timeout and logout. No live changes or Supabase schema changes in this branch.

## 2026-11-30 — Continue to the requested staff page

A Wix member prompt for Success Factors or a descendant hands off to the existing RIAINTRA SK-ID form before initializing Club sign-in. The staff sign-in controller resumes the validated Success Factors URL after the existing device verification and staff-session checks. A direct visit to the login page keeps its default Success Factors destination. The Wix page permissions and server-side staff authorization still govern access to the requested page.

## 2026-11-12 — Publication

PR #100 was merged and Wix Studio reported that the site was published. A signed-out live visit to `/riaintra` displayed the RIAINTRA login. A real verification email, authenticated session and the alternate Wix sign-in paths have not been tested; the portal-wide MFA limitation below remains open.

## 2026-11-12 — Verification flow repair

The RIAINTRA code uses the configured, active Wix custom trigger with its existing email, contact and code fields. `staffOtp.web.js` exposes the web methods and `staffOtp.js` owns their backend implementation. Calls use the canonical Supabase transport and the existing `staff_login_otps` and `staff_trusted_devices` tables. Device tokens and codes use cryptographic randomness; codes are stored as device-bound digests and consumed with a conditional, attempt-limited update. Staff identity and Wix member/contact links are rechecked before issuing a session. The old public `loginStaffWithSkId` export returns an explicit instruction to use the current login page instead of issuing a password-only token; older callers must migrate to the current device-verification methods. Existing unversioned device tokens are replaced, so those devices require verification again. No Supabase schema or permission changes are part of this repair.

The trigger acceptance is not proof of email delivery. The present Wix web-method context does not establish a trustworthy client IP, so the automation receives `Unavailable` / `Unknown Location` rather than fabricated telemetry. Wix member sessions created through other sign-in paths are still authorized by the existing staff-session boundary without a verified, session-bound device factor; this change does not claim portal-wide MFA enforcement. Test live authentication, email delivery and session behavior after publication.

## 2026-11-12 — Supplied sign-in and verification interface (prepared)

The active source incorporates the supplied employee sign-in labels and one-time-code interaction, preserving the existing component IDs, receiver, master branding and message contracts. A duplicated touch listener in the supplied script was removed because it prevented parsing. The page controller keeps an authorized session on the login form when `/riaintra` is opened; successful sign-in still navigates to the existing staff workspace. This is not a deployed or end-to-end verified authentication change.

**Historical findings at preparation:** The then-current OTP code used an incompatible `restRequest` signature, lacked allowlist entries and a trigger ID, and exposed a password-only web method; challenge generation and consumption also needed repair. The later entry above records the source changes and remaining authorization limitation. The prepared version had not been deployed or tested end to end.


## 2026-11-11 — Login source syntax restoration

Restored the existing [0, 150, 350, 700, 1200] ms authorization retry sequence after a recent controller edit left its array empty syntactically. This restores source parsing and prevents the builder from marking the login route blocked. Separately, the current controller contains a device-verification flow while the active login embed has no STAFF_OTP_VERIFY interface; full device-verification integration and deployed Wix behavior are not verified. No Wix login controller was published by this source repair.


## Reference documents

- [HTML_REF/riaintra/RIAINTRA Login.md](references/riaintra-riaintra-login-md/README.md)

The active login is built from `riaintra.html`, `riaintra.css`, and `riaintra.js`. The reference document preserves its earlier standalone HTML as historical context. The current receiver and Wix staff-auth controller remain in use.

## Mobile

- 2026-11-09 — Compact phone sign-in spacing builds from the active source triplet. The existing receiver and staff-auth/session chain are unchanged. Home-screen guidance is a browser shortcut, not a native app or offline mode.
