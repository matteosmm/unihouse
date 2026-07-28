# UniHouse Update Deployment Checklist

Use this checklist before each production deployment to ensure quality.

## Pre-Deployment (Before You Run Update Command)

### Code Quality
- [ ] Code changes tested locally
- [ ] No console errors or warnings
- [ ] All imports are correct
- [ ] No `console.log()` left in production code
- [ ] Formatted code with Prettier/ESLint

### Testing
- [ ] Feature tested on physical device or emulator
- [ ] All related screens tested
- [ ] Navigation tested (no broken links)
- [ ] Dark mode tested (if UI changes)
- [ ] Offline functionality verified (if applicable)

### Git
- [ ] Changes committed with clear message
- [ ] Commit message describes what changed
- [ ] Code pushed to main/develop branch
- [ ] No uncommitted changes

### Documentation
- [ ] CHANGELOG.md updated with this change
- [ ] Added notes about breaking changes (if any)
- [ ] Updated README if new features added

---

## Testing on Preview Channel

### Deployment
- [ ] Ran: `eas update --channel preview`
- [ ] Build succeeded (check EAS dashboard)
- [ ] No errors in build logs

### User Testing
- [ ] Installed app on test device
- [ ] Opened app (saw "Update Available" banner)
- [ ] Tapped "Update Now"
- [ ] Update downloaded successfully
- [ ] App reloaded with new code
- [ ] Feature/fix works as expected
- [ ] No new crashes

### Monitoring
- [ ] Checked error logs/Sentry
- [ ] No new errors in preview channel

---

## Production Deployment

### Final Review
- [ ] Code reviewed by team member (if applicable)
- [ ] No critical bugs found in preview testing
- [ ] Breaking changes documented
- [ ] Performance verified (no slowdowns)

### Deployment
- [ ] Ran: `eas update --channel production`
- [ ] Build succeeded
- [ ] Verified in EAS dashboard

### Post-Deployment
- [ ] Monitored crash reports for 1 hour
- [ ] Checked user feedback/ratings
- [ ] Verified analytics show users receiving update
- [ ] Rollback plan ready (if needed)

### Communication
- [ ] Notified team of deployment
- [ ] Posted changelog in Slack/Teams
- [ ] Added notes to project management tool

---

## Rollback Plan (If Needed)

If users report critical issues:

1. [ ] Identified the problematic code
2. [ ] Reverted to previous version: `git checkout <commit-hash>`
3. [ ] Ran: `eas update --channel production` with old version
4. [ ] Verified users get reverted update
5. [ ] Posted incident report to team

---

## Template: What to Document

Create a file for each update documenting:

```markdown
# Update #X - [Date]

## What Changed
- Fixed bug in ChatScreen
- Improved HomeScreen performance
- Added dark mode support

## Testing Done
- Tested on Android 12 device
- No crashes observed
- Performance improved by 30%

## Channels Deployed
- Preview: [Date/Time]
- Production: [Date/Time]

## Monitoring
- Crash rate: 0.01%
- Users updated: 85% within 24h
- Issues reported: None

## Rollback Info
- Previous commit: abc123def456
- Deployed by: [Your Name]
```

---

## Quick Version

**Before pushing production:**

```
✅ Tested locally
✅ Works on real device
✅ No errors or crashes
✅ Preview channel tested
✅ Team approved
✅ Ready to deploy
```

**Run:**
```bash
eas update --channel production
```

**Monitor:**
- Check crash logs for 1 hour
- Confirm users are getting the update
- Watch for error spikes

**If problems:**
```bash
git checkout <previous-working-commit>
eas update --channel production
```

---

## Common Mistakes to Avoid

❌ Don't:
- Deploy without testing first
- Deploy without reading error logs
- Deploy right before vacation
- Deploy without telling team
- Forget to update CHANGELOG
- Deploy untested Firebase changes
- Deploy with debug code left in

✅ Do:
- Test on real device
- Check error logs first
- Have team review
- Document changes
- Use preview channel
- Monitor after deploy
- Have rollback ready

---

## Useful Commands

```bash
# View all updates
eas update list --channel production

# View specific update details
eas update view <update-id>

# View in browser
https://expo.dev/projects/97c89677-ba13-4fba-a1af-f305d5b72032/updates

# Check git history
git log --oneline -10

# Revert to previous commit
git checkout <commit-hash>

# See what changed
git diff HEAD~1
```

---

## Emergency Contacts

If you need help:
- EAS Status: https://status.expo.io/
- Expo Docs: https://docs.expo.dev/
- Team: [Add your team Slack/email]

---

**Save this file and use it before every production deployment!**

Last updated: [Add date when you create/modify this]
