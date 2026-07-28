# 🚀 AUTO-UPDATE SYSTEM - YOUR COMMANDS

Save this file and reference it whenever you need to deploy an update.

---

## ⚡ The Commands You'll Use

### Deploy to Preview (For Testing)
```bash
eas update --channel preview
```

### Deploy to Production (For All Users)
```bash
eas update --channel production
```

### Check What's Been Deployed
```bash
eas update list --channel production
```

---

## 📱 Or Use the Automatic Scripts

### Windows
```bash
DEPLOY_UPDATE.bat
# Interactive menu - choose 1, 2, or 3
```

### Mac/Linux
```bash
chmod +x deploy-update.sh
./deploy-update.sh
# Interactive menu - choose 1, 2, or 3
```

---

## 📋 Pre-Deployment Checklist (Copy & Paste)

Before you deploy:
- [ ] Code changes tested locally
- [ ] Tested on physical device or emulator
- [ ] No console errors
- [ ] Committed to git
- [ ] On preview channel first (not production!)
- [ ] QA approved (if applicable)

---

## 🎯 Standard Workflow

```
1. Make code changes
   (Edit .tsx, .ts, .js files)

2. Test locally
   npm start

3. Deploy to preview
   eas update --channel preview

4. QA tests on device
   (They see "Update Available" banner)

5. If good, deploy to production
   eas update --channel production

6. All users see update ✅
```

---

## 🆘 Emergency Rollback

If something goes wrong:

```bash
# Find previous working version
git log --oneline

# Go back to old version
git checkout <hash-of-previous-version>

# Deploy the old version immediately
eas update --channel production

# Users get rolled back
```

---

## 📊 Monitoring Checklist

After deploying:
- [ ] Check EAS dashboard for build status
- [ ] Monitor crash rates in your error tracking
- [ ] Watch for user feedback
- [ ] Verify % of users who downloaded update
- [ ] Be ready to rollback if critical issue found

---

## 📚 Documentation Files

| File | Purpose | Read Time |
|------|---------|-----------|
| `AUTO_UPDATE_QUICK_START.md` | Get started in 5 min | 5 min |
| `AUTO_UPDATE_COMPLETE_GUIDE.md` | Full reference | 20 min |
| `AUTO_UPDATE_VISUAL_GUIDE.md` | Diagrams & flows | 10 min |
| `DEPLOYMENT_CHECKLIST.md` | QA checklist | 5 min |

---

## ✨ Features of Your System

✅ Users see "Update Available" banner
✅ One-tap update (downloads & reloads)
✅ Dismissible (they can update later)
✅ Auto-checks every 30 minutes
✅ Works for all users automatically
✅ Instant deployment (no app store wait)
✅ Easy rollback if needed
✅ Detailed monitoring

---

## 🎓 Learning Path

**Today:**
1. Read this file (2 min)
2. Read QUICK_START guide (5 min)

**This Week:**
1. Deploy your first update
2. Test with preview channel
3. Watch users get the update
4. Monitor adoption rate

**Ongoing:**
1. Use checklist before each deploy
2. Monitor crashes/feedback
3. Keep team updated
4. Iterate quickly

---

## 💬 Remember

- **Always test on preview first** (not production!)
- **You can deploy anytime** (no app store approval needed)
- **Users update on their schedule** (they tap "Update Now" when ready)
- **You can rollback anytime** (if something goes wrong)
- **This is the fastest way to ship code**

---

## 🎉 You're All Set!

Your UniHouse app now has instant deployment to all users!

Start with:
```bash
eas update --channel preview
```

And watch your users get updates instantly! 🚀
