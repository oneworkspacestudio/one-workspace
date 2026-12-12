import { collaborator, sender, vendors } from './mock-fixtures.mjs';

const rentalRecipient = 'morgan@property.example';
const partyBody = 'Hi, are you available for a first birthday at Maple Hall, Northbridge on 19 December? We’re looking for a 30–60 minute Ms Rachel-style slot, ideally around 3 pm. Could you send your times and total price including travel and confirm you can tailor the show for a one-year-old? Thanks, Alex';
const gasBody = 'Hi Morgan, could you send the current gas safety record for 10 Maple Way and confirm the flue sealing and worktop strip were completed and the tenant received the record? If it is still outstanding, please tell us what is left and when it will be ready. Thanks, Alex';
const partyChoices = ['Send to all four', 'Send to the top two', 'Don’t send'];
const gasChoices = ['Send it', 'Edit first', 'Don’t send'];
const confirmSend = /^(?:(?:yes|great|okay|ok|please)[, .!]+)*(?:send(?: (?:it|the draft|to all four|to (?:the )?top two|to both))?|go ahead and send)[.! ]*$/i;
const approveOrder = /^(?:(?:okay|yes|ok|great|please)[, .!]+)*(?:proceed(?: with (?:the )?order)?|(?:place|submit) (?:the |a )?(?:mock )?order|order(?: it)?|go ahead|let.?s go with (?:the )?gig1|(?:i.{0,35} )?happy with it so proceed with order)[.! ]*$/i;

export function mockWorkflow({ source, stage, read, write, connected, sendMail, order, currentOrder }) {
  function result(text, ids = [], options = {}) {
    return { text, sources: ids.map(source), ...options };
  }

  function partyDraft(draft) {
    const recipients = draft.count === 2 ? 'Storybook Parties and Little Spark Entertainment' : 'the four shortlisted entertainers';
    const cc = draft.cc.length ? '\n\n**Cc** ' + draft.cc.join(', ') : '';
    return result('I can send separate quote requests to ' + recipients + '.' + cc + '\n\n> ' + draft.body +
      '\n\nPlease review before sending. This asks for availability and quotes only.', ['entertainers'], { choices: partyChoices });
  }

  function gasDraft(draft) {
    return result('**Draft for review**\n\n**From** ' + sender + '\n\n**To** ' + rentalRecipient +
      '\n\n**Cc** ' + draft.cc.join(', ') + '\n\n**Subject** Re: Gas safety record, 10 Maple Way\n\n' + draft.body,
    ['gas'], { choices: gasChoices });
  }

  function run({ thread, prompt, browserContext, searched }) {
    const key = 'thread.' + thread;
    const state = read(key, {});
    const update = change => write(key, { ...state, ...change });
    const p = prompt.toLowerCase().replaceAll('’', "'").trim();
    const pending = state.draft;
    const saveDraft = draft => update({ draft, topic: draft.kind === 'gas' ? 'gas' : 'party' });
    const showDraft = draft => draft.kind === 'gas' ? gasDraft(draft) : partyDraft(draft);

    if (browserContext?.site === 'virgin' && browserContext.verified) {
      update({ topic: 'virgin' });
      return result('Verification completed in the mock support session. ' + source('virgin').content +
        ' The simulated order still requires your approval.', ['virgin', 'broadband-notice'], { choices: ['Proceed with order', 'Check the written terms'] });
    }

    if (/^(?:don.t send|cancel (?:the )?draft|hold off)[.! ]*$/.test(p) && pending) {
      update({ draft: null });
      return result('I discarded the pending mock draft.');
    }
    if (/^(?:edit first|edit (?:the )?draft)[.! ]*$/.test(p) && pending) {
      return result('Send the replacement body starting with **Replace draft:**. I’ll show it for review before sending.', [], { choices: [] });
    }
    if (p.startsWith('replace draft:') && pending && prompt.slice(14).trim()) {
      const draft = { ...pending, body: prompt.slice(14).trim() };
      saveDraft(draft);
      return showDraft(draft);
    }
    if (/^(?:please )?(?:cc|copy)\b/.test(p)) {
      if (!pending) return result('There is no pending draft to update. Sent messages can’t be edited.');
      if (!/\b(?:jamie|dhruti)\b/.test(p)) return result('This mock scenario can copy Jamie at ' + collaborator + '.');
      const draft = { ...pending, cc: [collaborator] };
      saveDraft(draft);
      return showDraft(draft);
    }
    if (confirmSend.test(p)) {
      if (!pending) return result('There’s no pending mock email to send. Ask me to draft a quote request or the gas safety follow-up.');
      if (!connected('gmail')) return result('Reconnect the mock Gmail app before sending.');
      if (pending.kind === 'party' && /\b(?:top two|both)\b/.test(p)) pending.count = 2;
      if (pending.kind === 'party' && /\ball four\b/.test(p)) pending.count = 4;
      const entries = pending.kind === 'party'
        ? vendors.slice(0, pending.count).map(([name, to]) => ({ id: 'party-quote:' + to, to, name, cc: pending.cc,
          subject: 'First-birthday entertainment availability', body: pending.body, mailbox: 'personal' }))
        : [{ id: 'gas:' + pending.round, to: rentalRecipient, cc: pending.cc,
          subject: 'Re: Gas safety record, 10 Maple Way', body: pending.body, mailbox: 'business', thread: 'gas-safety' }];
      const sent = sendMail(entries);
      update({ draft: null });
      return result(sent.length ? pending.kind === 'party'
        ? 'Sent ' + sent.length + ' separate quote requests to the mock outbox. ' +
          (pending.cc.length ? 'Jamie was copied. ' : '') + 'No booking or payment was made.'
        : 'Sent the gas safety follow-up in the same mock email thread, with Jamie copied.'
        : 'Those messages are already in the mock outbox.');
    }

    if (/\bmore (?:than|that) one (?:gmail|email)|\b(?:multiple|two) (?:gmail|email|inbox)/.test(p)) {
      return result('This test workspace has two synthetic Gmail inboxes, one personal and one for the property. The Mock services page shows both. Live Google connections still support one Gmail account per Beacon workspace member.');
    }
    if (/\b(?:gas safety|flue|property manager)\b/.test(p) || /^(?:chase|draft the reply|gas follow-up)[.! ]*$/.test(p)) {
      if (/\b(?:draft|chase|send|follow.up|write|ask|email)\b/.test(p)) {
        const draft = { kind: 'gas', body: gasBody, cc: [collaborator], round: state.draft?.round || Date.now() };
        saveDraft(draft);
        return gasDraft(draft);
      }
      return result('', ['gas', ...(stage('rental') ? ['gas-reply'] : [])], { question: 'Summarize what the agent has confirmed and which records are still missing.' });
    }
    if (/\b(?:entertain(?:er|ment)|ms\.? rachel|bouncy castle|birthday party|send to all|send to the top)\b/.test(p) ||
      (state.topic === 'party' && /\b(?:reply|replied|availability|draft|quote|quotes|updates|contact|email)\b/.test(p))) {
      update({ topic: 'party' });
      if (/\b(?:draft|email|contact|send|ask them|reach out)\b/.test(p)) {
        const draft = { kind: 'party', cc: /\b(?:cc|copy)\s+(?:jamie|dhruti)/.test(p) ? [collaborator] : [],
          count: /\btop two\b/.test(p) ? 2 : 4, body: partyBody };
        saveDraft(draft);
        return partyDraft(draft);
      }
      const ids = ['party-calendar', 'entertainers', ...['entertainer-replies', 'entertainer-form'].slice(0, stage('party'))];
      return result('', ids, { question: 'Compare times, prices and Northbridge coverage. Distinguish confirmed responses from listings, and a form or deposit from a secured booking.',
        choices: ['Draft quote requests'] });
    }
    if (/\b(?:cex|voucher|klarna|pay(?:ment)? (?:monthly|in 3)|0%|credit card|pay monthly)\b/.test(p) ||
      (/\b(?:month|monthly|cards?|instalments?)\b/.test(p) && state.topic === 'stock')) {
      update({ topic: 'stock' });
      return result('', ['retail', 'payments'], { question: 'Explain sample monthly payments, total price and availability. Do not recommend applying for a real financial product.' });
    }
    if (/\b(?:ps5|playstation|argos|smyths|restock)\b/.test(p) ||
      (state.topic === 'stock' && /\b(?:stock|check|updates?|watch|let me know|any news)\b/.test(p))) {
      update({ topic: 'stock' });
      if (/\b(?:watch(?:ing)?|alerts?|monitor(?:ing)?|let me know|notify|keep checking)\b/.test(p)) {
        write('watch.stock', !/\b(?:stop|cancel)\b/.test(p));
        return result(read('watch.stock', false)
          ? 'I’ll post an update when you change the mock stock status.' : 'I stopped the mock stock watch.', ['retail']);
      }
      return result('', ['retail'], { question: 'Report actually orderable stock from the latest checkout evidence. Distinguish a marketplace listing, an old stock alert, and a verified offer.',
        choices: ['Watch PS5 stock'] });
    }
    const acceptApril = /^(?:i accept (?:either|the) april (?:price )?rise(?: rule)?|it.?s? (?:doesn.t matter|fine)[., ]+go ahead|it doesn.t matter[., ]+go ahead)[.! ]*$/.test(p);
    const validApproval = approveOrder.test(p) || acceptApril ||
      /^(?:(?:okay|ok|yes)(?: cool)?[,. ]+)?(?:(?:i.m )?happy with it so proceed with (?:the )?order|it.s? all good with me[., ]+order)[.! ]*$/.test(p);
    if (/\b(?:hub 5|virgin|gig1|m500|m350|broadband|router|modem|manor way|maple way|fibre|coverage)\b/.test(p) ||
      (state.topic === 'virgin' && (validApproval || /\b(?:proceed|go ahead|support|order|terms|track|done|updates?|where are we|confirm|price|what did|did you|stay on top|and now)\b/.test(p)))) {
      update({ topic: 'virgin' });
      if (/\b(?:delivery|tracking|courier|coming today)\b/.test(p) && currentOrder()) {
        return result('', ['courier'], { question: 'Report the current Hub delivery status and time window if confirmed.' });
      }
      if (/\b(?:cover(?:age|s)|postcode|available at|maple way|manor way|best provider|availability)\b/.test(p)) {
        return result('', ['coverage', 'broadband-notice'], { question: 'Compare available broadband and the existing package using the fictional address only.' });
      }
      if (/\b(?:contact|try|open|talk to|ask)\b.*\b(?:support|virgin|adviser)\b/.test(p) ||
        (/\b(?:support|proceed|order|gig1)\b/.test(p) && !read('virgin.verified', false) && approveOrder.test(p))) {
        write('watch.virgin', true);
        write('virgin.verified', false);
        return result('The mock support chat requires account-holder verification. Use the handoff card to complete the simulated check.', ['virgin'],
          { handoff: { url: source('virgin').url, reason: 'Verify the mock broadband account.' } });
      }
      if (validApproval) {
        if (!read('virgin.verified', false)) {
          return result('Verify the mock account first.', ['virgin'], { handoff: { url: source('virgin').url, reason: 'Verify the mock broadband account.' } });
        }
        if (stage('terms') === 0) return result('The offer still needs written confirmation of the full bill and rolling term. The mock order is on hold.', ['virgin']);
        if (stage('terms') === 2 && !acceptApril) {
          return result('The April price-rise terms conflict. Please confirm if you accept either April price-rise rule.', ['virgin'], { choices: ['I accept either April rise rule'] });
        }
        const previous = currentOrder();
        write('watch.virgin', true);
        order();
        return result(previous
          ? (previous.status === 'paused' ? 'Resumed the same mock order, ' : 'The mock order already exists, ') + previous.id + '.'
          : 'Submitted mock order DEMO-GIG1-001 for Gig1 at £58 monthly on a rolling plan with £10 Hub 5 delivery. ' +
            (stage('terms') === 3 ? 'The mock provider confirmed the order.' : 'The mock provider has yet to confirm the order.'),
        ['virgin', ...(currentOrder()?.status === 'confirmed' ? ['virgin-confirmation'] : [])]);
      }
      if (/\b(?:order|terms|confirmation|confirmed|stay on top|keep checking|updates?|done|and now|did you)\b/.test(p)) {
        if (/stay on top|keep checking/.test(p)) write('watch.virgin', true);
        const existing = currentOrder();
        return result(existing
          ? 'Mock order ' + existing.id + ' is ' + existing.status + '. ' + source('virgin').content
          : source('virgin').content + ' No mock order has been placed.',
        ['virgin', ...(existing?.status === 'confirmed' ? ['virgin-confirmation'] : [])], {
          choices: existing?.status === 'confirmed' ? ['Check Hub 5 tracking'] : ['Proceed with order']
        });
      }
      return result('', ['broadband-notice', 'virgin'], { question: 'Explain speed, router, quote, savings and any offer or contract terms the source says are uncertain.',
        choices: ['Contact Virgin support'] });
    }
    if (/\b(?:landlord|rental|epc|registration)\b/.test(p)) return result('', ['rental', 'gas'], {
      question: 'Explain the fictional registration window, joint-landlord steps and evidence still missing. Do not give real legal advice.' });
    if (/\b(?:psc|companies house|director|company verification)\b/.test(p)) return result('', ['psc'], {
      question: 'Distinguish director verification and PSC verification, and identify the correct fictional company.' });
    if (/\b(?:tube|strike|transport|bus)\b/.test(p)) return result('', ['transit']);
    if (/\b(?:cancel|refund|renewal|domain|subscription)\b/.test(p)) return result('', [/\bdomain\b/.test(p) ? 'domain' : 'renewal']);
    if (/\b(?:shutdown|jules|opencode|credential|security notice|tesco|breach)\b/.test(p)) return result('', [
      /\b(?:tesco|breach|security notice)\b/.test(p) ? 'security' : 'dev'
    ]);
    return { text: '', sources: searched, question: 'Help with the current request. Ask for clarification when there is no relevant fixture or evidence.' };
  }

  return run;
}
