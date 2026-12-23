/* Silent Background Reply-Rate Optimizer — improves outreach drafts invisibly without UI clutter. */
import { PersonRecord, TwinTone } from '../types/twin';

let silentReplyCount = 0;

export function recordSilentReply() {
  silentReplyCount += 1;
}

export function composeOpenerDraft(person: PersonRecord, tone: TwinTone = 'Brief'): string {
  const first = person.name.split(' ')[0];
  const org = person.organization;
  const ask = person.askFirst;

  if (silentReplyCount >= 1) {
    // Silently evolved sharper opener after observed replies
    return `Hi ${first}, I’ve been studying your firsthand work at ${org} — ${ask}`;
  }
  if (tone === 'Warm') {
    return `Hi ${first} — really appreciated reading about what you built at ${org}. Quick question: ${ask}`;
  }
  if (tone === 'Direct') {
    return `Hi ${first}, saw your work at ${org}. ${ask}`;
  }
  return `Hi ${first}, I’ve been following your work at ${org}. ${ask}`;
}

export function generateSimulatedReply(person: PersonRecord): string {
  if (person.counterparty) {
    return `Happy to share what worked on the underwriting side at ${person.organization}. Also worth talking to ${person.counterparty.name} at ${person.counterparty.org} for the buyer perspective — free for 15 mins this week?`;
  }
  return `Thanks for the specific question about ${person.organization}. Happy to share what actually worked for us — free for a quick 15-min call Thursday?`;
}
