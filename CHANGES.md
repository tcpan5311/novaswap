# What has changed

This page begins with the latest version. After that, it lists what earlier versions have added, and the errors that were found in the first web application and in the updated contracts.

## The latest version

### New pages

| Page | What it does |
| --- | --- |
| Pools | Lists all pools with their value, yearly rate and volume. A search, the fee and a switch for pools that do not exist yet narrow the list down. |
| Positions | Lists the open positions with their value, their fees and the place of the price in their range. The largest pools follow below. |
| Create position | Lets the user choose one of the existing pools and deposit into it. |
| Create pool | Lets the user choose two tokens, a fee and a price. The pool and its first position are created together. |
| Portfolio | Shows everything that the user owns, in the sections Overview, Tokens, Pools, NFTs and Activity. |

The addresses of the earlier pages lead to the new ones. Small screens have a menu for the pages now.

### One confirmation for every operation

| Operation | Confirmations before | Confirmations now |
| --- | --- | --- |
| Create a pool with its first position | 6 | 1 |
| Create a position in an existing pool | 3 | 1 |
| Add liquidity to a position | 3 | 1 |
| Swap | 2 | 1 |
| Place a limit order | 2 | 1 |
| Collect the fees of several positions | One for each position | 1 |

[PROJECT_GUIDE.md](PROJECT_GUIDE.md#how-one-confirmation-is-enough) explains how this works, and when a foreign token still needs a second one.

### Speed

The times were measured with the built application, 30 positions and 120 swaps. The second pair of columns imitates a node that needs a tenth of a second for each answer, like one on the internet.

| Measurement | Before | Now | Before, distant node | Now, distant node |
| --- | --- | --- | --- | --- |
| Start page until all data has arrived | 0.33 s | 0.18 s | 1.12 s | 0.65 s |
| Page with the positions and pools until all data has arrived | 0.52 s | 0.32 s | 1.81 s | 0.70 s |
| Click on Pools until the numbers are visible, first time | 0.42 s | 0.17 s | 1.82 s | 0.66 s |
| The same click later | 0.43 s | 0.04 s | 1.65 s | 0.04 s |
| Create a pool, from the button to the message | 0.84 s | 0.24 s | 3.86 s | 1.83 s |
| Swap, from the button to the message | 0.32 s | 0.09 s | 1.31 s | 0.82 s |

These changes made the difference:

* The addresses of pools are calculated in the browser. The contracts are not asked for them any more.
* The contract returns all positions of an account at once. Before, the page asked for every position that anybody had ever created.
* Pools, positions and activities stay in memory, so the page shows them at once and updates them quietly.
* The page asks for the addresses of the contracts while it is still loading, and restores the wallet at the same time.
* The charts are loaded only when they are needed. The page for a new pool needs 362 kB of scripts instead of 466 kB.
* With `npm run dev`, the server prepares all pages right after its start. The first visit of a page took up to 2.7 seconds and now takes about 0.2 seconds.

### Look

* All tables share one new design with a tinted heading, clear lines, marks for the tokens, numbers that stand below each other and a footer that tells which rows are shown.
* The application uses one purple. The lighter purple of the periods and page numbers, which did not fit, is gone.
* Every token has its own mark and colour, wherever it appears.

### Errors that were removed

| Before | Now |
| --- | --- |
| On Anvil, the page or the order filler sometimes waited forever for a transaction that had been confirmed long ago. | Every transaction is found, however fast its block arrives. |
| After a click into the settings, the panel ignored the first click beside it. | One click beside the panel closes it. |

## Functions from the version before

| Function | What it does |
| --- | --- |
| Table of pools | TVL, APR and volume come from the pools and can be sorted in both directions. The volume covers a day, a week, a month, a year or any number of days. Pools that do not exist show zeros. |
| Limit | Orders wait for their price while the tokens stay in the wallet of the owner. They can be cancelled at any time and end on their expiry date. |
| Send | Tokens go to another account. The page checks the address, the amount and the balance first. |
| Settings behind the gear | The slippage is automatic or typed, and a transaction has a deadline. Both limits are checked by the contracts, for swaps, deposits and withdrawals. |
| Routes | A swap leads through up to three pools and may be split over several routes. Before, the page used only the direct pools of a pair, although the contracts could do more. |
| Max button | One click fills in the whole balance. |

The search for routes follows the automatic router of Uniswap. Both were compared in 3,000 random markets. They found the same split in every case, and the same 34 cases had no solution.

## Errors that were removed in the version before

| Before | Now |
| --- | --- |
| After a restart of the local blockchain, MetaMask failed with "could not coalesce error" until its history was cleared. | The page adjusts the local blockchain to the memory of MetaMask before the first transaction. Nothing has to be cleared. |
| Messages from MetaMask appeared as technical text. | The page looks for the cause inside the message and explains it. |
| A transaction that failed on the blockchain gave no reason. | The page asks for the reason and shows it. |
| Withdrawals had no minimum amounts, and no transaction had a deadline. | Both exist. |
| Withdrawing and collecting fees took two confirmations each. | One confirmation is enough. |

The remaining sections compare the first web application with the refactored one. The errors marked with a star were reproduced in the running old application. The others were found by reading the code.

## Amounts, prices and balances

| Before | Now |
| --- | --- |
| * Full range opened a range of only 15 percent around the price, from tick 83580 to 86580. | It covers every price, from tick -887220 to 887220 for the 0.3% fee. |
| * A swap of an exact amount asked for an approval that was a quintillion times too high. | The demo tokens need no approval any more. |
| * Everybody with the same price range shared one position, so one user could withdraw the tokens of another. | Each position has its own share. |
| * Fees stayed at zero after 13 swaps, and Collect Fee could never be pressed. | Fees are calculated live. The amount on the page is exactly the amount that is paid. |
| The value of every position was the fixed text $145.76, and earnings were always $0. | Both are calculated from the pools with USDC. |
| Several positions in the same range each showed the sum of all of them. | Each position shows its own share. |
| Prices below one were rounded down to zero, and Add Liquidity then did nothing. | Prices work down to 18 decimals. |
| * At a price of exactly one, the old contracts refused to sell the first token of a pair. | Both tokens can be sold at every price. |
| Tokens chosen in reverse order were mixed up, so the page compared an amount with the balance of the other token. | Amounts, labels and balances always follow the order of the pool. |
| The starting price of a new pool did not say in which direction it was meant. | The text names the unit, such as USDC per ETH. |
| Dragging allowed 25 percent, but typed limits jumped back to 15 percent. | Both allow 25 percent, and the suggestion is 15 percent. |
| Range limits always used steps of 60 ticks, which the 1% fee does not accept. | The steps follow the fee. |
| Each point of the price chart was an average up to the present moment. | Each point is the average of its own part of the period. |
| * The old contracts refused the fees 0.01% and 1%. | All four fees work, and a swap uses the pool with the best price. |
| Balances with 18 decimals ran out of their boxes. | Amounts show six decimals, or more when they are tiny, and are never rounded up. |

## Protection of the user

| Before | Now |
| --- | --- |
| The field for the maximum slippage was not connected to anything. | It limits swaps, deposits and withdrawals. Without a choice of the user, the page finds a fitting value. |
| Deposits accepted any price, without a minimum. | A deposit is cancelled when the price moves beyond the limit. |
| The swap asked for a new price when the button was pressed and used it without showing it. | A swap keeps to the price that was shown, within the slippage. |
| Next.js 15.2.0 and other packages had 43 known security problems, one of them critical. | The application runs on Next.js 16 without known problems. |

## Requests

| Action | Requests before | Requests now |
| --- | --- | --- |
| * Typing one deposit amount | 137 | 0 |
| * Typing 1.25 into the swap field | 49 | 1 |
| * Dragging a limit in 30 moves | 203 | 0 |

The same drag took 3.6 seconds before. It now takes about 1.5 seconds with `npm run dev` and 0.6 seconds in the built version.

Amounts and ranges are now calculated in the browser with the same integer mathematics that the contracts use. Requests that belong together travel as one.

## Behaviour of the pages

| Before | Now |
| --- | --- |
| Errors were written to the browser console only, and a failed deposit emptied the form. | A message explains what happened, and the form keeps its content. |
| * The Details link in the header led to an error page. | The header has working links to all main pages. |
| The connection was lost with every reload. | It is restored without asking. |
| The page did not notice when another account was chosen in MetaMask. | Balances and positions follow the account. |
| MetaMask on the wrong network led to failed transactions. | The application asks MetaMask to switch, and adds the network if needed. |
| A slow answer could replace a newer one. | Late answers are ignored. |
| A handle in the chart did not stay under the pointer. | It follows the pointer exactly, also on touch screens. |
| * After a short click, a handle stuck to the pointer. | It lets go when the button is released. |
| * A price that was set by dragging could not be edited. | It can be edited like any other text. |
| * The search for a token kept the text of the last search and hid the other tokens. | It starts empty every time. |
| The button between the two tokens exchanged the tokens but not their amounts. | The typed amount stays with its token. |
| Positions without any tokens stayed in the list. | They are hidden. |
| The dialog for withdrawals did not show how much the chosen percentage is. | It shows both amounts. |
| A pool that was created without a price could not be used. | The first deposit gives it a price. |
| Positions went missing from the list after another one had been destroyed. | The list finds all positions. |
| Nobody could add to a position whose range lies beside the price. | It asks for the one token that is needed. |
| The percent field could not be emptied, and 250 became 1. | It can be edited freely, and 100 is the highest value. |
| The periods below the chart and the NFT tab had no effect. | They show the chosen period and the picture of the position. |
| Clicking on step 2 skipped the check of step 1. | Step 2 opens when step 1 is complete. |
| An invalid link to a position left the page empty. | It leads back to the list with a message. |
| Two pages were wider than the screen, and on phones the forms were cut off. | Every page fits, from phones to large screens. |

## Contracts

The updated contracts passed all of their own tests, and a review against Uniswap V3 found no error in their logic. These changes were needed or useful:

* The compiler is Solidity 0.8.39 instead of 0.8.34.
* `FullMath.sol` calls the current version of PRBMath, and `solmate` and the test library are up to date.
* The picture of a position has a label for the fees 0.01% and 1%, and it says Upper tick instead of Upper text.
* `DemoToken.sol` is new. It is the token that the deployment creates. It trusts the contracts of NovaSwap and accepts signatures in place of approvals.
* `UniswapV3LimitOrders.sol` is new. It is the book of limit orders.
* `PoolInitializer.sol`, `SelfPermit.sol` and `TokenLists.sol` are new. They create a pool within a deposit, accept signatures and list the positions of an account.
* Both managers have the function `multicall`, which runs several calls in one transaction before a deadline.
* `removeLiquidity` takes minimum amounts, and `tryMulticall` in the quoter answers many questions at once.

The previous manager and position manager were larger than the limit of 24,576 bytes, so no public network would have accepted them. All current contracts are well below it.

## Structure

* Mantine is replaced by PrimeReact 10, styled with Tailwind. All custom CSS files are gone, except for one that holds the colours, sizes and shadows of the design.
* The two large page components with 1,660 and 1,158 lines are split into small ones. Calculations, forms, access to the blockchain and display are separate.
* The Uniswap SDK, `jsbi` and the discontinued MetaMask SDK are gone. The own calculations were compared with the SDK in 147,966 cases without a difference.
* One command compiles the contracts and updates the application, and a test makes sure that both match.

## What is still open

* Limit orders are filled as a whole and never in parts.
* The automatic tests use the original libraries of MetaMask and a simulated wallet. The browser extension itself was not part of them.
