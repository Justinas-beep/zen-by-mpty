# Zen by MPTY Release Checklist

Complete this checklist against the exact commit and ZIP intended for release. Any unchecked pre-publication requirement means **BLOCK RELEASE**. Actual public availability, linked-download verification and post-release observations are separate closure requirements: leave them open until an authorized publication, and do not claim release closure without their evidence.

## Source and scope

- [ ] The working tree is clean and the pre-release candidate is checked out on `develop`; `main` remains the stable/released branch.
- [ ] The diff contains only approved Zen changes.
- [ ] Plugin header, internal version, package version, `readme.txt`, changelog, tag, and artifact filename agree.
- [ ] Declared PHP and WordPress compatibility remains accurate.
- [ ] The existing release receipt assesses all website surfaces in [RELEASE-PROCESS.md#website-synchronization](RELEASE-PROCESS.md#website-synchronization), records required changes or evidenced no-change/not-applicable findings, and covers first-launch readiness when applicable.
- [ ] The highest change-risk classification and affected trust boundaries are recorded.
- [ ] Classifier, selectors, ancestor suppression, restoration, or observer changes received HIGH-risk review when present.

## Automated gates

- [ ] Development dependencies install from committed lock files without unexpected changes.
- [ ] `composer check` passes: PHP syntax, PHPStan, PHPCS/WPCS, PHPUnit, and JavaScript tests.
- [ ] SHOULD HIDE, MUST KEEP, and AMBIGUOUS KEEP fixture counts are recorded; all false-positive regressions pass.
- [ ] WordPress Plugin Check passes against the exact production artifact; justified warnings are recorded.
- [ ] Required CI checks are green with least-privilege permissions and pinned actions where practical.

## Product and manual QA

Use the Git-linked site for development checks and protected Hostinger staging for release acceptance. Run the environment preflight in [AGENTS.md](AGENTS.md) before browser automation or site operations.

- [ ] Record the commit, ZIP hash and installed files. Both disposable compatibility jobs must start without Zen, install the validated ZIP inactive, verify clean activation and defaults on a fresh request, preserve settings across reactivation and remove them on uninstall. Zen uses one option and has no custom tables or scheduled jobs.
- [ ] On a disposable site, start from the supported prior ZIP with filtering disabled. Replace it with the candidate while active. Reopen Settings > Zen by MPTY and verify the saved state and its effect on a promotion and an error. Record prior and new hashes separately from first installation.
- [ ] Through the same menu, reject a save with an invalid nonce and confirm nothing changed. Retry with a valid form, leave and return. Confirm filtering resumes and the error remains visible.
- [ ] Zen QA and an independent reviewer check installed copies against the escaped baseline and the correction. Replace a suppressed synthetic promotion using both `cloneNode(true)` and `innerHTML` with a payment failure marked as an alert. Check visibility by the first rendered frame and through three Pause/Resume cycles. Preserve the original display and ARIA state and keep owner-hidden content hidden. Record the browser results separately from the DOM tests.
- [ ] Zen defaults to conservative suppression and uncertain content remains visible.
- [ ] Pause restores no-display, block, flex, grid, and `!important` inline display states exactly across repeated cycles.
- [ ] Dynamically inserted notices are handled correctly without observer loops.
- [ ] Representative core, plugin, WooCommerce, page-builder, dashboard, list-table, editor, and settings pages remain functional.
- [ ] A functional panel containing Upgrade/Pro/Premium is not hidden; a true promotional card is hidden.
- [ ] Large/dynamic admin pages show no material interaction or rendering regression.
- [ ] The MPTY tools section appears only on Zen's settings page, reports local installed state, and performs no remote request or automatic action.
- [ ] Keyboard operation, labels, focus, control state, status announcements, escaping, and translated strings are reviewed.

### Manual browser matrix - human verification required

Leave every row pending until a human performs it in the stated environment. For each row verify: obvious promotions hide; operational notices remain; functional panels remain; Pause restores correctly; layout remains intact; Zen causes no console errors or obvious sluggishness.

| Admin environment | Promotion/operational behavior | Functional/layout safety | Pause/Resume | Console/performance |
|---|---|---|---|---|
| Standard Dashboard | [ ] Pending | [ ] Pending | [ ] Pending | [ ] Pending |
| Plugins | [ ] Pending | [ ] Pending | [ ] Pending | [ ] Pending |
| Themes | [ ] Pending | [ ] Pending | [ ] Pending | [ ] Pending |
| Posts and Pages | [ ] Pending | [ ] Pending | [ ] Pending | [ ] Pending |
| WordPress and plugin Settings | [ ] Pending | [ ] Pending | [ ] Pending | [ ] Pending |
| Plugin settings page containing notices | [ ] Pending | [ ] Pending | [ ] Pending | [ ] Pending |
| WooCommerce-style dynamic page, when available | [ ] Pending | [ ] Pending | [ ] Pending | [ ] Pending |
| Large or highly dynamic DOM page | [ ] Pending | [ ] Pending | [ ] Pending | [ ] Pending |
| Narrow viewport | [ ] Pending | [ ] Pending | [ ] Pending | [ ] Pending |
| Keyboard-only navigation | [ ] Pending | [ ] Pending | [ ] Pending | [ ] Pending |

## Data, privacy, and compatibility

- [ ] Options, migration markers, session storage, network requests, and all other data flows are documented and accurate.
- [ ] Capability/nonce, validation, sanitization, and escaping boundaries are reviewed.
- [ ] No telemetry, tracking parameter, remote classifier, downloaded code, secret, or unnecessary remote dependency was added.
- [ ] Site-scoped and multisite/network-activation behavior is documented and tested or explicitly limited.
- [ ] Migration, uninstall, and downgrade behavior is reviewed against supported prior versions.
- [ ] PHP 7.4 and WordPress 6.4 minimum compatibility receive executable evidence; current supported WordPress is smoke-tested.

## WordPress.org distribution compliance

- [ ] The exact proposed ZIP is identified by distribution channel, commit, production manifest, filename, SHA-256, reviewer, review date, and the current official WordPress.org guidance used.
- [ ] A named reviewer explicitly approves WordPress.org compliance for that exact ZIP. This approval is separate from Plugin Check, green CI, and general release qualification.
- [ ] Zen is complete and operational as a standalone Free plugin; no bundled behavior is locked by payment, license, trial, quota, usage limit, or remote entitlement.
- [ ] Every distributed file and asset is GPL-compatible, its provenance is known, and all required copyright, license, and attribution notices are present.
- [ ] Distributed source is human-readable. Any generated, minified, or bundled material has matching public source and reproducible build instructions disclosed in the readme.
- [ ] WordPress-provided libraries and components are reused where appropriate; bundled dependencies are necessary, maintained, securely versioned, license-compatible, and reviewed with their transitive production footprint.
- [ ] External calls, collected or transmitted data, consent, privacy disclosures, public credits, and attribution links are necessary, accurate, and permitted. No executable code is delivered remotely and no prohibited custom updater is present.
- [ ] Plugin name, slug, author identity, trademarks, third-party names, screenshots, and public claims are authorized and accurate.
- [ ] A code release increments the version and changelog. Plugin header, runtime version, package metadata where applicable, `readme.txt` Stable Tag/changelog, SVN tag, ZIP filename, and release metadata agree; any readme-only update is clearly distinguished.
- [ ] WordPress.org contributor identities and slug access are current, authorized, and limited to maintainers who need them.
- [ ] The SVN release places plugin files directly in `trunk/` and the matching `tags/X.Y.Z/`, not inside a ZIP or an extra `zen-by-mpty/` directory; development-only files remain excluded.
- [ ] Maintainer email and WordPress.org review correspondence are actively monitored; maintainers use individual accounts with 2FA and do not share WordPress.org or SVN credentials.
- [ ] WordPress.org release confirmation is completed when that directory feature is enabled, and the published listing, files, Stable Tag, and version are checked afterward.
- [ ] If future commercial behavior or a substantive external service is proposed, its pre-implementation distribution review is approved before code is added. This item does not create a Free/Pro architecture for current Zen.

## Production artifact

- [ ] The authoritative production manifest is exact and validation rejects missing or unexpected files.
- [ ] A fresh ZIP is built automatically from the approved release commit.
- [ ] The ZIP has one `zen-by-mpty` top-level directory and installs/activates cleanly.
- [ ] Tests, docs not intended for users, tooling, `vendor`, `node_modules`, caches, logs, local configuration, credentials, editor files, `.git`, and `.github` are absent.
- [ ] The ZIP checksum is recorded and the unpacked ZIP exactly matches the artifact that passed validation and Plugin Check.
- [ ] License, readme, changelog, privacy wording, source/build information, and WordPress.org requirements are current.

## Publish and final review

- [ ] The validated `develop` candidate is promoted to `main` only through the separately controlled repository process after every required gate passes.
- [ ] Release notes accurately describe user-visible classifier and compatibility changes without overstating safety guarantees.
- [ ] The approved tag/release assets match the validated commit and checksum.
- [ ] Public version and download claims identify an approved, actually customer-available release/channel, not an unpublished development candidate. The actual website-linked ZIP, version/compatibility and package integrity are verified; a channel-repacked ZIP has its own hash and demonstrated payload equivalence.
- [ ] The Website owner confirms applicable rendered presentation, links, screenshots, guides and release notes; the existing receipt contains synchronization-check evidence and specific reasons for each no-change finding. Existing evidence reporting preserves the handoff and observations.
- [ ] Critical distribution discrepancies remain open until resolved. Any cosmetic deferral has an owner and due date and does not delay an urgent security fix through an authorized safe channel.
- [ ] A post-release smoke test is recorded.
- [ ] Unresolved risks have severity, mitigation, owner, and follow-up.
- [ ] The exact publication baseline is unambiguous. The tagged 0.6.1 artifact and any newer local UI work are not mixed; retained newer work is separately versioned and qualified as a later candidate.

Final verdict (select one):

- [ ] **PASS**
- [ ] **PASS WITH RECOMMENDATIONS**
- [ ] **BLOCK RELEASE**

Version/tag: ____________________  Commit: ____________________

Reviewer/date: ____________________

Evidence and open risks: ________________________________________________
