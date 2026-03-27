# UniHouse App - Google Play Review Access Instructions

## Overview

UniHouse is a student housing finder app with the following user types:
1. **Student** - Can browse listings, save favorites, chat with landlords/agents
2. **Agent** (Student Agent) - Can post property listings, manage inquiries
3. **Admin** - Internal staff only (not available for review)

---

## Test Account Credentials

### Student Account (Primary Test Account)
Use this account to test the main user experience:

```
Email: googlereview@unihouse.app
Password: GoogleReview2026!
```

**Features accessible with Student account:**
- Browse all property listings
- View property details and images
- Save properties to favorites
- Chat with landlords/agents
- Search and filter properties by university, price, type
- View profile and settings
- Use in-app messaging

### Agent Account (Secondary Test Account)
Use this account to test listing management features:

```
Email: googlereviewagent@unihouse.app
Password: GoogleReviewAgent2026!
```

**Features accessible with Agent account:**
- All Student features PLUS:
- Post new property listings
- Upload property images
- Edit/delete own listings
- View listing analytics
- Manage inquiries from students

⚠️ **Critical for Google review**: This account must remain **approved** in `agent_verification_requests` and must have active feature access (billing/subscription state) at review time. If this account is pending/rejected/restricted, reviewers may mark landlord features as missing.

---

## Step-by-Step Testing Instructions

### 1. Launch the App
- Open the UniHouse app
- You will see the welcome/login screen

### 2. Login with Test Account
- Tap "Login" or "Sign In"
- Enter the email: `googlereview@unihouse.app`
- Enter the password: `GoogleReview2026!`
- Tap "Sign In"

### 3. Main Features to Test

#### Browse Listings
- After login, you will see the Home screen with property listings
- Scroll to view available properties
- Tap on any listing to see full details

#### Search & Filter
- Use the search bar to search by location
- Use filter options to narrow by:
  - University proximity
  - Price range
  - Property type (Room, Apartment, House, Bed Space)
  - Number of bedrooms

#### Save to Favorites
- On any listing, tap the heart icon to save
- Access saved listings from the Favorites tab

#### Chat/Messaging
- On a property listing, tap "Contact" or "Message"
- Send a test message to the landlord/agent
- View conversations in the Messages tab

#### Profile Settings
- Tap Profile tab
- View and edit profile information
- Access app settings

### 4. Testing Agent Features (Optional)
- Logout from Student account
- Login with Agent credentials
- Navigate to "Add Listing" or "My Listings"
- Test creating a new property listing
- Upload test images using camera or gallery

---

## Important Notes

1. **No Payment Required**: All test accounts have full access without payment
2. **No Phone Verification**: Login works with email/password only
3. **No Location Restrictions**: App works from any location
4. **Test Data**: Some test property listings are pre-loaded for review purposes
5. **Role-Gated Features**: Agent/landlord features are only visible on approved agent accounts

---

## Play Console Submission Notes (Misleading Claims Prevention)

When filling Play Console **App content → App access**, include both accounts and explicitly note:

- Student account tests student flows
- Agent account tests landlord/agent flows
- Agent account is pre-approved and ready for feature testing

Before every submission, verify:

- Agent verification status = `approved`
- At least one agent listing exists
- At least one agent billing/payment proof record exists
- Agent dashboard loads bookings/earnings data

### Copy this into Play Console App Access notes

Reviewer can test both user roles:

1. Student account for student-facing features (listings, chats, marketplace, bookings).
2. Agent account for landlord/agent features (listing management, dashboard, billing, payment proofs).

Important: Agent features are role-gated and only available on approved agent accounts. The provided agent test account is pre-approved and ready for review.

---

## Features NOT Available for Review

The following features are restricted to internal administrators only:
- Admin dashboard (requires admin role assigned in database)
- User management
- Content moderation tools

These features are not accessible through the app UI for regular users and do not affect the user experience being reviewed.

---

## Troubleshooting

**If login fails:**
- Ensure email is typed exactly as shown (case-sensitive)
- Ensure password includes special characters
- Check internet connection
- Try closing and reopening the app

**If features don't load:**
- Pull down to refresh on any screen
- Check internet connection
- Logout and login again

---

## Contact for Review Issues

If Google Play reviewers encounter any issues accessing the app:

**Email**: support@unihouse.app
**Response Time**: Within 24 hours

---

## Summary of Access

| Feature | Student Account | Agent Account | Requires Special Access |
|---------|-----------------|---------------|------------------------|
| Browse Listings | ✅ | ✅ | No |
| View Property Details | ✅ | ✅ | No |
| Search & Filter | ✅ | ✅ | No |
| Save Favorites | ✅ | ✅ | No |
| Chat/Messaging | ✅ | ✅ | No |
| Profile Settings | ✅ | ✅ | No |
| Post Listings | ❌ | ✅ | No |
| Manage Listings | ❌ | ✅ | No |
| Admin Dashboard | ❌ | ❌ | Yes (Internal Only) |

All user-facing features can be fully tested with the provided credentials.
