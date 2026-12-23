# NovaSwap guide

This guide is for working with the project once it runs. It explains the numbers and settings on the pages, and it takes you from a changed contract to a changed page.

The file `run_novaswap_guide.md` shows how to run the project for the first time and leads through a test of all functions. It is delivered next to this project and not a part of it.

## Start the project

Prepare the project once with `npm install`, and copy `.env.example` to `.env.local`. Then run each of these commands in its own terminal, in this order:

```bash
npm run node
npm run deploy
npm run dev
```

The first command starts a local blockchain, the second one puts the contracts on it, and the third one starts the web application at http://localhost:3000. The development server prepares all pages right after its start, so give it a few seconds.

## Understand the numbers and settings

### The table of pools

The page Pools lists the pools that the tokens can form, in each of the four fees. Press a heading to sort by it, and press it again to turn the order around. All numbers come from the pools themselves. Pools that nobody has created yet are hidden at first. A switch above the table shows them with zeros.

| Column | Meaning |
| --- | --- |
| TVL | What the tokens in the pool are worth. One USDC counts as one dollar, and the other prices come from the pools with the most liquidity. |
| APR | What the pool would earn in a year in percent of its TVL, if every day brought as many fees as the last 24 hours. |
| Volume | Everything that was traded in the chosen period. You can choose one day, one week, one month or one year. Custom accepts 1 to 3650 days. |

A new local blockchain has no past, so all periods show the same volume at first.

### The portfolio

| Section | Meaning |
| --- | --- |
| Overview | The value of everything that your account holds in its wallet and in pools, and how it is spread over the tokens. |
| Tokens | The tokens in your wallet with their price and their share. |
| Pools | Your positions with their range, their value and the fees that you have not collected. One button collects all fees at once. |
| NFTs | The tokens that stand for your positions, with the picture that the contract draws for them. |
| Activity | Everything that you have done with the tokens and the contracts. You can search it and choose a period. |

The prices are the same as in the table of pools. A token that no pool connects with USDC has no price. The page shows its balance and leaves it out of the total.

### Swaps and their routes

A swap may lead through up to three pools. The page compares all routes in all fees and takes the best result after network fees, as Uniswap does. A large amount may be split over several routes that run in one transaction. The details below the amounts show the routes, the slippage, and the least that you receive or the most that you pay.

### The settings behind the gear

| Setting | Meaning |
| --- | --- |
| Max slippage | How much worse than the offer the result may be. Beyond that, the transaction is cancelled. Auto chooses between 0.5% and 5% for each swap and uses 0.5% for liquidity. You can enter your own value up to 50%. |
| Transaction deadline | How long a transaction may wait for its confirmation. The default is 30 minutes, and three days are the maximum. |

Both settings hold for swaps, deposits and withdrawals. The contracts enforce them, and your browser remembers them.

### Limit orders

A limit order sells a token at your price or a better one. Your tokens stay in your wallet until then, so keep them there. You can cancel the order at any time, and it ends by itself on its expiry date.

The web server fills the orders. It checks them after every transaction in the application, whenever somebody opens the application with a connected wallet, and every 15 seconds while the owner of a waiting order has it open. An order is filled as a whole, once the pools pay its full price after their own fees. The market price must therefore become a little better than your limit first.

## Restart the local blockchain

The local blockchain forgets everything when you stop it with Ctrl + C. The contracts, the pools, your positions and all balances are gone. These steps give you a fresh start:

1. Start the blockchain in the first terminal with `npm run node`.
2. Deploy the contracts in the second terminal with `npm run deploy`. This needs the running blockchain, so keep the order.
3. Start the web application in the third terminal with `npm run dev`. If it is still running, leave it and reload the page.

You do not need to clear anything in MetaMask any more. MetaMask remembers the last block and the number of your transactions from the old blockchain, and this caused the message "could not coalesce error" in earlier versions. Before your first transaction on a new local blockchain, the page now moves this blockchain ahead of everything that MetaMask remembers. The transaction may take a moment longer, and MetaMask may show a very high nonce for it. Both are harmless. The page never does this on a public network.

Everything else stays in place. You do not need to install anything again, and MetaMask keeps the account and the network.

There is also a shorter way to start over. Leave the blockchain running, run `npm run deploy` again and reload the page. You get new contracts, new demo tokens and an empty list of positions.

## Install the dependencies

`npm install` installs everything for the contracts and for the web application. There is one `package.json` for both, so one command is enough.

Use `npm ci` on a build server. It installs exactly the versions in `package-lock.json`.

npm reports five notices about the package `zod` after the installation. It belongs to Hardhat, which uses it to check your own configuration file, and Hardhat does not support the corrected version yet. The web application does not contain it, as `npm audit --omit=dev` shows.

## Configure the project

All settings live in the file `.env.local`. Git ignores it, so your secrets stay on your computer. The file `.env.example` lists every setting.

| Setting | When you need it | Meaning |
| --- | --- | --- |
| `JWT_SECRET` | Always | Signs the links to positions. Any long random text works. |
| `NEXT_PUBLIC_RPC_URL` | When the blockchain is not local | The address from which the browser reads the blockchain. The default is `http://127.0.0.1:8545`. |
| `SEPOLIA_RPC_URL` | To deploy to Sepolia | The address of a Sepolia node, for example from Alchemy or Infura. |
| `SEPOLIA_PRIVATE_KEY` | To deploy to Sepolia | The private key of the account that pays for the deployment. |
| `ORDER_FILLER_PRIVATE_KEY` | To fill limit orders on a public network | The private key of an account that pays the network fees for filling orders. |

Create a good `JWT_SECRET` before you publish the application:

```bash
node -p "crypto.randomUUID() + crypto.randomUUID()"
```

Two things are easy to overlook. Restart the web server after a change in `.env.local`. Settings that start with `NEXT_PUBLIC_` are visible to every visitor, so never put a secret there.

Use a separate account with a little ETH as `ORDER_FILLER_PRIVATE_KEY`. It only pays network fees and has no power over the tokens of your users. The local blockchain does not need it, because the last of its test accounts takes over this task.

The compiler version and the networks are set in `hardhat.config.ts`.

## Develop the contracts

The contracts are in `contracts`, and their tests are in `test`. `PROJECT_GUIDE.md` explains what each contract does and how they work together.

A change to a contract always follows the same path:

1. Edit the contract and write or adjust its test.
2. Run `npm run test:contracts` until everything passes.
3. Run `npm run compile`, which also hands the new contract to the web application.
4. Run `npm run deploy` to put it on the local blockchain.
5. Reload the page in the browser.

The code follows a few rules that `npm run lint` checks for TypeScript. Contracts follow the same ones. Every function has one sentence above it, code is indented with tabs, and the body of a function starts on its own line.

A new contract needs two more entries. Add its name to the lists in `scripts/export_contracts.ts`, so that the application receives its interface. Add its deployment to `src/app/server/deploy_protocol.ts`, so that it gets an address.

## Compile the contracts

```bash
npm run compile
```

This command does two things. It compiles all contracts, and it copies what the web application needs into `src/app/contracts`. That folder holds the interfaces and the bytecode, and it is part of the repository. The application therefore always uses the contracts that you compiled last.

Never edit the files in `src/app/contracts` by hand. A test compares them with the compiled contracts and fails when they differ.

## Test the project

| Command | What it checks |
| --- | --- |
| `npm test` | Everything below in one run |
| `npm run test:contracts` | The contracts, with unit tests, attacks and random sequences of actions |
| `npm run test:app` | The calculations and forms of the application, and its transactions against a real local blockchain |
| `npm run coverage` | Which lines of the contracts the tests reach |
| `npm run lint` | The code style |
| `npm run typecheck` | The types of all TypeScript files |

You do not need to start a blockchain for the tests. They start their own.

To run a single file, name it:

```bash
npx hardhat test solidity test/integration/ProtocolLifecycle.t.sol
npx hardhat test nodejs test/app/swaps.test.ts
```

## Deploy the contracts

### To the local blockchain

Start the blockchain with `npm run node`, then run this in a second terminal:

```bash
npm run deploy
```

You can also open http://localhost:3000/deploy_contract and press Deploy Contract. Both ways do the same, and this page refuses to work with anything but a local blockchain.

The deployment creates the factory, the manager, the position manager, the quoter and the contract for limit orders. Then it creates three demo tokens that trust these contracts, which is why the application never asks for an approval. It writes all addresses to `deployment-address.json`.

The local blockchain forgets everything when you stop it. [Restart the local blockchain](#restart-the-local-blockchain) shows what to do then.

### To Sepolia

1. Enter `SEPOLIA_RPC_URL` and `SEPOLIA_PRIVATE_KEY` in `.env.local`. The account needs some Sepolia ETH for the fees.
2. Set `NEXT_PUBLIC_RPC_URL` to a Sepolia address too, so that the browser reads the same blockchain.
3. Enter `ORDER_FILLER_PRIVATE_KEY` if you want to offer limit orders. Without it, the page says that nobody fills them.
4. Run `npm run deploy:sepolia`.
5. Restart the web server.

To use another network, add it next to `sepolia` in `hardhat.config.ts` and pass its name to `npx hardhat run scripts/deploy.ts --network`.

## Connect the contracts to the web application

There is nothing to copy by hand. Two files make the connection, and the commands above write both of them:

| File | Written by | What it tells the application |
| --- | --- | --- |
| `src/app/contracts` | `npm run compile` | How to talk to the contracts |
| `deployment-address.json` | `npm run deploy` or the deploy page | Where the contracts are, and on which blockchain |

This table shows which command you need after which change:

| What you changed | What to run |
| --- | --- |
| A contract | `npm run compile`, then `npm run deploy` |
| The local blockchain was restarted | `npm run deploy` |
| The network | Set `NEXT_PUBLIC_RPC_URL`, deploy to that network and restart the web server |
| A page or a component | Nothing, the browser updates by itself |

The application reads from `NEXT_PUBLIC_RPC_URL` and sends transactions through MetaMask. If MetaMask is on another network, the application asks it to switch when you connect, and again before a transaction if necessary.

If you already have deployed contracts, write their addresses and the id of their chain into `deployment-address.json`. The names in the file show which address belongs where. `DeploymentBlock` is the number of a block before the deployment, from which the page starts to look for swaps.

## Run the web application

For development, with updates while you type:

```bash
npm run dev
```

For real use, which is much faster:

```bash
npm run build
npm start
```

Both versions run at http://localhost:3000. Build again after every change to the code, to `src/app/contracts` or to a setting that starts with `NEXT_PUBLIC_`.

## Replace the code in your GitHub repository

These steps replace the whole content of the repository and keep its history. You can return to the old version at any time.

Have you followed these steps with an earlier version before? Then choose new names for the tag and the branch, for example `before-update` and `update`.

1. Unpack `novaswap.zip` next to the place where you keep your projects. You get a folder named `novaswap`.

2. Clone the repository into a second folder and mark the old version:

	```bash
	git clone https://github.com/tcpan5311/novaswap.git novaswap-repository
	cd novaswap-repository
	git tag before-refactoring
	git push origin before-refactoring
	```

3. Create a branch and remove the old files. This does not touch the history.

	```bash
	git switch -c refactoring
	git rm -r --quiet .
	```

4. Copy the new files, including the hidden ones. On macOS and Linux:

	```bash
	cp -R ../novaswap/. .
	```

	On Windows, in PowerShell:

	```powershell
	Copy-Item -Path ..\novaswap\* -Destination . -Recurse -Force
	```

5. Check that everything works in its new place:

	```bash
	npm ci
	npm test
	npm run build
	```

6. Look at the list of changes. It must not contain `.env.local`, `node_modules` or `.next`.

	```bash
	git add --all
	git status
	```

7. Save and upload the new version:

	```bash
	git commit -m "Replace the application with the refactored version"
	git push -u origin refactoring
	```

8. Open the repository on GitHub, create a pull request from `refactoring` to `main` and merge it.

Everybody who works on the project then runs `git pull` and `npm install`, and creates `.env.local` as described above. If your web server uses secrets, check that `JWT_SECRET` is set there as well.

To return to the old version, run `git switch --detach before-refactoring`.

## When something does not work

| What you see | What to do |
| --- | --- |
| The blockchain cannot be reached | Start it with `npm run node` and check `NEXT_PUBLIC_RPC_URL`. |
| `npm run deploy` cannot connect to the network localhost | The blockchain is not running. Start it first with `npm run node`. |
| The current contracts are not on this blockchain | Run `npm run deploy`. This happens after every restart of the local blockchain, and after an update that changes the contracts. |
| No deployment was found | The file `deployment-address.json` is missing. Run `npm run deploy`. |
| JWT_SECRET is missing | Copy `.env.example` to `.env.local` and restart the web server. |
| Your wallet is out of step with the blockchain, or remembers another blockchain | MetaMask still remembers an old blockchain. Close its window for half a minute and try again. If the message stays, select the network Novaswap 31337 in MetaMask, open Settings and Developer tools, and press Delete activity and nonce data. MetaMask describes the button on its [support page](https://support.metamask.com/configure/accounts/how-to-clear-your-account-activity-reset-account). |
| All balances are zero | Import the private key of `Account #0` from the first terminal and select that account. |
| The price moved beyond the allowed slippage | Somebody else traded first. Try again, or raise the limit behind the gear on the Trade page. |
| The transaction was confirmed after its deadline | It waited too long in MetaMask. Try again, or allow more minutes behind the gear. |
| A limit order stays open | The market price must be a little better than your limit, because the pools keep their fee. Leave the page open, keep the tokens in your wallet, and set `ORDER_FILLER_PRIVATE_KEY` on a public network. |
| A pool with liquidity shows a TVL of zero | No pool connects its tokens with USDC, so their price in dollars is unknown. |
| Port 3000 is in use | Start the application with `npm run dev -- --port 3001`. |
| A test says that the exported contracts differ | Run `npm run compile`. |
