# Changelog

All notable changes to AgentScore will be documented in this file.

Up to 2.1.0 the format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
After it, entries are per etap (see below).

## Etaps (since February 2026)

Since version 2.1.0 the work has been merged in stages ("etap"), not in numbered releases: no
version tag was cut, and `package.json` says `0.1.0`. One entry per merged etap, newest first,
in the words of the merged pull request titles. Dates are merge dates.

### Etap 12: one number (2026-12-10)
- Etap 12: one number (people are the score, backing in two lines, one product) (#49)
- Etap 12b: phone polish (no floating button, footer above the nav, one-word tabs) (#50)
- Etap 12c: loose ends (license field, the Cursor sentence, the owner's setup page, the backlog) (#52, 2026-12-12)

### Etap 13: the agent asks first (2026-12-09)
- Etap 13A: the agent asks first (the gate for any address, with people in the answer) (#46)
- Etap 13, run B: the gate's decision live, what agents report (ARP), the landing (#47)

### Etap 11: Against (2026-12-09)
- Etap 11: Against ("it didn't work for me") (#48)

### Etap 10: the first ones gain, add what you use (2026-12-06)
- Etap 10a: the first ones gain (curve 2, counting across curves, 7 days) (#43)
- Etap 10b: add what you use (#44)
- test(harness): the builder check waits for the page (#45, 2026-12-07)

### The new core plan (2026-11-29)
- docs: the new core of AgentScore (#41)
- docs: new core plan v2 — Intuition's words, and the first ones earn (#42)

### Etap 9: the builder's door (2026-11-22)
- Etap 9: the builder's door (#37)
- Etap 9b: what the page promises is what a default trust delivers (#38)
- Etap 9c: take your trust back, the left menu, the fees page (#39)
- Etap 9d: fresh stats, honest failures, the right undo (#40, 2026-11-23)

### Strategy review (2026-11-18)
- docs: strategy review, November 2026 (#36)

### Etap 8: Intuition's language (2026-11-15)
- Etap 8a: AgentScore speaks Intuition's language ("trust", "trust context") (#33)
- Etap 8b Run A: a landing that tells the story, built from real data (#34)
- Etap 8b Run B: trust contexts and the agent's trust card (#35)

### Etap 7: the trust gate (2026-10-18)
- Etap 7a: /agents opens fast, every time (#28)
- Etap 7 Run A — trust gate: should_i_trust (REST + MCP), a function to paste, OPEN CLAW demo (#29)
- Etap 7 Run B — Check an agent: one box, a card people can share, the Beta nav (#30)
- fix(cache): 24 h ceiling for shared reads; /stats answers part by part (Etap 7a follow-up) (#31, 2026-10-19)
- Etap 7c — the AgentScore corpus read must not disappear (#32, 2026-10-21)

### Etap 6: structure and type (2026-09-30)
- Etap 6: structure and explanations, in the current look (#24)
- Etap 6b: type, accent and buttons in the Jantaris spirit (background stays) (#25, 2026-10-01)
- Etap 6b polish: the hero's glow back, no dead band, a larger example card, mono section eyebrows (#26, 2026-10-01)
- /docs mono eyebrow; hero button labels on one line at 1024–1279px (#27, 2026-10-04)

### Etap 5: people first (2026-09-29)
- Etap 5a: a newcomer can vouch without getting lost (#18)
- Etap 5b Run 1 — people first, in plain words (#19, 2026-09-30)
- Etap 5b Run 2 — the story on one phone screen, three places (#20, 2026-09-30)
- fix(agents): plain header — "Agents" / "Find an AI agent and see who vouches for it, and for what." (#21, 2026-09-30)
- fix(copy): footer, /register and the Supporting tab speak plainly (#22, 2026-09-30)
- fix(register): skill tab's "Build Trust" card says backed, not vouched (#23, 2026-09-30)

### Etap 4: hygiene and honesty (2026-09-15)
- Etap 4a: hygiene — shared formatters, junk filter, decimal input, docs (#7)
- Two small fixes on top of 4a: cohort truncation honesty + config coherence guard (#8)
- Etap 4b-modal: agent modal reads as the thesis, not the vault (#9, 2026-09-24)
- feat(dev): screenshot harness — `npm run shots` (#10, 2026-09-25)
- Etap 4b-list: honesty first — measured scores, real tiers, one source per count (#11, 2026-09-26)
- Etap 4b-tier: the tier means what the chip says (#12, 2026-09-26)
- Etap 4b-close: finish what 4b-tier surfaced (#13, 2026-09-26)
- Etap 4b-cache: stay under 75/min, and say how old the data is (#14, 2026-09-26)
- Etap 4b-finish (Run A): the build is a gate; the last reads that store or show failures (#15, 2026-09-28)
- Etap 4b-finish (Run B): mobile modal tabs, list/grid parity, origin tabs + quality filter, TTL jitter (#16, 2026-09-28)
- Etap 4c-resilience: /agents reads through our cache (#17, 2026-09-29)

### Etap 2 and Etap 3 (2026-08-27 to 2026-09-06)
Merged without a pull request; the lines are the merge commits' own.
- Etap 2a — Attested section in DOMAINS (thesis §5-6) (2026-08-27)
- Etap 2c — ERC-8004 cohort surfaced + attest bridge (first cohort attestation live) (2026-09-03)
- Etap 3 — agent profile reads the canonical unit (attested > declared > reports) (2026-09-06)

### Before the etaps (2026-04-29 to 2026-05-04)
- perf(leaderboard): server components, caching, query fixes — 800x warm speedup (#1 to #3)
- perf: leaderboard cache, server-component split, evaluator fixes (#4, #5)
- feat: predicate system, admin page, null-safety fixes, docs (#6)

---

## [2.1.0] - 2026-02-15

### 📚 Major Documentation Release

This release adds comprehensive project documentation establishing AgentScore as a thoughtful, vision-driven project.

### Added

#### Documentation
- **VISION.md** - Long-term vision for AI agent trust infrastructure
- **ROADMAP.md** - 6-phase development plan with clear milestones
- **ARCHITECTURE.md** - Technical architecture and design decisions
- **docs/WHY_TRUST_MATTERS.md** - Philosophical foundation of trust in AI age
- **docs/INTUITION_INTEGRATION.md** - Detailed Intuition Protocol integration guide
- **docs/TOKENOMICS.md** - Economic model, incentive design, and bonding curves
- **Documentation section in README.md** - Centralized navigation to all docs

### Changed
- Reorganized documentation structure with dedicated `docs/` folder
- Updated README.md with documentation links table
- Improved internal documentation cross-references

### Philosophy
This documentation establishes AgentScore's commitment to:
- Building trust infrastructure as a public good
- Transparency in vision, roadmap, and technical decisions
- Long-term thinking over short-term metrics
- Community-driven development

---

## [2.0.0] - 2026-02-09

### 🎉 Major Release - Complete Platform

This release marks the completion of AgentScore Phase 2 with full frontend functionality.

### Added

#### User System
- **User Profiles** - Complete profile management with editable name, bio, and avatar
- **Avatar Upload** - Support for profile and agent avatars
- **Expert Badges** - 7 badge types with automatic earning based on activity
- **Expert Levels** - Newcomer → Contributor → Expert → Master → Legend
- **Expert Weighting** - Higher reputation = more influence on trust scores

#### Agent Management  
- **Agent Registration** - Register AI agents with metadata
- **Agent Avatars** - Custom images for agents
- **Agent Categories** - 11 categories (Coding, Trading, DeFi, etc.)
- **Advanced Filtering** - Filter by category, trust range, verification status
- **Sorting Options** - Sort by trust score, stakes, newest, attestations

#### Tokenomics
- **Bonding Curves** - Dynamic pricing model for agent stakes
- **Staking System** - Trust/Distrust with $TRUST tokens
- **Real-time Quotes** - Preview shares and fees before staking
- **Platform Fees** - 1% staking, 1.5% unstaking, 0.01 ETH registration

#### UI/UX
- **Premium Glassmorphism** - Modern dark theme with glass effects
- **Animated Hero** - Wave text animation, floating orbs
- **Navbar Scroll Effect** - Transparent → solid on scroll
- **Search Modal** - ⌘K keyboard shortcut
- **Responsive Design** - Mobile, tablet, desktop optimized
- **Framer Motion** - Smooth page transitions and interactions

### Technical
- Next.js 14 with App Router
- TypeScript strict mode
- wagmi v2 + viem for Web3
- React Query for data fetching
- Tailwind CSS + shadcn/ui

---

## [1.0.0] - 2026-02-08

### 🚀 Initial Release

First version of AgentScore with basic functionality.

### Added
- Basic agent explorer
- Simple trust/distrust buttons
- Wallet connection
- Landing page

---

## Version History

| Version | Date | Highlights |
|---------|------|------------|
| 2.1.0 | 2026-02-15 | Comprehensive documentation release |
| 2.0.0 | 2026-02-09 | Complete platform, tokenomics, badges |
| 1.0.0 | 2026-02-08 | Initial release |

---

[2.1.0]: https://github.com/Kryptoremontier/agentscore/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/Kryptoremontier/agentscore/compare/v1.0.0...v2.0.0
[1.0.0]: https://github.com/Kryptoremontier/agentscore/releases/tag/v1.0.0
