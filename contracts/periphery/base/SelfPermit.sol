// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";

import {ISelfPermit} from "../../interfaces/base/ISelfPermit.sol";

abstract contract SelfPermit is ISelfPermit {
	/// Lets this contract spend tokens of the caller with their signature, unless it may already spend that much.
	function selfPermitIfNecessary(address token, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s) external
	{
		if (IERC20(token).allowance(msg.sender, address(this)) >= value) return;

		IERC20Permit(token).permit(msg.sender, address(this), value, deadline, v, r, s);
	}
}
