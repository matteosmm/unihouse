# Google Play Misleading Claims Remediation (March 2026)

## Why the app was likely rejected

Google flagged **"Missing features listed in your description"** for this listing text:

- "FOR LANDLORDS & AGENTS"
- "Track bookings, earnings, and listing performance from your personal dashboard"
- "Chat and video call with interested students"
- "Submit advertisements to promote your properties"
- "Manage flexible subscription plans (weekly or monthly billing)"
- "Upload payment proofs and track verification status"

Most of these features exist in the app code, but are **role-gated** and/or **approval-gated** (agent verification + billing/subscription state). If reviewers cannot access them immediately, Play may treat the claims as misleading.

## What exists in the app (verified)

- Agent dashboard stats including bookings and earnings: `src/screens/agent/AgentDashboardScreen.tsx`
- Agent billing/subscription + payment proof status: `src/screens/agent/AgentBillingScreen.tsx`
- Agent advertisement management: `src/screens/agent/AgentAdvertisementsScreen.tsx`
- Voice/video call screens and services: `src/screens/VideoCallScreen.tsx`, `src/screens/ActiveCallScreen.tsx`, `src/services/webrtcCallService.ts`
- Agent role routing with verification gating: `src/navigation/RootNavigator.tsx`

## Primary policy risk areas

1. **Store listing over-generalization**
   - Listing reads like all users get all features, but many are agent-only.

2. **Reviewer access friction**
   - Agent tools are blocked unless account is approved in `agent_verification_requests`.
   - If test account is not approved/active at review time, reviewer sees missing features.

3. **Screenshot/listing mismatch risk**
   - If screenshots mostly show student UI while text emphasizes landlord-only flows, this can trigger "misleading claims".

## Required fixes before resubmission

### A) Replace listing text with role-transparent copy

Use wording that clearly states role conditions:

**Short description (safe option):**
Find student housing near campus; agent tools are for approved accounts only.

**Full description template (safe option):**
UniHouse helps students find and book accommodation near campus.

For Students:

- Browse listings by location, price, and room type
- Save favorites and chat with property owners
- Request bookings and upload payment proof when required

For Approved Agents/Landlords:

- Create and manage property listings
- View booking activity and dashboard stats
- Chat and call interested students
- Manage subscriptions and submit payment proofs

Some tools are available only to approved agent accounts and may require account verification.

## Final Play Console text (paste-ready)

### 1) Short description (80 chars max)

Find student housing near campus; agent tools are for approved accounts only.

### 2) Full description (paste-ready)

UniHouse helps students find and book accommodation near campus.

For Students:

- Browse listings by location, price, and room type
- Save favorites and chat with property owners
- Request bookings and upload payment proof when required

For Approved Agents/Landlords:

- Create and manage property listings
- View booking activity and dashboard stats
- Chat and call interested students
- Manage subscriptions and submit payment proofs

Important:

- Agent tools are available only to approved agent accounts.
- Some features require role-based access and verification.

### 3) App Access note (paste-ready)

Use the student account to test core student flows.
Use the agent account to test landlord/agent flows.
The agent account is pre-approved and has role-gated features enabled for review.

### B) Keep reviewer test access always valid

- Provide both student and **pre-approved agent** credentials in Play Console App Access.
- Confirm agent account has:
  - `role = agent`
  - latest verification request status = `approved`
  - subscription state that unlocks advertised tools
- Ensure seeded data exists (at least 1 listing, 1 chat thread, 1 booking/invoice/payment proof sample).

### C) Align screenshots with claims

- If listing mentions agent dashboard/billing/ads, include real screenshots of those screens.
- Remove screenshots that imply unavailable features.
- Avoid text overlays that imply unsupported functionality.

### D) Appeal note structure (recommended)

In your appeal, state:

1. You updated store listing text to clearly separate Student vs Approved Agent features.
2. You provided dedicated review credentials for both roles.
3. You ensured the agent review account is approved and feature-ready.
4. You aligned screenshots to only show currently available functionality.

## Quick pre-submit checklist

- [ ] Listing text no longer implies all features for all users
- [ ] Agent-only features are labeled as "approved agent" features
- [ ] App Access has working student + approved agent credentials
- [ ] Agent credentials verified in production backend right before submit
- [ ] Screenshots match listed features exactly
- [ ] Rejected phrases removed unless explicitly qualified

## Copy-paste appeal text (Google Play Console)

Use one of the two versions below in **Policy status → Submit an appeal**.

### Option 1: Concise appeal

Hello Google Play Policy Team,

Thank you for the review. We have fixed the Misleading Claims issue for UniHouse.

What we changed:

1. Updated store listing text to clearly separate features by role:
   - Student features
   - Approved Agent/Landlord features
2. Removed/rewrote any wording that could imply all users have access to all features.
3. Updated screenshots so they only reflect currently available functionality.
4. Updated App Access instructions and provided valid test credentials for both roles.
5. Ensured the review agent account is pre-approved and fully accessible for role-gated features.

Reviewer access:

- Student account: [ADD EMAIL] / [ADD PASSWORD]
- Agent account (approved): [ADD EMAIL] / [ADD PASSWORD]

We respectfully request a re-review. We are committed to accurate and transparent metadata and ongoing policy compliance.

Thank you.

### Option 2: Detailed appeal

Hello Google Play Policy Team,

We acknowledge the Misleading Claims policy finding for UniHouse and have completed corrective actions.

Issue identified:

- Our prior listing language for landlord/agent capabilities was too broad and could be interpreted as universally available, while some features are role-gated and available only to approved agent accounts.

Corrective actions completed:

1. **Store listing corrections**
   - Revised short and full descriptions to clearly distinguish:
     - Student functionality
     - Approved Agent/Landlord functionality
   - Added clear qualification that some tools require approved agent verification.

2. **Screenshot and metadata alignment**
   - Replaced/updated screenshots and feature phrasing to match currently accessible app behavior.
   - Removed ambiguous claims that could imply unrestricted access.

3. **App Access / reviewer enablement**
   - Provided two test accounts (student + approved agent).
   - Confirmed the agent review account is approved and can access the advertised agent flows.
   - Ensured test data is available so reviewers can validate key flows immediately.

4. **Internal compliance process update**
   - Added a pre-release policy checklist to verify that listing text, screenshots, and role-based access stay aligned for future updates.

Reviewer credentials:

- Student account: [ADD EMAIL] / [ADD PASSWORD]
- Agent account (approved): [ADD EMAIL] / [ADD PASSWORD]

We respectfully request re-review of the app. We appreciate your guidance and will maintain strict compliance with Google Play policies.

Thank you.

### Before sending the appeal

- Replace all placeholders `[ADD EMAIL]` and `[ADD PASSWORD]`.
- Re-verify the agent account status is approved in production.
- Confirm screenshots uploaded in Play Console reflect the same role-qualified features stated in the description.
