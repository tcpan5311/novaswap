// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {UniswapV3Pool} from "../../../contracts/core/UniswapV3Pool.sol";
import {ILiquidityManagement} from "../../../contracts/interfaces/base/ILiquidityManagement.sol";
import {IUniswapV3Manager} from "../../../contracts/interfaces/IUniswapV3Manager.sol";
import {IUniswapV3NFTManager} from "../../../contracts/interfaces/IUniswapV3NFTManager.sol";
import {NFTRenderer} from "../../../contracts/periphery/libraries/NFTRenderer.sol";
import {ProtocolFixture} from "../../helpers/ProtocolFixture.sol";

contract UniswapV3NFTManagerTest is ProtocolFixture {
	uint256 private constant FUNDS = 1_000_000 ether;

	UniswapV3Pool private pool;
	address private alice;
	address private bob;

	/// Creates an empty WETH and USDC pool at a price of 5000 and two liquidity providers.
	function setUp() public override
	{
		super.setUp();

		pool = _createPool(weth, usdc, FEE, 5000);
		alice = _createUser("alice");
		bob = _createUser("bob");
	}

	/// Gives the recipient a token that records the pool, the range and the liquidity.
	function testMintCreatesAToken() public
	{
		uint128 expectedLiquidity = 1546311247949719370887;

		vm.expectEmit(address(nftManager));
		emit IUniswapV3NFTManager.AddLiquidity(0, expectedLiquidity, 0.987078348444137445 ether, 5000 ether);
		vm.prank(alice);
		uint256 tokenId = nftManager.mint(_mintParams(bob));

		assertEq(tokenId, 0);
		assertEq(nftManager.ownerOf(0), bob);
		assertEq(nftManager.balanceOf(bob), 1);
		assertEq(nftManager.totalSupply(), 1);
		assertEq(weth.balanceOf(alice), FUNDS - 0.987078348444137445 ether);
		assertEq(usdc.balanceOf(alice), FUNDS - 5000 ether);
		assertEq(pool.liquidity(), expectedLiquidity);
		_assertShare(0, expectedLiquidity, 0, 0);

		(address tokenPool, int24 lowerTick, int24 upperTick) = nftManager.positions(0);
		assertEq(tokenPool, address(pool));
		assertEq(lowerTick, TICK_4545);
		assertEq(upperTick, TICK_5500);
	}

	/// Numbers tokens in order and lets one owner hold several of them.
	function testMintNumbersTokensInOrder() public
	{
		_mintTo(alice);
		_mintTo(bob);
		_mintTo(alice);

		assertEq(nftManager.totalSupply(), 3);
		assertEq(nftManager.ownerOf(0), alice);
		assertEq(nftManager.ownerOf(1), bob);
		assertEq(nftManager.ownerOf(2), alice);
		assertEq(nftManager.balanceOf(alice), 2);
	}

	/// Cancels a deposit that would use less than either minimum amount.
	function testMintRejectsSlippage() public
	{
		bytes memory reason = abi.encodeWithSelector(
			ILiquidityManagement.SlippageCheckFailed.selector,
			0.987078348444137445 ether,
			5000 ether
		);

		IUniswapV3NFTManager.MintParams memory params = _mintParams(alice);
		params.amount0Min = 0.987078348444137446 ether;
		vm.expectRevert(reason);
		vm.prank(alice);
		nftManager.mint(params);

		params = _mintParams(alice);
		params.amount1Min = 5000 ether + 1;
		vm.expectRevert(reason);
		vm.prank(alice);
		nftManager.mint(params);
	}

	/// Uses the pool of the requested fee and lets the scarcer token decide how much is deposited.
	function testDepositsFollowTheScarcerToken() public
	{
		UniswapV3Pool cheapPool = _createPool(weth, usdc, 500, 5000);
		IUniswapV3NFTManager.MintParams memory params = _mintParams(alice);
		(params.fee, params.amount0Desired) = (500, 0.5 ether);

		vm.prank(alice);
		nftManager.mint(params);
		assertEq(weth.balanceOf(address(cheapPool)), 0.5 ether);
		assertLt(usdc.balanceOf(address(cheapPool)), 2533 ether);

		IUniswapV3NFTManager.AddLiquidityParams memory addition = _addParams(0, 0, 0);
		addition.amount0Desired = 0.1 ether;
		vm.prank(alice);
		(, uint256 amount0, uint256 amount1) = nftManager.addLiquidity(addition);
		assertEq(amount0, 0.1 ether);
		assertLt(amount1, 507 ether);
	}

	/// Adds to the liquidity of a token, whoever pays for it.
	function testAddLiquidityGrowsAToken() public
	{
		_mintTo(alice);
		uint128 liquidity = _mintTo(alice);

		vm.expectEmit(address(nftManager));
		emit IUniswapV3NFTManager.AddLiquidity(
			1,
			liquidity / 2,
			0.493539174222068723 ether,
			2499.999999999999999998 ether
		);
		vm.prank(bob);
		(uint128 added, uint256 amount0, uint256 amount1) = nftManager.addLiquidity(_addParams(1, 0.4 ether, 2000 ether));

		assertEq(added, liquidity / 2);
		assertEq(amount0, 0.493539174222068723 ether);
		assertEq(amount1, 2499.999999999999999998 ether);
		assertEq(weth.balanceOf(bob), FUNDS - amount0);
		assertEq(usdc.balanceOf(bob), FUNDS - amount1);
		assertEq(pool.liquidity(), 2 * liquidity + added);
		_assertShare(0, liquidity, 0, 0);
		_assertShare(1, liquidity + added, 0, 0);
	}

	/// Cancels an addition below either minimum and refuses to add to a token that does not exist.
	function testAddLiquidityRejectsInvalidRequests() public
	{
		_mintTo(alice);
		bytes memory reason = abi.encodeWithSelector(
			ILiquidityManagement.SlippageCheckFailed.selector,
			0.493539174222068723 ether,
			2499.999999999999999998 ether
		);

		vm.expectRevert(reason);
		vm.prank(alice);
		nftManager.addLiquidity(_addParams(0, 0.493539174222068724 ether, 0));

		vm.expectRevert(reason);
		vm.prank(alice);
		nftManager.addLiquidity(_addParams(0, 0, 2500 ether));

		vm.expectRevert(IUniswapV3NFTManager.WrongToken.selector);
		vm.prank(alice);
		nftManager.addLiquidity(_addParams(1, 0, 0));
	}

	/// Turns liquidity into owed tokens without paying them out yet.
	function testRemoveLiquidityRecordsOwedTokens() public
	{
		_mintTo(bob);
		uint128 liquidity = _mintTo(alice);

		vm.expectEmit(address(nftManager));
		emit IUniswapV3NFTManager.RemoveLiquidity(
			1,
			liquidity / 2,
			0.493539174222068722 ether,
			2499.999999999999999997 ether
		);
		(uint256 amount0, uint256 amount1) = _remove(alice, 1, liquidity / 2);

		assertEq(amount0, 0.493539174222068722 ether);
		assertEq(amount1, 2499.999999999999999997 ether);
		assertEq(weth.balanceOf(alice), FUNDS - 0.987078348444137445 ether);
		assertEq(pool.liquidity(), 2 * liquidity - liquidity / 2);
		_assertShare(0, liquidity, 0, 0);
		_assertShare(1, liquidity - liquidity / 2, amount0, amount1);
	}

	/// Rejects a removal that frees less than the minimum of either token.
	function testRemoveLiquidityRejectsSlippage() public
	{
		uint128 liquidity = _mintTo(alice);
		uint256 snapshot = vm.snapshotState();
		(uint256 amount0, uint256 amount1) = _remove(alice, 0, liquidity);
		vm.revertToState(snapshot);
		bytes memory reason = abi.encodeWithSelector(ILiquidityManagement.SlippageCheckFailed.selector, amount0, amount1);

		vm.startPrank(alice);
		vm.expectRevert(reason);
		nftManager.removeLiquidity(_removeParams(liquidity, amount0 + 1, amount1));

		vm.expectRevert(reason);
		nftManager.removeLiquidity(_removeParams(liquidity, amount0, amount1 + 1));

		nftManager.removeLiquidity(_removeParams(liquidity, amount0, amount1));
		vm.stopPrank();

		_assertShare(0, 0, amount0, amount1);
	}

	/// Pays owed tokens to the caller, in parts and never more than what is owed.
	function testCollectPaysOwedTokens() public
	{
		uint128 liquidity = _mintTo(alice);
		(uint256 owed0, uint256 owed1) = _remove(alice, 0, liquidity);

		(uint128 amount0, uint128 amount1) = _collect(alice, 0, 0.1 ether, 0);
		assertEq(amount0, 0.1 ether);
		assertEq(amount1, 0);
		_assertShare(0, 0, owed0 - 0.1 ether, owed1);

		(amount0, amount1) = _collect(alice, 0, type(uint128).max, type(uint128).max);
		assertEq(amount0, owed0 - 0.1 ether);
		assertEq(amount1, owed1);
		assertEq(weth.balanceOf(alice), FUNDS - 1);
		assertEq(usdc.balanceOf(alice), FUNDS - 1);
		_assertShare(0, 0, 0, 0);
	}

	/// Credits fees when liquidity is removed, even when the amount is zero.
	function testRemoveLiquidityCreditsFees() public
	{
		_mintTo(alice);
		_trade(42 ether);

		_remove(alice, 0, 0);
		(uint128 fees0, uint128 fees1) = _collect(alice, 0, type(uint128).max, type(uint128).max);

		assertEq(fees0, 0);
		assertEq(fees1, 0.125999999999999999 ether);
	}

	/// Keeps the liquidity and the fees of two tokens apart when they share the same pool and range.
	function testTokensInTheSameRangeStaySeparate() public
	{
		uint128 liquidity = _mintTo(alice);
		_trade(42 ether);
		_mintTo(bob);
		_mintTo(bob);
		_trade(42 ether);

		vm.expectRevert(IUniswapV3NFTManager.NotEnoughLiquidity.selector);
		_remove(bob, 1, liquidity + 1);

		(uint128 aliceShare, , , , ) = nftManager.shares(0);
		(uint128 bobShare, , , , ) = nftManager.shares(1);
		_remove(bob, 1, 0);
		(uint128 bobFees0, uint128 bobFees1) = _collect(bob, 1, type(uint128).max, type(uint128).max);
		_remove(alice, 0, 0);
		(uint128 aliceFees0, uint128 aliceFees1) = _collect(alice, 0, type(uint128).max, type(uint128).max);

		uint256 secondFee = 0.126 ether;
		uint256 total = pool.liquidity();
		assertEq(aliceFees0, 0);
		assertEq(bobFees0, 0);
		assertApproxEqAbs(aliceFees1, 0.126 ether + secondFee * aliceShare / total, 2);
		assertApproxEqAbs(bobFees1, secondFee * bobShare / total, 2);
	}

	/// Destroys a token and all its records once it holds no liquidity and is owed nothing.
	function testBurnRemovesAClearedToken() public
	{
		uint128 liquidity = _mintTo(alice);
		_mintTo(bob);
		_trade(42 ether);

		_remove(alice, 0, liquidity);
		_collect(alice, 0, type(uint128).max, type(uint128).max);
		_burn(alice, 0);

		assertEq(nftManager.totalSupply(), 1);
		assertEq(nftManager.balanceOf(alice), 0);
		(address tokenPool, , ) = nftManager.positions(0);
		assertEq(tokenPool, address(0));
		(, uint256 feeGrowth0, uint256 feeGrowth1, , ) = nftManager.shares(0);
		assertEq(feeGrowth0, 0);
		assertEq(feeGrowth1, 0);
		vm.expectRevert(bytes("NOT_MINTED"));
		nftManager.ownerOf(0);
	}

	/// Keeps a token as long as a single unit of liquidity or of either token is left in it.
	function testBurnRejectsTokensThatAreNotEmpty() public
	{
		uint128 liquidity = _mintTo(alice);
		_mintTo(alice);
		_mintTo(alice);

		_remove(alice, 0, liquidity - 1);
		_collect(alice, 0, type(uint128).max, type(uint128).max);
		(uint256 owed0, uint256 owed1) = _remove(alice, 1, liquidity);
		_collect(alice, 1, uint128(owed0) - 1, uint128(owed1));
		_remove(alice, 2, liquidity);
		_collect(alice, 2, uint128(owed0), uint128(owed1) - 1);

		for (uint256 tokenId = 0; tokenId < 3; ++tokenId) {
			vm.expectRevert(IUniswapV3NFTManager.PositionNotCleared.selector);
			_burn(alice, tokenId);
		}
	}

	/// Lets approved accounts and operators manage a token, and nobody else.
	function testOnlyApprovedAccountsManageAToken() public
	{
		uint128 liquidity = _mintTo(alice);
		_expectNotAuthorized(bob);

		vm.prank(alice);
		nftManager.approve(bob, 0);
		_remove(bob, 0, liquidity / 2);

		vm.prank(alice);
		nftManager.approve(address(0), 0);
		_expectNotAuthorized(bob);

		vm.prank(alice);
		nftManager.setApprovalForAll(bob, true);
		_remove(bob, 0, liquidity - liquidity / 2);
		_collect(bob, 0, type(uint128).max, type(uint128).max);
		_burn(bob, 0);

		assertEq(usdc.balanceOf(bob), FUNDS + 5000 ether - 2);
	}

	/// Moves control over the liquidity together with the token.
	function testNewOwnerControlsTheLiquidity() public
	{
		uint128 liquidity = _mintTo(alice);
		vm.prank(alice);
		nftManager.transferFrom(alice, bob, 0);

		_expectNotAuthorized(alice);
		_remove(bob, 0, liquidity);
		(uint128 amount0, uint128 amount1) = _collect(bob, 0, type(uint128).max, type(uint128).max);

		assertEq(amount0, 0.987078348444137444 ether);
		assertEq(amount1, 4999.999999999999999999 ether);
	}

	/// Describes a token with the data of its pool and range, and fails for a token that does not exist.
	function testTokenURIDescribesThePosition() public
	{
		_mintTo(alice);

		string memory expected = NFTRenderer.render(NFTRenderer.RenderParams({
			pool: address(pool),
			owner: address(nftManager),
			lowerTick: TICK_4545,
			upperTick: TICK_5500,
			fee: FEE
		}));
		assertEq(nftManager.tokenURI(0), expected);

		vm.expectRevert(IUniswapV3NFTManager.WrongToken.selector);
		nftManager.tokenURI(1);
	}

	/// Deposits up to 1 WETH and 5000 USDC for a user and returns the liquidity of the new token.
	function _mintTo(address user) private returns (uint128 liquidity)
	{
		vm.prank(user);
		(liquidity, , , , ) = nftManager.shares(nftManager.mint(_mintParams(user)));
	}

	/// Removes liquidity from a token as the given user.
	function _remove(address user, uint256 tokenId, uint128 liquidity) private returns (uint256 amount0, uint256 amount1)
	{
		vm.prank(user);
		return nftManager.removeLiquidity(IUniswapV3NFTManager.RemoveLiquidityParams({
			tokenId: tokenId,
			liquidity: liquidity,
			amount0Min: 0,
			amount1Min: 0
		}));
	}

	/// Collects owed tokens of a token as the given user.
	function _collect(address user, uint256 tokenId, uint128 max0, uint128 max1) private returns (uint128 amount0, uint128 amount1)
	{
		vm.prank(user);
		return nftManager.collect(IUniswapV3NFTManager.CollectParams({tokenId: tokenId, amount0: max0, amount1: max1}));
	}

	/// Destroys a token as the given user.
	function _burn(address user, uint256 tokenId) private
	{
		vm.prank(user);
		nftManager.burn(tokenId);
	}

	/// Sells USDC to the pool as a trader, which earns fees for the liquidity providers.
	function _trade(uint256 amountIn) private
	{
		vm.prank(_createUser("trader"));
		manager.swapExactInputSingle(IUniswapV3Manager.SwapExactInputSingleParams({
			tokenIn: address(usdc),
			tokenOut: address(weth),
			fee: FEE,
			amountIn: amountIn,
			sqrtPriceLimitX96: 0
		}));
	}

	/// Expects every owner function of token zero to refuse a user.
	function _expectNotAuthorized(address user) private
	{
		vm.expectRevert(IUniswapV3NFTManager.NotAuthorized.selector);
		_remove(user, 0, 0);

		vm.expectRevert(IUniswapV3NFTManager.NotAuthorized.selector);
		_collect(user, 0, 0, 0);

		vm.expectRevert(IUniswapV3NFTManager.NotAuthorized.selector);
		_burn(user, 0);
	}

	/// Checks the liquidity and the owed tokens that belong to a token.
	function _assertShare(uint256 tokenId, uint128 expectedLiquidity, uint256 expectedOwed0, uint256 expectedOwed1) private view
	{
		(uint128 liquidity, , , uint128 owed0, uint128 owed1) = nftManager.shares(tokenId);

		assertEq(liquidity, expectedLiquidity);
		assertEq(owed0, expectedOwed0);
		assertEq(owed1, expectedOwed1);
	}

	/// Returns a deposit of up to 1 WETH and 5000 USDC around the current price.
	function _mintParams(address recipient) private view returns (IUniswapV3NFTManager.MintParams memory)
	{
		return IUniswapV3NFTManager.MintParams({
			recipient: recipient,
			tokenA: address(weth),
			tokenB: address(usdc),
			fee: FEE,
			lowerTick: TICK_4545,
			upperTick: TICK_5500,
			amount0Desired: 1 ether,
			amount1Desired: 5000 ether,
			amount0Min: 0,
			amount1Min: 0
		});
	}

	/// Returns a removal from token zero that has to free the given amounts.
	function _removeParams(
		uint128 liquidity,
		uint256 amount0Min,
		uint256 amount1Min
	) private pure returns (IUniswapV3NFTManager.RemoveLiquidityParams memory)
	{
		return IUniswapV3NFTManager.RemoveLiquidityParams({
			tokenId: 0,
			liquidity: liquidity,
			amount0Min: amount0Min,
			amount1Min: amount1Min
		});
	}

	/// Returns an addition of up to 0.5 WETH and 2500 USDC to a token.
	function _addParams(
		uint256 tokenId,
		uint256 amount0Min,
		uint256 amount1Min
	) private pure returns (IUniswapV3NFTManager.AddLiquidityParams memory)
	{
		return IUniswapV3NFTManager.AddLiquidityParams({
			tokenId: tokenId,
			amount0Desired: 0.5 ether,
			amount1Desired: 2500 ether,
			amount0Min: amount0Min,
			amount1Min: amount1Min
		});
	}
}
