// Curated app navigation, also available on-device when the AI is unavailable.
// These answers never claim to have inspected a customer's account or money.
export function assistantHelp(message: string, role = 'student'): string {
  const question = message.toLowerCase();
  if (/\b(pin|otp|password|credential)\b/.test(question)) {
    return 'Never share your password, PIN or OTP in chat. For account access problems, use human Support Chat.';
  }
  if (/refund|deduct|debited|cancel|money.*(not|never)|payment.*(not|fail|stuck)/.test(question)) {
    return 'Open Transport > My bookings to check your booking and refund status. A successful student payment and a provider wallet transfer are separate statuses. Refund pending means the money has not yet been confirmed as returned. Keep your payment reference and contact human Support Chat for a payment or refund check. Do not pay again while the first payment is unresolved.';
  }
  if (role === 'transport_provider') {
    if (/price|fare|route/.test(question)) return 'Open Provider Dashboard > Route & fare list to add pickup locations, destinations and prices. Set the ticket price when publishing each bus schedule.';
    if (/passenger|board|scan|list|ticket/.test(question)) return 'Open Provider Dashboard > Passenger List. Choose the trip to see paid passengers, export its boarding list, or scan a student ticket. Confirm boarding only after checking the passenger and their valid paid ticket.';
    if (/pay|earn|money/.test(question)) return 'Open Provider Dashboard > Direct driver payments to check your verified mobile money account and settlement status. Payment from a student does not mean the wallet transfer has completed. Use human Support Chat with the payment reference if a transfer remains pending.';
    if (/bus|schedule|trip|publish/.test(question)) return 'Open Provider Dashboard and tap the plus button to publish a bus schedule. Your provider account and payment destination must be verified first.';
  }
  if (role === 'admin' || role === 'minister') {
    if (/pay|receipt|pdf/.test(question)) return 'Open your dashboard > Payments & receipts. Choose a payment to view or print its receipt. For an unresolved mobile money transfer, check its settlement status before confirming that funds were received.';
    if (/complaint/.test(question)) return 'Open your dashboard > Complaints to review submitted complaints and their status.';
    if (/notice/.test(question)) return 'Open the notices tool on your dashboard to prepare and publish a student notice.';
    if (/provider|assistance|verif/.test(question)) return role === 'admin' ? 'Open Control Center > Operations Tools > Transport Providers for provider verification. BH Verifications is in Primary Actions.' : 'Open the union-leader dashboard and select BH Assistance reviews to review submitted providers.';
    if (/support|chat/.test(question) && role === 'admin') return 'Open Control Center > Primary Actions > Support Inbox to answer support requests.';
  }
  if (role === 'agent') {
    if (/earn|pay/.test(question)) return 'Open BH Assistance Portal > Quick Actions > Earnings to review earnings and payout status. Contact Support Chat if a payout is unresolved.';
    if (/book/.test(question)) return 'Open BH Assistance Portal > Quick Actions > Bookings to review student reservations.';
    if (/listing|property|house/.test(question)) return 'Open BH Assistance Portal > Quick Actions > Add Listing to submit a property, or Manage Listings to edit your existing properties.';
  }
  if (/chat|message/.test(question)) return 'Open the Chats tab, then select a conversation to read messages and reply. For an account or payment issue, use human Support Chat.';
  if (/market|sell|item|upload/.test(question)) return 'Open Marketplace to browse items. Use the add/upload item button to enter a title, description, price, category, condition and photos, then post the item. Open an item to contact its seller.';
  if (/ticket|receipt|pdf/.test(question)) return 'Open Transport > My bookings and select a confirmed paid booking. The ticket has your seat details and QR code. Use Download PDF to save your payment receipt. A cancelled or refunded ticket cannot be used to board.';
  if (/bus|transport|ride/.test(question)) return 'Open Transport, select your departure, destination and travel date, then choose an available bus. Pick a seat, confirm passenger details and follow the payment instructions. If payments are paused, wait for service to resume; do not send another payment.';
  if (/room|house|accommodation|reserv/.test(question)) return 'Open Listings, choose a boarding house and review its details. Use Reserve and follow the payment instructions. Find accommodation reservations under Profile > My Reservations or My Bookings.';
  if (/profile|account/.test(question)) return 'Open Profile for your account details, bookings, settings and support options.';
  if (/^(hi|hello|hey)[!.\s]*$/.test(question.trim())) return 'Hello! I can help you find transport, tickets, accommodation, marketplace items and support. What would you like to do?';
  return 'I can help with UniHouse navigation. Tell me which feature you need: transport, tickets, accommodation, marketplace, chats or your profile. For an account-specific problem, use human Support Chat and keep the relevant reference number ready.';
}
