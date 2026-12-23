// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract PlainToken is ERC20 {
	/// Creates a token that knows approvals only, neither trusted contracts nor signatures.
	constructor(string memory name_, string memory symbol_) ERC20(name_, symbol_)
	{}

	/// Gives new tokens to an account.
	function mint(address to, uint256 amount) external
	{
		_mint(to, amount);
	}
}
