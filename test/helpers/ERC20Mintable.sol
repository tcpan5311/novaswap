// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {DemoToken} from "../../contracts/tokens/DemoToken.sol";

contract ERC20Mintable is DemoToken {
	/// Creates a token with 18 decimals whose symbol is also its name, and which trusts nobody.
	constructor(string memory symbol) DemoToken(symbol, symbol, 18, new address[](0))
	{}
}
