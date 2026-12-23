// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";

import {UniswapV3Pool} from "../../contracts/core/UniswapV3Pool.sol";
import {TickMath} from "../../contracts/core/libraries/TickMath.sol";
import {IUniswapV3Manager} from "../../contracts/interfaces/IUniswapV3Manager.sol";
import {IUniswapV3NFTManager} from "../../contracts/interfaces/IUniswapV3NFTManager.sol";
import {UniswapV3Manager} from "../../contracts/periphery/UniswapV3Manager.sol";
import {UniswapV3NFTManager} from "../../contracts/periphery/UniswapV3NFTManager.sol";
import {ProtocolFixture} from "../helpers/ProtocolFixture.sol";

contract ProtocolHandler is Test {
	int24 private constant SPACING = 60;

	UniswapV3Pool private immutable pool;
	UniswapV3Manager private immutable manager;
	UniswapV3NFTManager private immutable nftManager;
	address private immutable token0;
	address private immutable token1;
	uint24 private immutable fee;
	address[3] private users;

	uint256[] public tokenIds;
	mapping(bytes32 => bool) private knownRanges;
	int24[2][] private ranges;

	/// Connects the handler to a funded pool and the users that act on it.
	constructor(UniswapV3Pool pool_, UniswapV3Manager manager_, UniswapV3NFTManager nftManager_, address[3] memory users_)
	{
		(pool, manager, nftManager, users) = (pool_, manager_, nftManager_, users_);
		(token0, token1, fee) = (pool_.token0(), pool_.token1(), pool_.fee());
	}

	/// Mints a token for a random user in one of a few ranges near the price, so that ranges are often shared.
	function mint(uint256 userSeed, uint256 rangeSeed, uint256 amount0, uint256 amount1) external
	{
		int24 lowerTick = (1404 + int24(int256(rangeSeed % 5)) * 4) * SPACING;
		int24 upperTick = lowerTick + (4 + int24(int256((rangeSeed >> 128) % 3)) * 8) * SPACING;

		vm.prank(users[userSeed % users.length]);
		try nftManager.mint(IUniswapV3NFTManager.MintParams({
			recipient: users[userSeed % users.length],
			tokenA: token0,
			tokenB: token1,
			fee: fee,
			lowerTick: lowerTick,
			upperTick: upperTick,
			amount0Desired: bound(amount0, 1e9, 10 ether),
			amount1Desired: bound(amount1, 1e9, 50_000 ether),
			amount0Min: 0,
			amount1Min: 0
		})) returns (uint256 tokenId) {
			tokenIds.push(tokenId);
			_rememberRange(lowerTick, upperTick);
		} catch {}
	}

	/// Adds liquidity to a random token, paid by a random user.
	function addLiquidity(uint256 userSeed, uint256 tokenSeed, uint256 amount0, uint256 amount1) external
	{
		if (tokenIds.length == 0) return;

		vm.prank(users[userSeed % users.length]);
		try nftManager.addLiquidity(IUniswapV3NFTManager.AddLiquidityParams({
			tokenId: tokenIds[tokenSeed % tokenIds.length],
			amount0Desired: bound(amount0, 1e9, 10 ether),
			amount1Desired: bound(amount1, 1e9, 50_000 ether),
			amount0Min: 0,
			amount1Min: 0
		})) {} catch {}
	}

	/// Removes a random part of the liquidity of a token and sometimes collects what is owed.
	function removeLiquidity(uint256 tokenSeed, uint128 liquidity, bool collects) external
	{
		if (tokenIds.length == 0) return;

		uint256 tokenId = tokenIds[tokenSeed % tokenIds.length];
		(uint128 available, , , , ) = nftManager.shares(tokenId);

		liquidity = uint128(bound(liquidity, 0, available));

		vm.startPrank(nftManager.ownerOf(tokenId));
		nftManager.removeLiquidity(IUniswapV3NFTManager.RemoveLiquidityParams({
			tokenId: tokenId,
			liquidity: liquidity,
			amount0Min: 0,
			amount1Min: 0
		}));
		if (collects) {
			nftManager.collect(
				IUniswapV3NFTManager.CollectParams({tokenId: tokenId, amount0: type(uint128).max, amount1: type(uint128).max})
			);
		}
		vm.stopPrank();
	}

	/// Gives a random token to a random user.
	function transfer(uint256 userSeed, uint256 tokenSeed) external
	{
		if (tokenIds.length == 0) return;

		uint256 tokenId = tokenIds[tokenSeed % tokenIds.length];
		address owner = nftManager.ownerOf(tokenId);

		vm.prank(owner);
		nftManager.transferFrom(owner, users[userSeed % users.length], tokenId);
	}

	/// Swaps a random amount in a random direction, as an exact input or an exact output.
	function swap(uint256 userSeed, uint256 amount, bool zeroForOne, bool exactInput) external
	{
		(address tokenIn, address tokenOut) = zeroForOne ? (token0, token1) : (token1, token0);
		amount = bound(amount, 1, zeroForOne == exactInput ? 5 ether : 25_000 ether);

		vm.prank(users[userSeed % users.length]);
		if (exactInput) {
			try manager.swapExactInputSingle(IUniswapV3Manager.SwapExactInputSingleParams({
				tokenIn: tokenIn,
				tokenOut: tokenOut,
				fee: fee,
				amountIn: amount,
				sqrtPriceLimitX96: 0
			})) {} catch {}
		} else {
			try manager.swapExactOutputSingle(IUniswapV3Manager.SwapExactOutputSingleParams({
				tokenIn: tokenIn,
				tokenOut: tokenOut,
				fee: fee,
				amountOut: amount,
				amountInMaximum: type(uint256).max,
				sqrtPriceLimitX96: 0
			})) {} catch {}
		}
	}

	/// Lets time pass.
	function wait_(uint256 duration) external
	{
		vm.warp(vm.getBlockTimestamp() + bound(duration, 1, 1 days));
	}

	/// Withdraws everything from every token and returns how much less was paid out than was owed.
	function withdrawEverything() external returns (uint256 missing0, uint256 missing1)
	{
		for (uint256 i = 0; i < tokenIds.length; ++i) {
			(uint128 liquidity, , , , ) = nftManager.shares(tokenIds[i]);

			vm.startPrank(nftManager.ownerOf(tokenIds[i]));
			nftManager.removeLiquidity(IUniswapV3NFTManager.RemoveLiquidityParams({
				tokenId: tokenIds[i],
				liquidity: liquidity,
				amount0Min: 0,
				amount1Min: 0
			}));
			(, , , uint128 owed0, uint128 owed1) = nftManager.shares(tokenIds[i]);
			(uint128 paid0, uint128 paid1) = nftManager.collect(
				IUniswapV3NFTManager.CollectParams({tokenId: tokenIds[i], amount0: type(uint128).max, amount1: type(uint128).max})
			);
			nftManager.burn(tokenIds[i]);
			vm.stopPrank();

			missing0 += owed0 - paid0;
			missing1 += owed1 - paid1;
		}
	}

	/// Returns the number of tokens that were minted.
	function tokenCount() external view returns (uint256)
	{
		return tokenIds.length;
	}

	/// Returns every range that holds or held a token.
	function allRanges() external view returns (int24[2][] memory)
	{
		return ranges;
	}

	/// Adds a range to the list the first time it is used.
	function _rememberRange(int24 lowerTick, int24 upperTick) private
	{
		bytes32 key = keccak256(abi.encode(lowerTick, upperTick));
		if (knownRanges[key]) return;

		knownRanges[key] = true;
		ranges.push([lowerTick, upperTick]);
	}
}

contract ProtocolInvariantsTest is ProtocolFixture {
	UniswapV3Pool private pool;
	ProtocolHandler private handler;
	uint128 private baseLiquidity;

	/// Creates a funded pool and lets the test runner call the handler at random.
	function setUp() public override
	{
		super.setUp();

		pool = _createPool(weth, usdc, FEE, 5000);
		address[3] memory users = [_createUser("alice"), _createUser("bob"), _createUser("carol")];

		vm.prank(users[0]);
		manager.mint(IUniswapV3Manager.MintParams({
			tokenA: address(weth),
			tokenB: address(usdc),
			fee: FEE,
			lowerTick: -887220,
			upperTick: 887220,
			amount0Desired: 50 ether,
			amount1Desired: 250_000 ether,
			amount0Min: 0,
			amount1Min: 0
		}));
		baseLiquidity = pool.liquidity();

		handler = new ProtocolHandler(pool, manager, nftManager, users);
		handler.mint(0, 0, 1 ether, 5_000 ether);
		assertEq(handler.tokenCount(), 1);

		targetContract(address(handler));
		bytes4[] memory selectors = new bytes4[](6);
		(selectors[0], selectors[1]) = (ProtocolHandler.mint.selector, ProtocolHandler.addLiquidity.selector);
		(selectors[2], selectors[3]) = (ProtocolHandler.removeLiquidity.selector, ProtocolHandler.swap.selector);
		(selectors[4], selectors[5]) = (ProtocolHandler.wait_.selector, ProtocolHandler.transfer.selector);
		targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
	}

	/// The pool can always pay out every token in full, apart from a few units lost to rounding.
	function invariant_EveryTokenCanBeWithdrawn() public
	{
		uint256 snapshot = vm.snapshotState();
		(uint256 missing0, uint256 missing1) = handler.withdrawEverything();

		assertLe(missing0, handler.tokenCount());
		assertLe(missing1, handler.tokenCount());
		assertEq(nftManager.totalSupply(), 0);
		assertEq(pool.liquidity(), baseLiquidity);
		vm.revertToState(snapshot);
	}

	/// Every token stands exactly once in the list of its owner, and the lists hold nothing else.
	function invariant_ListsMatchTheOwners() public view
	{
		uint256 listed = 0;

		for (uint256 i = 0; i < handler.tokenCount(); ++i) {
			uint256 tokenId = handler.tokenIds(i);
			IUniswapV3NFTManager.OwnedPosition[] memory owned = nftManager.getPositionsOf(nftManager.ownerOf(tokenId), 0, type(uint256).max);
			assertEq(owned.length, nftManager.balanceOf(nftManager.ownerOf(tokenId)));
			for (uint256 j = 0; j < owned.length; ++j) {
				if (owned[j].tokenId == tokenId) ++listed;
			}
		}

		assertEq(listed, nftManager.totalSupply());
	}

	/// The shares of all tokens in a range add up to the pool position that backs them.
	function invariant_SharesAddUpToThePoolPositions() public view
	{
		int24[2][] memory ranges = handler.allRanges();

		for (uint256 i = 0; i < ranges.length; ++i) {
			uint256 total = 0;
			for (uint256 j = 0; j < handler.tokenCount(); ++j) {
				uint256 tokenId = handler.tokenIds(j);
				(, int24 lowerTick, int24 upperTick) = nftManager.positions(tokenId);
				(uint128 liquidity, , , , ) = nftManager.shares(tokenId);
				if (lowerTick == ranges[i][0] && upperTick == ranges[i][1]) total += liquidity;
			}
			assertEq(total, _positionLiquidity(pool, address(nftManager), ranges[i][0], ranges[i][1]));
		}
	}

	/// The active liquidity equals the liquidity of all positions whose range contains the current tick.
	function invariant_ActiveLiquidityMatchesThePositions() public view
	{
		(, int24 tick, , , ) = pool.slot0();
		uint256 active = baseLiquidity;

		for (uint256 i = 0; i < handler.tokenCount(); ++i) {
			uint256 tokenId = handler.tokenIds(i);
			(, int24 lowerTick, int24 upperTick) = nftManager.positions(tokenId);
			(uint128 liquidity, , , , ) = nftManager.shares(tokenId);
			if (tick >= lowerTick && tick < upperTick) active += liquidity;
		}

		assertEq(pool.liquidity(), active);
	}

	/// The price always lies within the current tick.
	function invariant_PriceLiesWithinTheTick() public view
	{
		(uint160 sqrtPriceX96, int24 tick, , , ) = pool.slot0();

		assertGe(sqrtPriceX96, TickMath.getSqrtRatioAtTick(tick));
		assertLe(sqrtPriceX96, TickMath.getSqrtRatioAtTick(tick + 1));
	}

	/// The periphery contracts never keep tokens.
	function invariant_PeripheryHoldsNoTokens() public view
	{
		assertEq(weth.balanceOf(address(manager)) + usdc.balanceOf(address(manager)), 0);
		assertEq(weth.balanceOf(address(nftManager)) + usdc.balanceOf(address(nftManager)), 0);
		assertEq(weth.balanceOf(address(quoter)) + usdc.balanceOf(address(quoter)), 0);
	}
}
