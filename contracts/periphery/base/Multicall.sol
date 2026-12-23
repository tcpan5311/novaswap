// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.39;

import {Address} from "@openzeppelin/contracts/utils/Address.sol";

import {IMulticall} from "../../interfaces/base/IMulticall.sol";

abstract contract Multicall is IMulticall {
	/// Runs several calls for the caller in one transaction, which has no effect at all when a call fails or the deadline has passed.
	function multicall(uint256 deadline, bytes[] calldata data) external returns (bytes[] memory results)
	{
		if (block.timestamp > deadline) revert DeadlinePassed();

		results = new bytes[](data.length);
		for (uint256 i = 0; i < data.length; ++i) {
			results[i] = Address.functionDelegateCall(address(this), data[i]);
		}
	}
}
