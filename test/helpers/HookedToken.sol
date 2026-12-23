// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Address} from "@openzeppelin/contracts/utils/Address.sol";

import {ERC20Mintable} from "./ERC20Mintable.sol";

contract HookedToken is ERC20Mintable {
	address private sender;
	address private target;
	bytes private data;

	/// Creates an ordinary token without a hook.
	constructor(string memory symbol) ERC20Mintable(symbol)
	{}

	/// Makes the token call a contract in the middle of the next transfer that this contract sends.
	function setHook(address newTarget, bytes calldata newData) external
	{
		(sender, target, data) = (newTarget, newTarget, newData);
	}

	/// Makes the token call one contract in the middle of the next transfer that another one sends.
	function setRemoteHook(address newSender, address newTarget, bytes calldata newData) external
	{
		(sender, target, data) = (newSender, newTarget, newData);
	}

	/// Runs the hook once when the chosen contract sends tokens, passes on its failure, and then moves the tokens.
	function transfer(address to, uint256 amount) public override returns (bool)
	{
		if (msg.sender == sender) {
			sender = address(0);
			Address.functionCall(target, data);
		}

		return super.transfer(to, amount);
	}
}
