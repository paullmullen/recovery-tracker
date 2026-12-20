# Recovery Tracker

Mobile-friendly private shared discharge-instruction tracker for Paul and Nancy. Sign in with either approved Google account. Both use the same plan on phone or computer. No shared password, local storage, or anonymous device approval is required for the new version. Internet access is required. No migration of previous local-only records is automatic.

## Deployment

Firebase project: trackrecovery. Web config is registered. Firestore Standard edition, nam5, production mode, and Google authentication are configured. The first version of hosting and rules was deployed; the new shared version requires redeployment:

    firebase deploy --only hosting,firestore:rules --project trackrecovery

Firestore rules grant the two verified Google accounts read and write access to plans/shared only. Clients cannot access mail. Shared writes use transactions with a baseline comparison to prevent silent overwriting; conflicts require checking the current log and retrying. Live multi-device testing is outstanding.

Cloud Functions and email delivery require Blaze. The attempt to link the existing Firebase Payment billing account was blocked by its maximum linked-project quota. After resolving billing:

    firebase deploy --only functions --project trackrecovery

Install the Firebase Trigger Email extension (firebase/firestore-send-email) with SMTP credentials and a verified sender, using collection mail. Credentials stay server-side. Test delivery to both configured recipients using nonclinical test activities before relying on reminders.

## Timing and limitations

No medication or dose is preloaded. Required activities use the first due time and rolling intervals from the most recent completion. Permitted activities show elapsed minimum intervals, not a determination that dosing is safe. Enter actual prescribed instructions and constraints as written. Additional constraints, fixed daily schedules, course termination, quantity caps and interactions are not computationally enforced. Follow actual discharge instructions rather than relying on the countdown. Email delivery can be delayed or fail.

## Tests

    node tests/timing.test.js
    node --check public/app.js
    node --check public/cloud.js
    node --check functions/index.js

Local timing and syntax tests pass; production authentication, rules, multi-device behavior and email require integration testing.

Frequency choices: Every X hours (rolling), X times per day (calendar-day count in Central time, suggested activity reminders during configurable waking hours), and As needed (optional minimum interval, no overdue reminders). Medication daily targets do not generate inferred medication timing. Default waking hours are 06:00–22:00. Tests: node tests/app.test.js.

Water intake: the dashboard tracks an editable daily target (default 4 L) in Edit protocol. Each 12 US fl oz glass records its volume and timestamp in the shared log. Daily totals use Central time and preserve actual intake above the target. This is tracking only, not a prescribed fluid regimen.

Recovery week: Set the optional surgery date in Edit protocol. The header shows week 1 on the surgery date through six days later, then advances each seven calendar days in the shared plan time zone (Central by default). The week is informational and does not automatically change activity schedules.
