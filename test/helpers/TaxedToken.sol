// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {ERC20Mintable} from "./ERC20Mintable.sol";

contract TaxedToken is ERC20Mintable {
	uint256 private taxPercent;

	/// Creates a token that does not charge for transfers yet.
	constructor(string memory symbol) ERC20Mintable(symbol)
	{}

	/// Chooses the percentage of every transfer that the token destroys.
	function setTax(uint256 newTaxPercent) external
	{
		taxPercent = newTaxPercent;
	}

	/// Moves tokens and then destroys the tax out of what the recipient has received.
	function transfer(address to, uint256 amount) public override returns (bool)
	{
		super.transfer(to, amount);
		_burn(to, amount * taxPercent / 100);

		return true;
	}
}
