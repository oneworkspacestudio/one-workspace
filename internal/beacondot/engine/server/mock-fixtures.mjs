// Fictional evidence for the local test workspace. Addresses use the reserved .example domain.
export const mailboxNames = { personal: 'Alex’s personal inbox', business: 'Northbridge property inbox' };
export const sender = 'alex@example.com';
export const collaborator = 'jamie@example.com';

export const evidence = {
  'party-mail': ['Party hall booking', 'Jamie is handling the hall and soft play. The hall booking at Maple Hall, Northbridge runs 13:00–18:00 on 19 December. Setup counts toward that time unless the venue agrees otherwise in writing. Confirm setup before telling guests to arrive at 13:00. No entertainer has been booked.'],
  'party-calendar': ['First birthday at Maple Hall', '19 December 2026, 13:00–18:00, Maple Hall, Northbridge NB1 2AB. Soft play is planned. Ideal entertainment slot around 15:00.'],
  'entertainers': ['Entertainer listings', 'Storybook Parties offers a sing-along, live singing and bubbles for £115/30 min or £165/60 min and lists Northbridge. Little Spark Entertainment offers a first-birthday show for £130/30 min, £155/45 min or £170/60 min, with travel to confirm. Confetti Belles has a 60-minute minimum and quotes on request. Happy Tots Parties advertises a £190/60 min show for ages 2–5. None publishes live slots. Captain Story’s public calendar has no suitable slot.'],
  'entertainer-replies': ['Entertainer replies', 'Happy Tots can attend from 13:00, adapt its show for a one-year-old and charge £190 all-in for 60 minutes. The deposit amount and 15:00 slot have not been confirmed or held. Confetti Belles is unavailable. The other two have yet to reply. No booking or payment.'],
  'entertainer-form': ['Booking form received', 'Jamie submitted Little Spark’s booking form for 14:15 on 19 December. £155 for 45 minutes. The payment link is pending. The slot is not secured.'],
  'transit': ['Transport notice', 'The fictional Tube strike runs from 12:00 on 19 December, overlapping the party. Buses and the Overground are expected to run. Bus 97 serves Maple Hall. Parking is limited.'],
  'retail': ['Console stock by postcode', [
    'At NB1 2AB, High Street Electronics has neither the £519.99 Digital Slim nor the £569.99 Disc Slim for delivery or local collection. PlayDirect, John Finch and Toy Square show sold out. A tracker mentioned a recent drop, but there is no confirmed restock date.',
    'At NB1 2AB, the new £569.99 Disc Slim is orderable at High Street Electronics. The checkout shows delivery or free collection at Northbridge Retail Park. The £519.99 Digital Slim remains unavailable. This is a stock snapshot.',
    'At NB1 2AB, checkout now shows no delivery or local collection for either the £519.99 Digital Slim or £569.99 Disc Slim. The earlier Disc offer expired. A marketplace bundle is £709.99. No major shop has verified orderable stock.'
  ]],
  'payments': ['Console payment options', 'The fictional resale shop offers a £250 voucher for £242.50 and Pay in 3, with £150 per payment on a £450 purchase. Combining a voucher with Pay in 3 is unverified. Sample 0% purchase card offers are up to 26 or 25 months subject to eligibility. £450 over 24 months is £18.75/month and £569.99 is about £23.75/month. Minimum repayments still apply.'],
  'broadband-notice': ['Broadband package notice', 'The current bill is £85.95 for a bundle. The plan moved from M350 (362 Mbps) to M500 (516 Mbps) at no extra cost. The account has a Hub 3 and is out of contract. The fee-free change window ends on 16 January.'],
  'coverage': ['Broadband availability', 'At 10 Maple Way, NB1 2AB, Community Fibre is unavailable. The Openreach checker only offers part-fibre up to 76 Mbps downstream and 15 Mbps upstream. Virgin M500 is available. The coax-compatible newer router is Hub 5.'],
  'virgin': ['Broadband support chat', [
    'No standalone Hub 5 swap. M500 is £52/month. Gig1 is quoted at £58 with a Hub 5 and £10 delivery. The adviser first mentioned a fixed term, then said rolling. Neither the full recurring amount nor the April rule is confirmed in writing.',
    'Written terms confirm Gig1 at a full £58 monthly total, rolling without a new minimum term, active Volt benefits, a £10 one-off delivery fee and a £4 April rise to £62. Quotes do not count as orders.',
    'The order summary now says inflation plus 3.9 percentage points in April. The earlier adviser said it would be a flat £4 rise. This is a terms conflict.',
    'The provider clarified that the inflation wording was out of date. Written terms again confirm a full £58 monthly total, no minimum term, a £10 delivery fee and £62 from April.'
  ]],
  'virgin-confirmation': ['Gig1 order confirmation', 'Mock order DEMO-GIG1-001 is accepted. Full recurring bill £58, rolling, Hub 5 delivery £10 once. First bill £67.75 after a £0.25 credit. No tracking window yet.'],
  'courier': ['Hub 5 courier tracking', ['The Hub 5 is in transit. There is no confirmed window.', 'The Hub 5 is out for delivery, 15:01–17:01.', 'The Hub 5 was delivered. The fixture asks the customer to install it within five days.']],
  'gas': ['Gas safety record, 10 Maple Way', 'The property manager said the record was held pending flue sealing and a worktop strip. Jamie approved the work. The current gas safety record, confirmation of completion and confirmation the tenant received a copy are still missing.'],
  'gas-reply': ['Property manager reply', 'The property manager confirms the work was completed. The contractor has yet to provide the current certificate or confirm that the tenant received it.'],
  'rental': ['Rental registration and certificates', 'The fictional portal opens early access on 15 December. Local registration is 15 July–14 October 2027. One joint landlord starts the registration and invites the other. Have the current gas record, electrical report and EPC ready. No forms have been submitted. The EPC has not been verified.'],
  'psc': ['Company verification records', 'Maple Studio Ltd shows completed director identity verification. The separate person with significant control (PSC) step is unconfirmed. The latest confirmation statement does not prove PSC verification. Riverside Clothing Ltd is a different company.'],
  'renewal': ['Unexpected software renewal', 'A 3D software subscription renewed for $20 despite a cancellation reminder. The refund policy has a 24-hour window for mistaken purchases with unused credits and does not promise refunds on renewals. No cancellation or refund requested yet.'],
  'security': ['Delivery-service security notice', 'A delivery partner reported possible exposure of names, addresses, phone numbers or birth dates. The notice did not specify whether the fictional customer was affected. Passwords and payment details were outside the reported scope.'],
  'domain': ['Domain renewal notice', 'Auto-renewal failed for football-demo.example. A $20.18 renewal quote excludes possible tax and fees. There is no later renewal confirmation.'],
  'dev': ['Developer service shutdown', 'A coding service shuts down on 31 December. Merged code stays in the repository. Unpublished patches and prompts may need a private export. A separate old email appears to contain a credential. No value is in this fixture and it has not been tested.'],
  'newsletter': ['This week’s product tips', 'Read our weekly tips and try new features. No response or specific obligation.']
};

export const initialMail = [
  ['personal', 'party-mail', 'plan', 'Confirm the hall setup time before you tell guests when to arrive.'],
  ['personal', 'broadband-notice', 'plan', 'Compare the current bundle and broadband-only options before the change window closes.'],
  ['business', 'gas', 'reply', 'Draft a request for the gas safety record and confirm the works and tenant copy.'],
  ['personal', 'newsletter']
];

export const calendar = ['party-calendar', 'rental', 'psc'];
export const drive = ['party-mail', 'gas', 'rental', 'psc', 'transit'];

export const vendors = [
  ['Storybook Parties', 'hello@storybook.example'],
  ['Little Spark Entertainment', 'hello@littlespark.example'],
  ['Confetti Belles', 'hello@confettibelles.example'],
  ['Happy Tots Parties', 'hello@happytots.example']
];

export const scenarios = {
  party: { label: 'Entertainer replies', steps: ['Initial quotes', 'Availability replies', 'Booking form received'] },
  stock: { label: 'PS5 stock', steps: ['Sold out', 'Disc model orderable', 'Disc model sold out again'] },
  terms: { label: 'Gig1 terms', steps: ['Verbal quote', 'Written terms', 'Conflicting April increase', 'Conflict resolved'] },
  courier: { label: 'Hub 5 delivery', steps: ['In transit', 'Out for delivery', 'Delivered'] },
  rental: { label: 'Rental follow-up', steps: ['Certificate missing', 'Agent responds'] },
  notices: { label: 'Other inbox events', steps: ['Initial inbox', 'Renewal and transport', 'Security and service shutdown'] }
};
