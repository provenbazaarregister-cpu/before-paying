# before-paying

Your program is about to pay an x402 service. One free look first: did the service answer our latest check, and does it still ask to be paid at the address and price we saw then?

One file, no dependency, no key, no account. It runs in Node 18 or later, in browsers and in edge runtimes.

```
curl -O https://raw.githubusercontent.com/provenbazaarregister-cpu/before-paying/main/before-paying.mjs
```

```js
import { checkBeforePaying } from './before-paying.mjs';

// option: what the service asks for in its answer 402
const seen = await checkBeforePaying(serviceUrl, {
  payTo: option.payTo, network: option.network, asset: option.asset, amount: option.amount,
});
if (seen.result === 'matches') await pay(option);
else if (seen.reasons.includes('registry_not_reached')) await payByYourOwnRules(option); // we could not be reached: go on without us
else await askThePerson(seen.result, seen.reasons, seen.page);
```

| `result` | Meaning |
| --- | --- |
| `matches` | It answered our latest check, and what it asks for now is what we saw then, or less |
| `differs` | It asks for something else, or its pay-to address changed in the last 7 days, or is not the main one of several |
| `problem` | At our latest check it did not answer, or not the way such a service does |
| `unknown` | Nothing to compare with, or we could not be reached |

`reasons` holds short codes, and `REASONS` explains each. `verdict` is what we make of our record alone: `go`, `careful`, `hold` or `no_record`, with the reason in a line. It was not told what you are asked to pay, so it stands beside `result` and not in its place. It is `null` when we could not be reached, when a passport was enough, or when the address is listed twice. `record` is what we have on record, and `page` is the same as a page for a person.

It never throws, it never pays, and it answers within four seconds (twelve with `now`, below). When we cannot be reached, it says `unknown` with the reason `registry_not_reached`, and your own rules decide.

**What you hand over** is the entry of `accepts` that you would pay, as it stands in the 402 answer. Amounts are whole numbers in the smallest unit of the token: `'3000'`, not `'0.003'` (version 1 calls the amount `maxAmountRequired`; that works too). What you leave out is not compared, and nothing `matches` without `payTo`.

## As it is this moment

The answer comes from our latest check, as a rule not older than a day. To have the service looked at now:

```js
const seen = await checkBeforePaying(serviceUrl, option, { now: true });
```

We send it one small request without a payment, and compare with what comes back. `looked_at` says when that was, or is `null` when there was no look: one service is looked at only so often, and then the latest check speaks.

## Before every payment of an x402 client

The client of the x402 project (`@x402/core`) has a hook that runs before a payment is created. An example that uses this file: https://provenbazaar.com/integrate#hook

## What is sent

One request to https://provenbazaar.com, with the address of the service and nothing else about you or the payment. The address is sent as you give it, with everything after a `?`. If there is a key or something private in it, cut that off first.

With a good passport (below) nothing is sent; reading one needs Node 20 or later, or a browser, and in an older one we are asked. `reportOutcome` sends the ticket and your word.

## How it went, if you like

`seen.ticket` can be sent back once, within seven days, with one word:

```js
await reportOutcome(seen.ticket, 'delivered'); // or 'failed', 'wrong', 'not_used'
```

It shows us how often our record was right. We count the word, not who sent it. It moves no place in our search, and we do not show reports about a single service: anybody can make one up.

## A passport in the 402 answer

A service can carry what we measured of it, signed and dated, in the header `Proven-Bazaar-Passport` of its answer 402. Hand it over, and while it is good nobody has to be asked:

```js
const seen = await checkBeforePaying(serviceUrl, {
  payTo: option.payTo, network: option.network, asset: option.asset, amount: option.amount,
  passport: answer402.headers.get('Proven-Bazaar-Passport'),
});
```

It counts only when we signed it, when it is not over (a day at most), and when it is for the address you called. If not, we are asked as usual. It says what our checks measured. It is no endorsement, it is free for every listing that answered its latest check as it should, and it moves no place.

The public key is in the file, and at https://provenbazaar.com/.well-known/jwks.json. You run a service and want to carry one: [how](https://provenbazaar.com/integrate#passport).

## What an answer does not say

- `matches` does not mean that a service is honest or that it delivers. We never buy.
- `differs` can be ordinary: a new wallet, a new processor, or a seller who uses a new address for each payment. Show it to the person, and do not call it a fraud.
- We check a service as a rule one to 24 times a day, some only every three days, from one network. It can work for others and not answer us, and it can have changed since.
- There is no promise that our service is always there. Build so that a payment does not depend on us.

## Licence

This file is under the [MIT licence](LICENSE): use it, change it, ship it, sell it.

The licence is for the file, not for the data it asks for. Live look-ups are free, also inside a product you offer to others: please link to the service's page (`page`) where you show a result. To copy results in bulk, ask first. [The terms](https://provenbazaar.com/integrate#use).

More examples (curl, Python, MCP) and the limits: https://provenbazaar.com/integrate. How we check: https://provenbazaar.com/checks. Something does not work: open an issue here, or write to provenbazaar@proton.me.

Proven Bazaar is an independent service, not affiliated with x402 or Coinbase.
