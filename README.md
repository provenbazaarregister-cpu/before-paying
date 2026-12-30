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
| `matches` | It answered our latest check, and what it asks for now is what we saw then |
| `differs` | It asks for something else, or its pay-to address changed in the last 7 days |
| `problem` | At our latest check it did not answer, or not the way such a service does |
| `unknown` | Nothing to compare with, or we could not be reached |

`reasons` holds short codes, and `REASONS` explains each. `record` is what we have on record, and `page` is the same as a page for a person.

It never throws, it never pays, and it answers within four seconds.

**Amounts** are whole numbers in the smallest unit of the token, as they stand in the 402 answer: `'3000'`, not `'0.003'`. What you leave out is not compared.

## What is sent

One request to https://provenbazaar.com, or two, with the address of the service and nothing else about you or the payment. The address is sent as you give it, with everything after a `?`. If there is a key or something private in it, cut that off first.

## What an answer does not say

- `matches` does not mean that a service is honest or that it delivers. We never buy.
- `differs` can be ordinary: a new wallet, a new processor, or a seller who uses a new address for each payment. Show it to the person, and do not call it a fraud.
- We check a service about once a day, from one network. It can work for others and not answer us, and it can have changed since.
- There is no promise that our service is always there. Build so that a payment does not depend on us.

## Licence

This file is under the [MIT licence](LICENSE): use it, change it, ship it, sell it.

The licence is for the file, not for the data it asks for. Live look-ups are free, also inside a product you offer to others: please link to the service's page (`page`) where you show a result. To copy results in bulk, ask first. [The terms](https://provenbazaar.com/integrate#use).

More examples (curl, Python, MCP) and the limits: https://provenbazaar.com/integrate. How we check: https://provenbazaar.com/checks. Something does not work: open an issue here, or write to provenbazaar@proton.me.

Proven Bazaar is an independent service, not affiliated with x402 or Coinbase.
