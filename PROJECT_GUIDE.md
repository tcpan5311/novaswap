# NovaSwap project guide

NovaSwap is an exchange for ERC20 tokens that follows the design of Uniswap V3. Liquidity providers choose the price range in which their tokens work. Traders swap against that liquidity, through one pool or through a route of several pools.

This guide explains how the parts work. [GUIDE.md](GUIDE.md) shows how to configure, change, test and deploy them.

## How the project is organised

```text
contracts/
  core/                        the exchange itself
    UniswapV3Factory.sol         creates and registers pools
    UniswapV3Pool.sol            one token pair at one fee
    pool/                        the parts that a pool is built from
    libraries/                   the math for prices, ticks, fees and observations
  periphery/                   the contracts that people and apps call
    UniswapV3Manager.sol         swaps and liquidity
    UniswapV3NFTManager.sol      liquidity positions as NFTs
    UniswapV3Quoter.sol          the result of a swap without making it
    UniswapV3LimitOrders.sol     orders that wait for their price
    base/                        code that these contracts share
    libraries/                   routes, liquidity amounts and the NFT picture
  interfaces/                  what other contracts need in order to call these
  tokens/                      the demo token, which trusts the contracts above

scripts/                       deployment and the export to the web application

src/instrumentation.ts         prepares all pages when the development server starts

src/app/                       the web application
  api/                         addresses that the browser calls on the server
  blockchain/                  everything that reads from or writes to the contracts
  components/                  the pages and their parts, one folder for each page
  contracts/                   interfaces and bytecode, written by npm run compile
  forms/                       the entries of the user and what follows from them
  hooks/                       the link between components and state
  math/                        prices, ticks, liquidity and fees
  redux/                       the state that all pages share
  server/                      deployment, addresses, signed links and limit orders
  theme/                       the look of the PrimeReact components
  utils/                       texts, amounts and small helpers

test/
  integration/                 the full life of a pool, and swaps through several pools
  unit/                        one file per contract, pool part or library
  security/                    attacks that must fail
  invariant/                   rules that must hold after any sequence of actions
  app/                         the calculations, forms and transactions of the web application
  helpers/                     shared setup and test tokens
```

The core holds the funds and enforces the rules. The periphery makes the core easier to use and keeps no tokens between calls.

## The core

### Factory

The factory creates one pool for each token pair and fee. Four fees are available:

| Fee | Value in the contracts | Tick spacing |
| --- | --- | --- |
| 0.01% | 100 | 1 |
| 0.05% | 500 | 10 |
| 0.3% | 3000 | 60 |
| 1% | 10000 | 200 |

The address of a pool follows from the factory, the two tokens, the fee and the pool code. Any contract can therefore work out where a pool is, even before it exists. The factory publishes the hash of the pool code for this purpose.

### Pool

A pool is one contract, written in parts that share the same storage:

| File | What it covers |
| --- | --- |
| `UniswapV3Pool.sol` | Joins the parts and sets the starting price with `initialize` |
| `PoolStorage.sol` | All state, the settings from the factory and the lock against repeated entry |
| `PoolLiquidity.sol` | `mint`, `burn` and `collect` |
| `PoolSwap.sol` | `swap` |
| `PoolFlash.sol` | `flash` |
| `PoolOracle.sol` | `observe` and the number of stored price observations |

Four ideas explain most of the code:

1. Price. The pool stores the square root of the price of token0 in token1. The token with the lower address is always token0. Each tick is a price step of 0.01 percent, and a range starts and ends on ticks.
2. Liquidity. Only positions whose range contains the current price are active. When a swap moves the price across a tick, the liquidity that starts or ends there is added or removed.
3. Fees. The pool counts the fees earned per unit of liquidity. A position receives the growth of that counter inside its own range.
4. Callbacks. The pool never takes tokens by itself. It asks the caller to pay through a callback and then checks its balance.

## The periphery

`UniswapV3Manager` is the entry point for traders. It sells or buys an exact amount through one pool or along a route. It also adds liquidity as a position that belongs to the caller directly, who later removes it by calling `burn` and `collect` on the pool.

`UniswapV3NFTManager` holds positions on behalf of NFT owners. Every token has its own share of liquidity and fees, even when several tokens use the same range. Owners can add to a position, remove from it, collect what they are owed, transfer the token and destroy it once it is empty. The contract keeps a list of the tokens of every account, and `getPositionsOf` returns all of them with their state at once. It can also create a pool and give it a price with `createAndInitializePoolIfNecessary`.

Both managers and the book of limit orders run several calls in one transaction. The function `multicall` takes the calls together with a deadline. If the deadline has passed or one of the calls fails, none of them has any effect. One of the calls may be `selfPermitIfNecessary`, which presents a signature in place of an approval.

`UniswapV3Quoter` runs a swap, notes the result and cancels it. Apps should use it as a simulated call that costs no gas. Its function `tryMulticall` answers many questions at once and leaves the answer empty where a swap is not possible.

`UniswapV3LimitOrders` is the book of limit orders. An order names two tokens, the amount for sale, the least that its owner accepts, and an expiry date. The contract never keeps the tokens. It only has the permission to take them from the owner at the moment when the order is filled.

## How the parts work together

### A deposit

1. The user calls `mint` on one of the managers with the tokens, the range and the amounts.
2. The manager works out how much liquidity the amounts can fund at the current price, and asks the pool to add it.
3. The pool updates its ticks and the position, then calls the manager back for payment.
4. The manager moves the tokens from the user to the pool, and the pool checks that they arrived.
5. The deposit is cancelled if it used less than the minimum amounts of the user.

Withdrawals work the other way round. They are cancelled as well if they yield less than the minimum amounts.

### A swap

1. The trader calls the manager, which passes the swap to the pool.
2. The pool moves the price step by step. Each step ends at the next tick in use, at the price limit, or where the amount runs out.
3. The pool sends the output to the trader and calls the manager back for the input.

### A swap through several pools

A route lists tokens and fees in turn, from the token that is spent to the token that is received. For example, `UNI, 3000, WETH, 3000, USDC` sells UNI for USDC through two pools.

When the input is exact, the manager walks the route from start to end and feeds the output of each pool into the next one. When the output is exact, it starts at the last pool. Each pool is then paid by buying from the pool before it, until the trader pays the first one. Either way the whole route succeeds or nothing happens.

A large swap may use several routes side by side. They travel as one `multicall`, so they succeed or fail together.

### A limit order

1. The owner places the order, and the tokens stay in the wallet. The contract must be allowed to take them later. The demo tokens allow it by themselves, and for other tokens the owner gives the permission.
2. Anybody may call `fillOrder` with a route. The contract takes the tokens from the owner, sells them through the manager and has the output sent straight to the owner.
3. The call is cancelled if the owner receives less than the order asks for. Everything that the pools pay on top belongs to the owner too.
4. The owner can cancel the order at any time. After the expiry date, everybody can close it.

## The web application

The application runs on Next.js, with PrimeReact 10 for its components and Tailwind for their look.

### How a page gets its data

1. A component asks for data by dispatching an action from `redux/blockchain_thunks.ts`.
2. The action calls a function in `blockchain`, which talks to the contracts.
3. The answer goes into the shared state, and every component that uses it updates itself.

Components never call contracts themselves. Errors take the same way back and appear as a message in the corner of the page.

### How an entry becomes a transaction

1. The files in `forms` hold what the user has typed. They work out the matching amount of the other token and the reason why a button is not ready, without any request.
2. The button dispatches an action with the finished request.
3. The action checks the network of the wallet, collects the permissions that are missing, and sends everything as one transaction with its limits.
4. It waits for the result and loads the balances and prices that follow from it.

### How one confirmation is enough

An operation can consist of many steps. A new pool alone needs to be created, to get a price, to take two tokens and to store a position. Three ideas turn this into one transaction, so MetaMask asks only once.

1. The contracts do several steps in one call. `multicall` joins the creation of a pool with the first deposit, all parts of a split swap, or the fees of all positions.
2. The demo tokens trust the contracts of NovaSwap from the start, so there is nothing to approve. `DemoToken.sol` answers every question about the allowance of these contracts with the largest number.
3. The page asks the token first. It requests a permission only when the token says that one is missing.

A token that was not made for NovaSwap knows nothing about these contracts. The page then takes the shortest way that the token and the wallet offer:

| What is available | What the user does |
| --- | --- |
| The contract may already spend enough | Confirms one transaction |
| The wallet can run several calls as one, after the standard EIP-5792 | Confirms one batch, which contains the approval of the exact amount |
| The token accepts signatures, after the standard EIP-2612 | Signs once for free and confirms one transaction |
| None of these | Approves the token once and confirms one transaction |

The last two ways are needed once for each token and contract, because this permission has no limit. After that, one confirmation is enough.

The last case cannot be shortened by any contract. Only the owner of a token can allow others to spend it, and a normal account can call one contract in each transaction. The approval goes to the token and the operation goes to NovaSwap, so these are two transactions. `blockchain/batches.ts`, `blockchain/permits.ts` and `blockchain/transactions.ts` hold these steps.

### How a swap finds its route

1. `blockchain/routes.ts` lists every route through up to three pools that have liquidity. No route visits a token twice.
2. `blockchain/quotes.ts` asks the quoter what each route pays for 5 percent of the amount, for 10 percent and so on, up to all of it.
3. `blockchain/swap_split.ts` combines these offers. It starts with the best ones and adds one more route at a time, as long as this improves the result. Routes that share a pool are never combined, because each of them would change the price for the other.
4. All results count after network fees. A longer route or one more route must therefore earn more than it costs.

This is the method of the automatic router of Uniswap. The aim is the best result and not simply the shortest route. If two routes are equally good, the shorter one wins.

Two details are simpler here. All pools take part without a preselection, because three tokens form only twelve of them. The estimate of the network fee counts the pools of a route, but not the price ranges that a swap crosses.

### The settings of the user

`utils/trade_settings.ts` holds the slippage and the deadline, and the browser stores them. Every form turns the slippage into minimum or maximum amounts, and `blockchain/transactions.ts` adds the deadline to each `multicall`. The contracts check both.

Without a choice of the user, the slippage is automatic. For a swap, it follows from what it would cost others to exploit the order, compared with the size of the swap, and it stays between 0.5 and 5 percent.

### The numbers of the pools

`blockchain/pool_statistics.ts` reads everything from the blockchain. The TVL comes from the balances of a pool, and the volume from the swaps in its log. The APR compares the fees of the last 24 hours with the TVL. `blockchain/market_prices.ts` finds the prices in dollars. It takes USDC as one dollar and uses the pool with the most liquidity, if necessary by way of a third token.

The search begins at the block that `deployment-address.json` names as `DeploymentBlock`. If a node refuses to search many blocks at once, the page asks for smaller sections.

### The portfolio

`utils/portfolio.ts` values the balances, the positions and their fees with the same prices as the table of pools. A token without a pool has no price. The page shows it with its balance and leaves it out of the total.

`blockchain/activities.ts` finds out what an account has done. It collects the transfers and the orders of the account from the log and puts everything that belongs to one transaction together. A transaction in which the user has paid one token and received another one is a swap, for example. Nothing of this is stored anywhere else.

### What keeps the pages fast

* `blockchain/pools.ts` calculates the address of a pool, in the same way as the contracts do. The hash that this needs is in `src/app/contracts/pool_code_hash.json`.
* Questions that arise at the same moment travel to the node as one request.
* The shared state keeps pools, positions, statistics and activities. A page shows what is known at once and replaces it when the answer arrives. A late answer never replaces a newer one.
* A pool that has not changed stays the same object, so nothing that depends on it is calculated again.
* `components/liquidity_create/range_step.tsx` and `components/position_details/position_history.tsx` load the charts separately, because the chart library is the largest part of these pages.
* `layout.tsx` tells the browser to ask for the addresses of the contracts while the page is still loading.
* `src/instrumentation.ts` opens every page once when the development server starts. Otherwise, the server would compile each page only on the first visit.

### A new local blockchain

MetaMask remembers the last block and the number of transactions of every account. A restarted local blockchain begins at zero, which does not fit. `blockchain/local_chain.ts` compares both before every transaction. If necessary, it adds empty blocks, raises the transaction count of the account and shows MetaMask the latest transaction. It touches only blockchains with the ids 31337 and 1337.

### Prices and amounts

The files in `math` repeat the integer mathematics of the contracts with the BigInt type of JavaScript. An amount that the page shows is therefore the amount that the contract will use. Amounts stay whole numbers in the smallest unit of their token until they are displayed.

### The look

`globals.css` defines the colours, sizes and shadows of the design as Tailwind values. `theme/prime_theme.ts` gives every PrimeReact component its look with Tailwind classes. PrimeReact runs without a theme of its own, so there is no other place where styles come from.

### The server

The server has four tasks. It passes on the content of `deployment-address.json`, it signs and checks the links to positions, it deploys the contracts to a local blockchain on request, and it fills limit orders. It never holds the key of a user.

The pages ask the server to check the orders after every transaction, when a wallet connects, and every 15 seconds while the user has a waiting order. `server/order_filler.ts` then goes through all waiting orders. It fills those whose price has been reached and closes those that have expired. Its own account pays the network fees. This is the last test account on a local blockchain, and the account of `ORDER_FILLER_PRIVATE_KEY` everywhere else.

## What keeps funds safe

* The managers pay only when a real pool asks for it. They compare the caller with the address that the factory would give to that pool.
* A pool refuses any call that arrives while another one is still running.
* A pool accepts liquidity only after it has a price.
* A purchase of an exact amount is delivered in full or cancelled. Only a price limit set by the trader allows a smaller one.
* A limit order is filled only at the price of its owner or a better one, whoever fills it. The contract measures what has really arrived in the wallet of the owner.
* Each tick holds a limited amount of liquidity, the same as in the official pools, so that nobody can overload it for others.
* Deposits, withdrawals and swaps refuse numbers that are too large for their type. They never cut them off.
* A token transfer that reports failure cancels the whole transaction.
* The contracts that the demo tokens trust take tokens only from the account that has sent the transaction, or from the owner of a limit order at the price of the order. The tests in `TrustedTokenSecurity.t.sol` try to break this rule in every way that the contracts offer.

## Tests

`npm test` runs every test. The best place to start with the contracts is `test/integration/ProtocolLifecycle.t.sol`, which follows three users through seven steps:

1. Alice creates two pools and provides their first liquidity.
2. She mints a liquidity position as an NFT.
3. A trader swaps through one pool in both directions.
4. The trader swaps through two pools in both directions.
5. Bob adds liquidity to the existing pool.
6. The trader swaps again and gets a better price.
7. Alice and Bob withdraw everything, and the test checks their payouts and what is left in the pools.

The exact amounts in the tests also come out of the official Uniswap V3 pool when it is put in place of the NovaSwap pool. Tick constants such as `TICK_4545` are named after the price they are closest to.

The tests in `test/app` use the code of the web application itself. Each one that sends transactions starts its own blockchain and reaches it in the same way as the browser does. One of them compares `src/app/contracts` with the compiled contracts.

## Building and deploying

The contracts are compiled with Solidity 0.8.39 for the Cancun version of Ethereum or later, with the normal compiler pipeline. Every contract fits under the limit of 24,576 bytes.

`npm run deploy` takes care of the right order. The factory comes first. Then it deploys the manager, the NFT manager and the quoter, each with the address of the factory. These three read the hash of the pool code from it once, so a new version of the pool needs a new factory and new periphery contracts. The contract for limit orders receives the address of the manager. The demo tokens come last, because they need to know the contracts that they trust.

## Working on the code

* Every function has one sentence above it, and nothing else carries a comment. If a function needs more explanation, split it.
* Indentation uses tabs, and the body of a function starts on its own line.
* To add a fee, register it with its tick spacing in the constructor of the factory. Add it to `NFTRenderer.sol` and to `src/app/blockchain/fee_tiers.ts` as well.
* In TypeScript, every value is defined from the start. Optional fields, `undefined` and `any` are not used.
* `npm run lint` checks these rules.

## Good to know

* Create a pool and make its first deposit in one `multicall` of the NFT manager. With separate transactions, somebody else could set the price in between. Give minimum amounts in any case, because another person may have created the pool a moment earlier.
* The demo tokens are made for test networks. Everybody can create more of them, and they trust the contracts of one deployment. Remove both functions before you use the token for anything of value.
* Only a token that you create yourself can trust your contracts from the start. This cannot be added to a token that exists already.
* `swapExactInputSingle` has no minimum output. Traders who want one can send a route with a single pool to `swapExactInput`.
* Only calls that travel through `multicall` have a deadline. A direct call that waits for a long time still runs, within the limits that it carries.
* Limit orders need somebody who fills them. The server does it while people use the application. If orders should be filled at any hour, let another program send a POST request to `/api/limit_orders` regularly.
* The account that fills orders pays a network fee for each of them, however small the order is. Watch its balance on a public network.
* An NFT is credited with its fees when its liquidity changes. To collect fees alone, call `removeLiquidity` with zero and then `collect`.
* A swap that would use up all active liquidity is refused as a whole.
* The fees of flash loans stay in the pool and are not shared among liquidity providers.
* Tokens that keep part of every transfer do not work, because the pool insists on the full amount.
* The first deposit into a new pool also makes room for 64 price observations, which the price chart needs.
