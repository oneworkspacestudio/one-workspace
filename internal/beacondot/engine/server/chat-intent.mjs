import { validEmail } from './google.mjs';

const confirmation = /^(?:(?:yes|okay|ok|great),?\s+)?(?:send it|send the (?:email|reply|draft)|go ahead and send(?: it)?|send)[.! ]*$/i;
const command = /^(?:please\s+|(?:can|could|would) you\s+)?/i;
const mailVerb = /^(?:draft|prepare|write|send|email|reply|chase|follow[ -]up)\b/i;
const addressMention = /[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const privateLookup = /\b(?:gmail|inbox|my email|my emails|my drive|google drive|my calendar|google calendar|email thread|reply from)\b/i;
const spendingReview = /\b(?:save (?:me )?money\b(?!\s+on\b)|my subscriptions|duplicate charges|subscription charges|review (?:my )?(?:bills|spending))\b/i;

export function chatIntent(prompt) {
  const request = prompt.replace(command, '').trim();
  const link = /https:\/\/mail\.google\.com\/mail\/(?:u\/\d+\/)?#(?:all|inbox|sent)\/([a-z0-9_-]{1,128})/i.exec(request);
  const next = request.replace(/https:\/\/\S+/g, ' ');
  const [to, cc] = next.split(/\bcc\s*:?\s*/i, 2).map(part => (part.match(addressMention) || [])
    .map(value => value.replace(/[.,]$/, '')).filter(validEmail));
  const wantsEmail = mailVerb.test(request) && !/^(?:send|email) me\b/i.test(request) &&
    (/\b(?:email|reply|draft|chase|follow[ -]up)\b/i.test(request) || Boolean(to?.length || link) || /^email\b/i.test(request));
  const wantsEdit = /^(?:edit\b|change\b|remove\b|take\b|replace\b|send it (?:but|without)\b)/i.test(request);
  const wantsSavings = spendingReview.test(request);
  const apps = new Set();
  if (link || wantsSavings || wantsEmail && !to?.length || /\b(?:gmail|inbox|my emails?|email thread|reply from)\b/i.test(request)) apps.add('gmail');
  if (/\b(?:my drive|google drive|(?:find|gather|get|look for|check)\b.{0,45}\b(?:the |my )?(?:documents|paperwork|certificate))\b/i.test(request)) apps.add('drive');
  if (/\b(?:my calendar|google calendar|my (?:appointment|events))\b/i.test(request)) apps.add('calendar');
  const terms = request.replace(/https?:\/\/\S+|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, ' ')
    .replace(/\b(?:in|my|the|a|for|about|to|from|it|can|you|please|find|get|look|look up|search|reply|send|write|draft|prepare|email|emails|gmail|google|drive|calendar|inbox|and|out|check|on|of|me|what|when|is|there|did|arrived|any|news|follow|up|chase)\b/gi, ' ')
    .match(/[\p{L}\p{N}'-]{2,}/gu)?.slice(0, 6) || [];
  return { wantsEmail, wantsEdit, confirm: confirmation.test(request), privateLookup: privateLookup.test(request) || Boolean(link),
    apps: [...apps], to: to || [], cc: cc || [], gmailQuery: link ? 'id:' + link[1] :
      wantsSavings ? 'newer_than:90d {subscription renewal "price change" "payment receipt" "billed you"} -category:promotions' :
        terms.map(word => '"' + word + '"').join(' '),
    driveQuery: terms.slice(0, 2).join(' '), calendarQuery: terms.join(' ') };
}
