# NovaSwap

NovaSwap is a decentralised exchange with concentrated liquidity, built after the design of Uniswap V3. This repository holds the smart contracts, their tests and the web application that uses them.

## What it can do

* Swap tokens at the best price, through several pools if necessary
* Place limit orders that wait for their price
* Send tokens to another account
* Compare all pools by value, yearly rate and volume, and create new ones
* Provide liquidity in a price range and collect the fees
* See tokens, positions, NFTs and activities together in a portfolio

Every operation needs one confirmation in MetaMask.

## Getting started

You need Node.js 22.13 or later, Git and MetaMask. Prepare the project once:

```bash
npm install
cp .env.example .env.local
```

Then run each of these commands in its own terminal:

```bash
npm run node
npm run deploy
npm run dev
```

Open http://localhost:3000 and connect MetaMask with the first test account that `npm run node` lists. The file `run_novaswap_guide.md`, which is delivered next to this project, explains every step and leads through a test of all functions.

## Commands

| Command | What it does |
| --- | --- |
| `npm run node` | Starts a local blockchain |
| `npm run deploy` | Puts the contracts on the local blockchain |
| `npm run dev` | Starts the web application for development |
| `npm run compile` | Compiles the contracts and hands them to the web application |
| `npm test` | Runs all tests |
| `npm run lint` | Checks the code style |
| `npm run typecheck` | Checks the types |
| `npm run build` | Prepares the web application for real use |
| `npm start` | Starts the prepared web application |
| `npm run coverage` | Reports which contract code the tests reach |
| `npm run deploy:sepolia` | Puts the contracts on the Sepolia test network |
| `npm run clean` | Removes everything that Hardhat has compiled |

## Where to read on

* [GUIDE.md](GUIDE.md) explains the numbers and settings, and shows how to configure, develop, test, deploy and replace the old code on GitHub.
* [PROJECT_GUIDE.md](PROJECT_GUIDE.md) explains how the project is organised and how its parts work together.
* [CHANGES.md](CHANGES.md) lists the new functions and the errors that have been removed.
