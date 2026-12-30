// Before your program pays a service: what is on record about it, and whether the payment it asks for now is the one seen there.
// SPDX-License-Identifier: MIT. Copyright (c) 2026 Proven Bazaar. The licence is for this file, not for the data it asks for.
//
//   import { checkBeforePaying } from './before-paying.mjs';
//   const seen = await checkBeforePaying('https://api.example.com/data', { payTo: '0x...', network: 'eip155:8453', asset: '0x...', amount: '3000' });
//   if (seen.result !== 'matches' && !seen.reasons.includes('registry_not_reached')) askThePerson(seen.reasons);
//
// The second argument is what the service asks for in its answer 402, as it stands there: `amount` in the smallest unit of the token
// ('3000', not '0.003'). All of it is optional. What you leave out is not compared; without any of it you see the record alone.
// One request to the registry below, or two, with the address of the service and nothing else about you or the payment. The address is sent
// as you give it, with everything after a "?": if there is a key or something private in it, cut that off first. No key, no dependency.
// Runs in Node 18 or later, in browsers, and in edge runtimes.
//
// -> { result, reasons, record, page }
//   result   'matches'   it answered the latest check, and what it asks for now is what was seen then
//            'differs'   it asks for something else than at the latest check, or the pay-to address is new (the last 7 days)
//            'problem'   at the latest check it did not answer, or not the way such a service does
//            'unknown'   nothing to compare with: not on record, not checked lately, or the registry could not be reached
//   reasons  short codes, the same words for the same thing: see REASONS
//   record   what the registry has on record for this address, or null
//   page     the record as a page for a person, or null
//
// It answers within four seconds (option `timeout`, in milliseconds), whatever happens: also when the address has to be looked up twice.
// If we are down, that is `unknown` with the reason `registry_not_reached`: let your own rules decide then, and do not stop a payment because of us.
//
// It never throws, it never pays, and it decides nothing: what to do with the answer is up to you. "matches" does not mean that a service is
// honest or that it delivers. "differs" can be ordinary: some sellers use a new address for each payment (reason "pay_to_changes_often").

const REGISTRY = 'https://provenbazaar.com';

export const REASONS = {
  not_on_record: 'The registry has no record for this address.',
  not_checked_lately: 'There is no result of the last four days.',
  registry_not_reached: 'The registry did not answer in time.',
  other_payment_option: 'It was seen with another network or token, so there is nothing to compare this payment with.',
  no_payment_request: 'At the latest check it asked for no payment that could be read, so there is nothing to compare this one with.',
  not_answering: 'It did not answer the latest check.',
  unexpected_answer: 'It answered the latest check, but not the way such a service does.',
  payment_request_problem: 'Its payment request was not well-formed at the latest check.',
  pay_to_differs: 'It asks for payment to another address than at the latest check.',
  amount_higher: 'It asks for more than at the latest check.',
  amount_not_compared: 'The amount could not be compared: it has to be a whole number, in the smallest unit of the token.',
  pay_to_new: 'Its pay-to address changed in the last 7 days.',
  pay_to_changes_often: 'Its pay-to address changes often: some sellers use a new one for each payment.',
  sign_in_required: 'It asks for an account or a key.',
};

const WEEK = 7 * 86400000;
const PROBLEM = ['not_answering', 'unexpected_answer', 'payment_request_problem'];
const DIFFERS = ['pay_to_differs', 'amount_higher', 'pay_to_new'];
// Addresses that begin with 0x are the same in capital and small letters; all others are compared as they are.
const same = (a, b) => String(a) === String(b) || (/^0x/i.test(String(a)) && String(a).toLowerCase() === String(b).toLowerCase());
const whole = (value) => (/^\d{1,78}$/.test(String(value)) ? BigInt(value) : null);

export function compare(checks, asked = {}, now = Date.now()) {
  const reasons = [];
  if (!checks || ['not_checked_yet', 'not_checked_recently', 'declined'].includes(checks.status)) return { result: 'unknown', reasons: ['not_checked_lately'] };
  if (checks.status !== 'answering' || checks.detail === 'missed_last_check') reasons.push('not_answering');
  else if (checks.detail === 'sign_in_required') reasons.push('sign_in_required');
  // (payment_required: an MCP server that asks for payment first, as it should.)
  else if (checks.detail !== 'ok' && checks.detail !== 'payment_required') reasons.push('unexpected_answer');
  const seen = checks.payment_request;
  if (seen && seen.well_formed === false) reasons.push('payment_request_problem');
  let compared = !asked.payTo && !asked.amount;
  if (seen && seen.well_formed) {
    if (seen.pay_to_changes >= 3) reasons.push('pay_to_changes_often');
    // (An address that was away for some hours and came back is not new: the registry says so with `pay_to_new_since: null`.)
    const since = seen.pay_to_new_since !== undefined ? seen.pay_to_new_since : seen.pay_to_changes > 0 ? seen.pay_to_unchanged_since : null;
    if (since && now - Date.parse(since) < WEEK) reasons.push('pay_to_new');
    if ((asked.network && !same(asked.network, seen.network)) || (asked.asset && !same(asked.asset, seen.asset))) reasons.push('other_payment_option');
    else {
      if (asked.payTo && !same(asked.payTo, seen.pay_to)) reasons.push('pay_to_differs');
      const [is, was] = [whole(asked.amount), whole(seen.amount)];
      const given = asked.amount !== undefined && asked.amount !== null;
      if (given && (is === null || was === null)) reasons.push('amount_not_compared');
      else if (given && is > was) reasons.push('amount_higher');
      compared = true;
    }
  }
  if (!compared && !reasons.includes('other_payment_option') && !(seen && seen.well_formed === false)) reasons.push('no_payment_request');
  const has = (codes) => codes.some((code) => reasons.includes(code));
  return { result: has(PROBLEM) ? 'problem' : has(DIFFERS) ? 'differs' : compared && !has(['amount_not_compared']) ? 'matches' : 'unknown', reasons };
}

export async function checkBeforePaying(address, asked = {}, { registry = REGISTRY, timeout = 4000, fetch: ask = globalThis.fetch } = {}) {
  const lookUp = async (url, signal) => {
    const res = await ask(`${registry}/v1/check?url=${encodeURIComponent(url)}`, { signal, headers: { accept: 'application/json' } });
    if (res.status === 400) return { match: 'none' };
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  };
  try {
    // One limit for both look-ups together, so that a payment never waits twice.
    const signal = AbortSignal.timeout(timeout);
    const url = String(address).split('#')[0];
    let found = await lookUp(url, signal);
    // An address with values in it (?city=Paris) is on record without them.
    if (found.match !== 'endpoint' && url.includes('?')) found = await lookUp(url.split('?')[0], signal);
    if (found.match !== 'endpoint') return { result: 'unknown', reasons: ['not_on_record'], record: null, page: null };
    const at = (listing) => Date.parse(listing.checks && listing.checks.last_checked) || 0;
    const record = [...found.listings].sort((a, b) => at(b) - at(a))[0];
    return { ...compare(record.checks, asked), record, page: `${registry}/listing/${record.id}` };
  } catch {
    return { result: 'unknown', reasons: ['registry_not_reached'], record: null, page: null };
  }
}
