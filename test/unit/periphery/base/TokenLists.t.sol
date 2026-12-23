// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {UniswapV3Pool} from "../../../../contracts/core/UniswapV3Pool.sol";
import {IUniswapV3NFTManager} from "../../../../contracts/interfaces/IUniswapV3NFTManager.sol";
import {ProtocolFixture} from "../../../helpers/ProtocolFixture.sol";

contract TokenListsTest is ProtocolFixture {
	UniswapV3Pool private pool;
	address private alice;
	address private bob;

	/// Creates a pool and two users, of whom the first one gets three tokens and the second one gets another.
	function setUp() public override
	{
		super.setUp();

		pool = _createPool(weth, usdc, FEE, 5000);
		alice = _createUser("alice");
		bob = _createUser("bob");
		_mint(alice, TICK_4545, TICK_5500);
		_mint(alice, TICK_4996, TICK_6250);
		_mint(bob, TICK_4545, TICK_5500);
		_mint(alice, TICK_4545, TICK_6250);
	}

	/// Describes every token of an account with its pool, its range and its share.
	function testListsTheTokensOfAnAccount() public view
	{
		IUniswapV3NFTManager.OwnedPosition[] memory owned = nftManager.getPositionsOf(alice, 0, 10);
		(uint128 liquidity, uint256 growth0, uint256 growth1, uint128 owed0, uint128 owed1) = nftManager.shares(1);

		_assertTokens(alice, _list(0, 1, 3));
		_assertTokens(bob, _list(2));
		assertEq(owned[1].tokenId, 1);
		assertEq(owned[1].pool, address(pool));
		assertEq(owned[1].lowerTick, TICK_4996);
		assertEq(owned[1].upperTick, TICK_6250);
		assertEq(owned[1].liquidity, liquidity);
		assertEq(owned[1].feeGrowthInside0LastX128, growth0);
		assertEq(owned[1].feeGrowthInside1LastX128, growth1);
		assertEq(owned[1].tokensOwed0, owed0);
		assertEq(owned[1].tokensOwed1, owed1);
	}

	/// Returns the requested section of a list and stops at its end.
	function testReturnsSectionsOfAList() public view
	{
		assertEq(nftManager.getPositionsOf(alice, 0, 2).length, 2);
		assertEq(nftManager.getPositionsOf(alice, 2, 4)[0].tokenId, 3);
		assertEq(nftManager.getPositionsOf(alice, 2, 4).length, 1);
		assertEq(nftManager.getPositionsOf(alice, 5, 9).length, 0);
		assertEq(nftManager.getPositionsOf(alice, 2, 1).length, 0);
		assertEq(nftManager.getPositionsOf(address(this), 0, 10).length, 0);
	}

	/// Moves a token to the list of its new owner, whichever way it was sent.
	function testListsFollowTransfers() public
	{
		vm.startPrank(alice);
		nftManager.transferFrom(alice, bob, 0);
		_assertTokens(alice, _list(3, 1));
		_assertTokens(bob, _list(2, 0));

		nftManager.safeTransferFrom(alice, bob, 1);
		_assertTokens(alice, _list(3));
		_assertTokens(bob, _list(2, 0, 1));

		nftManager.transferFrom(alice, alice, 3);
		vm.stopPrank();
		_assertTokens(alice, _list(3));

		vm.prank(bob);
		nftManager.transferFrom(bob, alice, 0);
		_assertTokens(alice, _list(3, 0));
		_assertTokens(bob, _list(2, 1));
	}

	/// Leaves the lists as they are when a transfer is refused.
	function testRefusedTransfersChangeNothing() public
	{
		vm.expectRevert(bytes("NOT_AUTHORIZED"));
		vm.prank(bob);
		nftManager.transferFrom(alice, bob, 0);

		_assertTokens(alice, _list(0, 1, 3));
		_assertTokens(bob, _list(2));
	}

	/// Forgets tokens that their owner destroys.
	function testListsForgetBurntTokens() public
	{
		_burn(alice, 0);
		_assertTokens(alice, _list(3, 1));

		_burn(alice, 1);
		_assertTokens(alice, _list(3));

		_burn(alice, 3);
		assertEq(nftManager.getPositionsOf(alice, 0, 10).length, 0);

		_mint(alice, TICK_4545, TICK_5500);
		_assertTokens(alice, _list(4));
	}

	/// Withdraws a position in full and destroys its token.
	function _burn(address owner, uint256 tokenId) private
	{
		(uint128 liquidity, , , , ) = nftManager.shares(tokenId);

		vm.startPrank(owner);
		nftManager.removeLiquidity(IUniswapV3NFTManager.RemoveLiquidityParams({
			tokenId: tokenId,
			liquidity: liquidity,
			amount0Min: 0,
			amount1Min: 0
		}));
		nftManager.collect(
			IUniswapV3NFTManager.CollectParams({tokenId: tokenId, amount0: type(uint128).max, amount1: type(uint128).max})
		);
		nftManager.burn(tokenId);
		vm.stopPrank();
	}

	/// Opens a position for a user in a range.
	function _mint(address user, int24 lowerTick, int24 upperTick) private
	{
		vm.prank(user);
		nftManager.mint(IUniswapV3NFTManager.MintParams({
			recipient: user,
			tokenA: address(weth),
			tokenB: address(usdc),
			fee: FEE,
			lowerTick: lowerTick,
			upperTick: upperTick,
			amount0Desired: 1 ether,
			amount1Desired: 5000 ether,
			amount0Min: 0,
			amount1Min: 0
		}));
	}

	/// Checks that an account has exactly the given tokens, in the given order, and owns each of them.
	function _assertTokens(address owner, uint256[] memory tokenIds) private view
	{
		IUniswapV3NFTManager.OwnedPosition[] memory owned = nftManager.getPositionsOf(owner, 0, type(uint256).max);

		assertEq(owned.length, tokenIds.length);
		assertEq(nftManager.balanceOf(owner), tokenIds.length);
		for (uint256 i = 0; i < tokenIds.length; ++i) {
			assertEq(owned[i].tokenId, tokenIds[i]);
			assertEq(nftManager.ownerOf(tokenIds[i]), owner);
		}
	}

	/// Returns a list of one number.
	function _list(uint256 first) private pure returns (uint256[] memory numbers)
	{
		numbers = new uint256[](1);
		numbers[0] = first;
	}

	/// Returns a list of two numbers.
	function _list(uint256 first, uint256 second) private pure returns (uint256[] memory numbers)
	{
		numbers = new uint256[](2);
		(numbers[0], numbers[1]) = (first, second);
	}

	/// Returns a list of three numbers.
	function _list(uint256 first, uint256 second, uint256 third) private pure returns (uint256[] memory numbers)
	{
		numbers = new uint256[](3);
		(numbers[0], numbers[1], numbers[2]) = (first, second, third);
	}
}
