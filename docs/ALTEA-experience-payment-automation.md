# ALTEA — Experience Supplier Payment

## Before enabling
Deploy the staged SQL in a test environment and verify service-only permissions. Publish the three matching Wix backend files and generated Reservations source after the PR is merged and checked. Do not use the legacy confirmed-inventory sale RPC. This feature sends a product-level affiliate link; no date, variant or quantity is prefilled or guaranteed by the supplier.

## Wix Automations
1. Open the SKANDI Travels Wix dashboard → Automations → Create Automation → Start from Scratch.
2. Name: ALTEA — Experience Supplier Payment. Select the Velo code trigger. Define the following trigger payload fields (sample JSON below) and save the actual trigger ID.
3. Add Send an email. Map recipient to the trigger's customerEmail field (not the agent, a manually entered address or the Wix member ID). Use the subject field dynamically. If the email action does not expose a custom recipient email or dynamic button link, do not activate; verify the correct Wix configuration rather than substituting a static recipient or URL.
4. In the branded Wix email editor use the existing SKANDI brand template. Map intro, productName, ticketVariant, serviceDate, quantity, supplier and notice to dynamic text. Set button label to buttonLabel and link to paymentUrl. Add a fallback visible dynamic paymentUrl if the Wix editor supports it. Reference price is a product-level "from" price only, not the selected ticket's guaranteed price or total; omit it by default. Do not include payment confirmation, amount due to SKANDI or a ticket number.
5. Use bookingReference as an internal SKANDI trip reference, not a supplier locator. Keep notice verbatim. Subject, intro, buttonLabel and notice are localized EN/SV/NO/DA/FI; the supplier variant name may be English. Use only the fields needed for the email; no passport details or passenger names are sent.
6. Wix Secrets Manager: create SKANDI_EXPERIENCE_PAYMENT_TRIGGER_ID with the real trigger UUID; SKANDI_EXPERIENCE_PAYMENT_READY with false. Never place secrets in embed code or source. Preview and test mapping with an authorized internal recipient; do not click a purchase or create an actual supplier order. Publish/activate the automation only after acceptance, then set READY to true. No automation was activated by this PR.
7. In ALTEA, use a legitimate published Tiqets item, an internal test booking/contact and travelers. Check supplier availability, create the offer, request email, inspect Wix run history and confirm that the button targets the verified supplier attribution URL. Check that the same selection cannot trigger a second email. Reconcile any uncertain result in the Wix history, never trigger a blind retry.
8. Delivery status: LINK_REQUESTED is trigger acceptance only; there is no delivery callback in this increment. No customer payment or supplier purchase is implied. Use Wix Automation logs for dispatch troubleshooting. Automated reminders and purchase/commission reconciliation remain disabled until trustworthy supplier and delivery evidence is available.

## Trigger sample (illustrative test values, not a live offer)
```json
{
  "eventType": "EXPERIENCE_PAYMENT_LINK_REQUESTED",
  "offerId": "00000000-0000-4000-8000-000000000005",
  "bookingReference": "SKTEST",
  "customerEmail": "internal-test@example.test",
  "customerName": "Test customer",
  "language": "EN",
  "subject": "Your selected SKANDI experience",
  "intro": "Your travel advisor has selected this experience for you.",
  "buttonLabel": "Complete booking with Tiqets",
  "notice": "Payment is made directly to Tiqets. The selected date and ticket are recommendations; choose them at checkout. Final price, availability, cancellation terms and tickets are provided by Tiqets. No reservation or payment has been confirmed by SKANDI.",
  "productName": "Test experience",
  "ticketVariant": "Adult",
  "serviceDate": "2027-01-04",
  "quantity": 2,
  "supplier": "Tiqets",
  "currency": "USD",
  "referencePrice": "",
  "paymentUrl": "https://www.tiqets.com/",
  "paymentRecipient": "Tiqets",
  "paymentStatus": "EXTERNAL_UNVERIFIED"
}
```
All fields are strings except quantity (number). Replace the sample link with the actual verified product-level link returned by Tiqets for a real acceptance test. The sample is not suitable for customer dispatch.
