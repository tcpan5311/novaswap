// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Test, stdError} from "forge-std/Test.sol";

import {Position} from "../../../../contracts/core/libraries/Position.sol";

contract PositionTest is Test {
	using Position for Position.Info;

	uint256 private constant ONE_TOKEN_PER_LIQUIDITY = 1 << 128;

	Position.Info private position;

	/// Credits fees on the liquidity that was there before a change, rounded down.
	function testUpdateCreditsFeesBeforeTheChange() public
	{
		position.update(10, 0, 0);
		position.update(90, 3 * ONE_TOKEN_PER_LIQUIDITY, ONE_TOKEN_PER_LIQUIDITY / 4);

		assertEq(position.liquidity, 100);
		assertEq(position.tokensOwed0, 30);
		assertEq(position.tokensOwed1, 2);
		assertEq(position.feeGrowthInside0LastX128, 3 * ONE_TOKEN_PER_LIQUIDITY);
		assertEq(position.feeGrowthInside1LastX128, ONE_TOKEN_PER_LIQUIDITY / 4);

		position.update(-100, 4 * ONE_TOKEN_PER_LIQUIDITY, ONE_TOKEN_PER_LIQUIDITY / 4);

		assertEq(position.liquidity, 0);
		assertEq(position.tokensOwed0, 130);
		assertEq(position.tokensOwed1, 2);
	}

	/// Measures growth correctly when a fee counter wraps around its highest value.
	function testUpdateHandlesWrappedCounters() public
	{
		uint256 before = type(uint256).max - ONE_TOKEN_PER_LIQUIDITY + 1;
		position.update(10, before, before);

		position.update(0, ONE_TOKEN_PER_LIQUIDITY, 0);

		assertEq(position.tokensOwed0, 20);
		assertEq(position.tokensOwed1, 10);
	}

	/// Refuses to remove more liquidity than the position holds.
	function testUpdateRejectsMissingLiquidity() public
	{
		position.update(10, 0, 0);

		vm.expectRevert(stdError.arithmeticError);
		this.changeLiquidity(-11);
	}

	/// Gives different keys to positions that differ in owner or range.
	function testKeysAreUnique() public pure
	{
		bytes32 key = Position.key(address(1), -60, 60);

		assertEq(key, keccak256(abi.encodePacked(address(1), int24(-60), int24(60))));
		assertTrue(key != Position.key(address(2), -60, 60));
		assertTrue(key != Position.key(address(1), -120, 60));
		assertTrue(key != Position.key(address(1), -60, 120));
	}

	/// Changes the liquidity in a separate call, so that a test can expect it to fail.
	function changeLiquidity(int128 liquidityDelta) external
	{
		position.update(liquidityDelta, 0, 0);
	}
}
