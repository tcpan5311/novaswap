// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {stdError} from "forge-std/Test.sol";

import {UniswapV3Pool} from "../../../contracts/core/UniswapV3Pool.sol";
import {Position} from "../../../contracts/core/libraries/Position.sol";
import {TickMath} from "../../../contracts/core/libraries/TickMath.sol";
import {IUniswapV3Pool} from "../../../contracts/interfaces/IUniswapV3Pool.sol";
import {PoolFixture} from "../../helpers/PoolFixture.sol";

contract PoolLiquidityTest is PoolFixture {
	/// Starts a pool without a price and lets it be initialized exactly once.
	function testInitializeSetsThePriceOnce() public
	{
		UniswapV3Pool newPool = UniswapV3Pool(factory.createPool(address(weth), address(uni), FEE));
		_assertSlot0(newPool, 0, 0, 0);

		newPool.initialize(_sqrtPrice(31337));
		_assertSlot0(newPool, 14025175117687921942002399182848, 103530, 1);

		vm.expectRevert(IUniswapV3Pool.AlreadyInitialized.selector);
		newPool.initialize(_sqrtPrice(42));
	}

	/// Takes both tokens for a range around the price and records the new liquidity.
	function testMintAroundThePrice() public
	{
		uint128 liquidity = _liquidityFor(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		vm.expectEmit(address(pool));
		emit IUniswapV3Pool.Mint(
			address(this),
			address(this),
			TICK_4545,
			TICK_5500,
			liquidity,
			0.987078348444137445 ether,
			5000 ether
		);
		(, uint256 amount0, uint256 amount1) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		assertEq(amount0, 0.987078348444137445 ether);
		assertEq(amount1, 5000 ether);
		assertEq(weth.balanceOf(address(pool)), amount0);
		assertEq(usdc.balanceOf(address(pool)), amount1);
		assertEq(pool.liquidity(), liquidity);
		_assertPosition(TICK_4545, TICK_5500, liquidity, 0, 0);
		_assertTick(TICK_4545, liquidity, int128(liquidity), true);
		_assertTick(TICK_5500, liquidity, -int128(liquidity), true);
	}

	/// Takes only token1 for a range below the price and leaves the active liquidity alone.
	function testMintBelowThePrice() public
	{
		(uint128 liquidity, uint256 amount0, uint256 amount1) = _addLiquidity(TICK_4000, TICK_4996, 1 ether, 5000 ether);

		assertEq(amount0, 0);
		assertEq(amount1, 4999.999999999999999994 ether);
		assertEq(pool.liquidity(), 0);
		_assertPosition(TICK_4000, TICK_4996, liquidity, 0, 0);
	}

	/// Takes only token0 for a range above the price and leaves the active liquidity alone.
	function testMintAboveThePrice() public
	{
		(uint128 liquidity, uint256 amount0, uint256 amount1) = _addLiquidity(TICK_5000, TICK_6250, 1 ether, 5000 ether);

		assertEq(amount0, 1 ether);
		assertEq(amount1, 0);
		assertEq(pool.liquidity(), 0);
		_assertPosition(TICK_5000, TICK_6250, liquidity, 0, 0);
	}

	/// Treats a range as active from its lower tick up to, but not including, its upper tick.
	function testMintAtTheEdgesOfARange() public
	{
		pool = UniswapV3Pool(factory.createPool(address(weth), address(usdc), 500));
		pool.initialize(TickMath.getSqrtRatioAtTick(600));

		(uint256 amount0, uint256 amount1) = pool.mint(address(this), 0, 600, 1 ether, "");
		assertEq(amount0, 0);
		assertGt(amount1, 0);
		assertEq(pool.liquidity(), 0);

		(amount0, amount1) = pool.mint(address(this), 600, 1200, 1 ether, "");
		assertGt(amount0, 0);
		assertEq(amount1, 0);
		assertEq(pool.liquidity(), 1 ether);

		pool.burn(0, 600, 1 ether);
		assertEq(pool.liquidity(), 1 ether);
		pool.burn(600, 1200, 1 ether);
		assertEq(pool.liquidity(), 0);
	}

	/// Takes a little of token1 when the price has already moved into the first tick of a range.
	function testMintInsideTheFirstTickOfARange() public
	{
		pool = UniswapV3Pool(factory.createPool(address(weth), address(usdc), 100));
		pool.initialize(_sqrtPrice(5000));

		(uint256 amount0, uint256 amount1) = pool.mint(address(this), 85176, 85300, 1000 ether, "");

		assertEq(amount0, 0.087271810286132197 ether);
		assertEq(amount1, 0.673269448631793073 ether);
	}

	/// Accepts the widest range that the math supports.
	function testMintAcrossTheWholePriceRange() public
	{
		pool = UniswapV3Pool(factory.createPool(address(weth), address(usdc), 100));
		pool.initialize(_sqrtPrice(1));

		pool.mint(address(this), TickMath.MIN_TICK, TickMath.MAX_TICK, 1 ether, "");

		assertEq(pool.liquidity(), 1 ether);
	}

	/// Adds up the liquidity of overlapping ranges and of repeated deposits into the same range.
	function testMintAddsUpOverlappingLiquidity() public
	{
		(uint128 narrow, uint256 narrow0, uint256 narrow1) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		(uint128 wide, uint256 wide0, uint256 wide1) = _addLiquidity(TICK_4000, TICK_6250, 0.8 ether, 4000 ether);

		assertEq(narrow0 + wide0, 1.7829300034526777 ether);
		assertEq(narrow1 + wide1, 8999.999999999999999997 ether);
		assertEq(pool.liquidity(), narrow + wide);

		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		assertEq(pool.liquidity(), 2 * narrow + wide);
		_assertPosition(TICK_4545, TICK_5500, 2 * narrow, 0, 0);
		_assertTick(TICK_4545, 2 * narrow, 2 * int128(narrow), true);
	}

	/// Combines the net liquidity of two ranges that meet at the same tick.
	function testMintSharesATickBetweenAdjacentRanges() public
	{
		(uint128 below, , ) = _addLiquidity(TICK_4000, TICK_4545, 1 ether, 5000 ether);
		(uint128 above, , ) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		_assertTick(TICK_4545, below + above, int128(above) - int128(below), true);
	}

	/// Gives the position to the named owner even when somebody else pays for it.
	function testMintForAnotherOwner() public
	{
		address owner = makeAddr("owner");
		pool.mint(owner, TICK_4545, TICK_5500, 1 ether, "");

		assertEq(_positionLiquidity(pool, owner, TICK_4545, TICK_5500), 1 ether);
		assertEq(_positionLiquidity(pool, address(this), TICK_4545, TICK_5500), 0);
	}

	/// Refuses reversed, empty and out of bounds ranges, ticks between two usable ones, and deposits of nothing.
	function testMintRejectsInvalidInput() public
	{
		int24[2][4] memory ranges = [[int24(60), -60], [int24(60), 60], [int24(-887273), 0], [int24(0), 887273]];
		for (uint256 i = 0; i < ranges.length; ++i) {
			vm.expectRevert(IUniswapV3Pool.InvalidTickRange.selector);
			pool.mint(address(this), ranges[i][0], ranges[i][1], 1, "");
		}

		vm.expectRevert(bytes(""));
		pool.mint(address(this), TICK_4545 + 1, TICK_5500, 1, "");

		vm.expectRevert(bytes(""));
		pool.mint(address(this), TICK_4545, TICK_5500 + 1, 1, "");

		vm.expectRevert(IUniswapV3Pool.ZeroLiquidity.selector);
		pool.mint(address(this), TICK_4545, TICK_5500, 0, "");
	}

	/// Refuses liquidity when a token that is due does not arrive, even if the pool already holds enough of it.
	function testMintRejectsMissingPayment() public
	{
		_addLiquidity(TICK_4000, TICK_6250, 1 ether, 5000 ether);

		(paysToken0, paysToken1) = (false, true);
		_expectUnpaidMint(TICK_4545, TICK_5500);
		_expectUnpaidMint(TICK_5000, TICK_5500);

		(paysToken0, paysToken1) = (true, false);
		_expectUnpaidMint(TICK_4545, TICK_5500);
		_expectUnpaidMint(TICK_4545 - 60, TICK_4545);
	}

	/// Records burned liquidity as owed tokens, rounded down, and takes unused ticks out of the bitmap.
	function testBurnRecordsOwedTokens() public
	{
		(uint128 liquidity, uint256 paid0, uint256 paid1) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		vm.expectEmit(address(pool));
		emit IUniswapV3Pool.Burn(address(this), TICK_4545, TICK_5500, liquidity, paid0 - 1, paid1 - 1);
		(uint256 amount0, uint256 amount1) = pool.burn(TICK_4545, TICK_5500, liquidity);

		assertEq(amount0, 0.987078348444137444 ether);
		assertEq(amount1, 4999.999999999999999999 ether);
		assertEq(pool.liquidity(), 0);
		assertEq(weth.balanceOf(address(pool)), paid0);
		assertEq(usdc.balanceOf(address(pool)), paid1);
		_assertPosition(TICK_4545, TICK_5500, 0, amount0, amount1);
		_assertTick(TICK_4545, 0, 0, false);
		_assertTick(TICK_5500, 0, 0, false);
	}

	/// Keeps the rest of a position active after part of it is burned.
	function testBurnPartOfAPosition() public
	{
		(uint128 liquidity, , ) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		uint128 burned = liquidity / 4;

		(uint256 amount0, uint256 amount1) = pool.burn(TICK_4545, TICK_5500, burned);

		assertApproxEqAbs(amount0, 0.987078348444137445 ether / uint256(4), 5);
		assertApproxEqAbs(amount1, 5000 ether / uint256(4), 5);
		assertEq(pool.liquidity(), liquidity - burned);
		_assertPosition(TICK_4545, TICK_5500, liquidity - burned, amount0, amount1);
		_assertTick(TICK_4545, liquidity - burned, int128(liquidity - burned), true);
	}

	/// Refuses to burn more than the caller owns, even when others hold liquidity in the same range.
	function testBurnRejectsMoreThanOwned() public
	{
		pool.mint(makeAddr("owner"), TICK_4545, TICK_5500, 2 ether, "");
		pool.mint(address(this), TICK_4545, TICK_5500, 1 ether, "");

		vm.expectRevert(stdError.arithmeticError);
		pool.burn(TICK_4545, TICK_5500, 1 ether + 1);
	}

	/// Credits the fees of a position when nothing is burned, and pays them out on request.
	function testBurnOfNothingCreditsFees() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		_swap(false, 42 ether);

		_assertPosition(TICK_4545, TICK_5500, _positionLiquidity(pool, address(this), TICK_4545, TICK_5500), 0, 0);
		(uint256 amount0, uint256 amount1) = pool.burn(TICK_4545, TICK_5500, 0);
		(uint128 fees0, uint128 fees1) = _collectAll(address(this), TICK_4545, TICK_5500);

		assertEq(amount0, 0);
		assertEq(amount1, 0);
		assertEq(fees0, 0);
		assertEq(fees1, 0.125999999999999999 ether);
	}

	/// Pays principal and fees to the chosen recipient and leaves only the rounding difference in the pool.
	function testCollectPaysPrincipalAndFees() public
	{
		(uint128 liquidity, , ) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		_swap(false, 42 ether);
		(uint256 burned0, uint256 burned1) = pool.burn(TICK_4545, TICK_5500, liquidity);
		address recipient = makeAddr("recipient");

		vm.expectEmit(address(pool));
		emit IUniswapV3Pool.Collect(
			address(this),
			recipient,
			TICK_4545,
			TICK_5500,
			burned0,
			burned1 + 0.125999999999999999 ether
		);
		_collectAll(recipient, TICK_4545, TICK_5500);

		assertEq(weth.balanceOf(recipient), burned0);
		assertEq(usdc.balanceOf(recipient), burned1 + 0.125999999999999999 ether);
		assertEq(weth.balanceOf(address(pool)), 1);
		assertEq(usdc.balanceOf(address(pool)), 2);
		_assertPosition(TICK_4545, TICK_5500, 0, 0, 0);
	}

	/// Pays out owed tokens one at a time and never more than what is owed.
	function testCollectInParts() public
	{
		(uint128 liquidity, , ) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		(uint256 owed0, uint256 owed1) = pool.burn(TICK_4545, TICK_5500, liquidity);

		address recipient = makeAddr("recipient");

		(uint128 amount0, uint128 amount1) = pool.collect(recipient, TICK_4545, TICK_5500, 1, 0);
		assertEq(amount0, 1);
		assertEq(amount1, 0);
		assertEq(weth.balanceOf(recipient), 1);
		assertEq(usdc.balanceOf(recipient), 0);
		_assertPosition(TICK_4545, TICK_5500, 0, owed0 - 1, owed1);

		(amount0, amount1) = pool.collect(recipient, TICK_4545, TICK_5500, 0, 1);
		assertEq(amount0, 0);
		assertEq(amount1, 1);
		assertEq(weth.balanceOf(recipient), 1);
		assertEq(usdc.balanceOf(recipient), 1);

		(amount0, amount1) = _collectAll(recipient, TICK_4545, TICK_5500);
		assertEq(amount0, owed0 - 1);
		assertEq(amount1, owed1 - 1);
		assertEq(weth.balanceOf(recipient), owed0);
		assertEq(usdc.balanceOf(recipient), owed1);
	}

	/// Splits fees in proportion to liquidity and gives nothing to a range that the price did not visit.
	function testFeesFollowActiveLiquidity() public
	{
		address large = makeAddr("large");
		address idle = makeAddr("idle");
		pool.mint(address(this), TICK_4545, TICK_5500, 1000 ether, "");
		pool.mint(large, TICK_4545, TICK_5500, 3000 ether, "");
		pool.mint(idle, TICK_5500, TICK_6250, 1000 ether, "");

		_swap(true, 1 ether);
		_swap(false, 4000 ether);

		(uint256 small0, uint256 small1) = _collectFees(address(this), TICK_4545, TICK_5500);
		(uint256 large0, uint256 large1) = _collectFees(large, TICK_4545, TICK_5500);
		(uint256 idle0, uint256 idle1) = _collectFees(idle, TICK_5500, TICK_6250);

		assertApproxEqAbs(small0, 0.003 ether / uint256(4), 1);
		assertApproxEqAbs(small1, 12 ether / uint256(4), 1);
		assertApproxEqAbs(large0, 0.003 ether * uint256(3) / 4, 1);
		assertApproxEqAbs(large1, 12 ether * uint256(3) / 4, 1);
		assertEq(idle0, 0);
		assertEq(idle1, 0);
	}

	/// Leaves fees from before a deposit to the liquidity that was there at the time.
	function testLateLiquidityEarnsNoEarlierFees() public
	{
		address late = makeAddr("late");
		pool.mint(address(this), TICK_4545, TICK_5500, 4000 ether, "");
		_swap(true, 1 ether);
		pool.mint(late, TICK_4545, TICK_5500, 4000 ether, "");

		(uint256 late0, ) = _collectFees(late, TICK_4545, TICK_5500);
		(uint256 early0, ) = _collectFees(address(this), TICK_4545, TICK_5500);

		assertEq(late0, 0);
		assertApproxEqAbs(early0, 0.003 ether, 1);
	}

	/// Records earlier fees of both tokens at new ticks below the price, and none at new ticks above it.
	function testMintRecordsEarlierFeesAtNewTicks() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		_swap(true, 0.01 ether);
		_swap(false, 100 ether);
		(uint256 growth0, uint256 growth1) = (pool.feeGrowthGlobal0X128(), pool.feeGrowthGlobal1X128());
		assertTrue(growth0 > 0 && growth1 > growth0);

		pool.mint(address(this), TICK_4000, TICK_4000 + 60, 1 ether, "");
		_assertFeesOutside(TICK_4000, growth0, growth1);
		_assertFeesOutside(TICK_4000 + 60, growth0, growth1);

		pool.mint(address(this), TICK_6250 - 60, TICK_6250, 1 ether, "");
		_assertFeesOutside(TICK_6250 - 60, 0, 0);
		_assertFeesOutside(TICK_6250, 0, 0);
	}

	/// Checks the fee records of a tick.
	function _assertFeesOutside(int24 tick, uint256 expected0, uint256 expected1) private view
	{
		(, , , uint256 outside0, uint256 outside1) = pool.ticks(tick);

		assertEq(outside0, expected0);
		assertEq(outside1, expected1);
	}

	/// Expects the pool to refuse a large and a tiny deposit into a range for lack of payment.
	function _expectUnpaidMint(int24 lowerTick, int24 upperTick) private
	{
		vm.expectRevert(IUniswapV3Pool.InsufficientInputAmount.selector);
		pool.mint(address(this), lowerTick, upperTick, 1 ether, "");

		vm.expectRevert(IUniswapV3Pool.InsufficientInputAmount.selector);
		pool.mint(address(this), lowerTick, upperTick, 1, "");
	}

	/// Credits and collects the fees of an owner.
	function _collectFees(address owner, int24 lowerTick, int24 upperTick) private returns (uint256 fees0, uint256 fees1)
	{
		vm.startPrank(owner);
		pool.burn(lowerTick, upperTick, 0);
		(fees0, fees1) = _collectAll(owner, lowerTick, upperTick);
		vm.stopPrank();
	}

	/// Collects everything that a position of the caller is owed.
	function _collectAll(address recipient, int24 lowerTick, int24 upperTick) private returns (uint128 amount0, uint128 amount1)
	{
		return pool.collect(recipient, lowerTick, upperTick, type(uint128).max, type(uint128).max);
	}

	/// Checks the price, the tick and the oracle settings of a pool.
	function _assertSlot0(UniswapV3Pool target, uint160 expectedPrice, int24 expectedTick, uint16 expectedCardinality) private view
	{
		(uint160 sqrtPriceX96, int24 tick, uint16 index, uint16 cardinality, uint16 cardinalityNext) = target.slot0();

		assertEq(sqrtPriceX96, expectedPrice);
		assertEq(tick, expectedTick);
		assertEq(index, 0);
		assertEq(cardinality, expectedCardinality);
		assertEq(cardinalityNext, expectedCardinality);
	}

	/// Checks the liquidity and the owed tokens of a position of the test contract.
	function _assertPosition(
		int24 lowerTick,
		int24 upperTick,
		uint128 expectedLiquidity,
		uint256 expectedOwed0,
		uint256 expectedOwed1
	) private view
	{
		(uint128 liquidity, , , uint128 owed0, uint128 owed1) = pool.positions(Position.key(address(this), lowerTick, upperTick));

		assertEq(liquidity, expectedLiquidity);
		assertEq(owed0, expectedOwed0);
		assertEq(owed1, expectedOwed1);
	}

	/// Checks the liquidity that a tick refers to and whether the bitmap marks it as used.
	function _assertTick(int24 tick, uint128 expectedGross, int128 expectedNet, bool expectedInUse) private view
	{
		(, uint128 liquidityGross, int128 liquidityNet, , ) = pool.ticks(tick);
		int24 compressed = tick / int24(pool.tickSpacing());
		uint256 word = pool.tickBitmap(int16(compressed >> 8));

		assertEq(liquidityGross, expectedGross);
		assertEq(liquidityNet, expectedNet);
		assertEq(word & (1 << uint8(uint24(compressed))) != 0, expectedInUse);
	}
}
