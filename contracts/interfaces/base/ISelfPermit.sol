// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

interface ISelfPermit {
	/// Lets the contract spend tokens of the caller with their signature, unless it may already spend that much.
	function selfPermitIfNecessary(address token, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s) external;
}
