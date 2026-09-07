# Transport settlement recovery

## Verified incident — 5 September 2026

Bila accepted student collections, but rejected provider transfers with HTTP 503:
`Mobile money transfers are currently disabled, please contact admin for settlement processing.`

New transport collections are paused in `transport_payment_health` until outgoing transfers are restored. The pause does not block the settlement worker from paying an existing provider obligation or refunding an existing student obligation. A cancelled K1 fare has a refund record marked `manual_review`; its historical cancellation actor and timing were not recorded, so eligibility must be checked before sending money. No money was moved during the repair or verification.

## Resuming service

1. Ask Bila support to enable mobile-money transfers/settlement on the existing merchant account. Confirm the merchant wallet can fund the outstanding transfers and any transfer fees. An incoming collection alone is not evidence of payout availability.
2. Reconcile any `processing` transfer directly with Bila using its existing reference. Never reset an unknown outcome to pending or create a fresh transfer reference. A signed success callback is authoritative even if an earlier client request timed out.
3. After Bila confirms outgoing transfers work, an authorized server operator can set `transport_payment_health.collections_enabled = true`. This also permits new student collections. Do not reopen it merely to hide an error.
4. The provider's **Check pending transfers** action resumes one pending/explicitly failed payout per request even while new collections remain paused. The student's **Check refund** action resumes one pending refund. The same `process_transport_settlements` action can be called by an authenticated admin or service role. It never accepts an amount or destination from the caller.
5. For `manual_review` refunds, verify cancellation eligibility and whether the provider already received the fare. Recover or reconcile that payout first. Only then should an authorized operator release the existing refund record for settlement. Keep evidence of the decision; never mark `settled` without confirmation of the transfer.

## Cancellation rules

- Provider/staff cancellation: full-fare refund eligibility for paid passengers.
- Student cancellation: automatic eligibility at least 24 hours before departure; later cancellations require support and do not automatically refund.
- A payment that succeeds after cancellation or seat expiry is recorded and queued for refund, without issuing a valid boarding ticket.
- If the provider transfer is already processing or settled, the refund requires reconciliation. The system does not automatically spend another fare from UniHouse's wallet.
- `refund_pending` means money remains owed. `refunded` is written only after confirmed refund settlement. Cancelled tickets cannot board.

## Verification

`supabase/tests/transport_refunds.sql` runs transaction-scoped fixtures and rolls them back. It covers provider cancellation, the student cutoff, late collections, duplicate cancellation/claims/callbacks, unauthorized cancellation, boarded passengers, and recovery review for settled payouts. No live wallet transfers occur in these tests.

The assistant's old model returned `NOT_FOUND` and directed the account to `gemini-3.5-flash-lite`. The deployed replacement passed a service-role-only fixed bus-booking question with the full app instructions. The `health` action accepts only the existing project service-role credential, returns no secrets, and cannot submit arbitrary user questions. Normal chat still verifies the user's Supabase session and limits requests. Failures produce clearly labelled curated help and record a sanitized upstream error code.

Database advisory results for the changed transport functions flag intentional authenticated SECURITY DEFINER entry points. Each checks booking/trip ownership, and refund claim/settlement helpers are service-role-only. The broader project has pre-existing advisor findings outside this repair.
