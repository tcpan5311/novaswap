// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

interface IMulticall {
	error DeadlinePassed();

	/// Runs several calls for the caller in one transaction, which has no effect at all when a call fails or the deadline has passed.
	function multicall(uint256 deadline, bytes[] calldata data) external returns (bytes[] memory results);
}
