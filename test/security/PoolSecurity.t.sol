// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";

import {UniswapV3Pool} from "../../contracts/core/UniswapV3Pool.sol";
import {TickMath} from "../../contracts/core/libraries/TickMath.sol";
import {IUniswapV3Pool} from "../../contracts/interfaces/IUniswapV3Pool.sol";
import {PoolFixture} from "../helpers/PoolFixture.sol";
import {UnusualToken} from "../helpers/UnusualToken.sol";

contract PoolSecurityTest is PoolFixture {
	bool private reenters;

	/// Tries every function of the pool before paying for liquidity, when a test asks for it.
	function uniswapV3MintCallback(uint256 amount0, uint256 amount1, bytes calldata) external override
	{
		if (reenters) _expectEveryCallToBeLocked();
		_payToCaller(amount0, amount1);
	}

	/// Tries every function of the pool before paying for a swap, when a test asks for it.
	function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata) external override
	{
		if (reenters) _expectEveryCallToBeLocked();
		_payToCaller(amount0Delta > 0 ? uint256(amount0Delta) : 0, amount1Delta > 0 ? uint256(amount1Delta) : 0);
	}

	/// Tries every function of the pool before returning a flash loan.
	function uniswapV3FlashCallback(uint256 fee0, uint256 fee1, bytes calldata data) external override
	{
		_expectEveryCallToBeLocked();
		(uint256 amount0, uint256 amount1) = abi.decode(data, (uint256, uint256));
		_payToCaller(amount0 + fee0, amount1 + fee1);
	}

	/// Stops a stranger from draining the pool with a burn so large that it would count as a deposit.
	function testOversizedBurnCannotDrainThePool() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
		address thief = makeAddr("thief");

		vm.startPrank(thief);
		vm.expectRevert(abi.encodeWithSelector(SafeCast.SafeCastOverflowedIntDowncast.selector, 128, type(uint128).max));
		pool.burn(TICK_4545, TICK_5500, type(uint128).max);
		(uint128 amount0, uint128 amount1) = pool.collect(thief, TICK_4545, TICK_5500, type(uint128).max, type(uint128).max);
		vm.stopPrank();

		assertEq(amount0, 0);
		assertEq(amount1, 0);
	}

	/// Stops a deposit so large that it would count as a withdrawal from the position of somebody else.
	function testOversizedMintIsRejected() public
	{
		uint128 amount = uint128(type(int128).max) + 1;

		vm.expectRevert(abi.encodeWithSelector(SafeCast.SafeCastOverflowedIntDowncast.selector, 128, amount));
		pool.mint(makeAddr("victim"), TICK_4545, TICK_5500, amount, "");
	}

	/// Refuses a withdrawal of either token that is too large to be recorded, instead of losing the excess.
	function testOversizedWithdrawalsAreNotCutOff() public
	{
		_checkOversizedWithdrawal(100, -690000, -600000, 0);
		_checkOversizedWithdrawal(500, 690000, 0, 600000);
	}

	/// Keeps withdrawals possible when a stranger piles up cheap liquidity at a distant tick.
	function testStrangersCannotBlockAWithdrawal() public
	{
		address stranger = makeAddr("stranger");
		int24 edge = 799980;
		pool.mint(address(this), TICK_4545, edge, 1 ether, "");
		uint128 room = pool.maxLiquidityPerTick() - 1 ether;

		vm.expectRevert(IUniswapV3Pool.TooMuchLiquidity.selector);
		pool.mint(stranger, edge, edge + 60, room + 1, "");

		pool.mint(stranger, edge, edge + 60, room, "");
		pool.burn(TICK_4545, edge, 1 ether);
		assertEq(_positionLiquidity(pool, address(this), TICK_4545, edge), 0);
	}

	/// Keeps the pool locked while it waits for the payment of a deposit.
	function testPoolIsLockedDuringMint() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		reenters = true;
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
	}

	/// Keeps the pool locked while it waits for the payment of a swap.
	function testPoolIsLockedDuringSwap() public
	{
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		reenters = true;
		_swap(true, 0.1 ether);
	}

	/// Keeps borrowed tokens from being used as a deposit into the pool that lent them.
	function testPoolIsLockedDuringFlash() public
	{
		(, uint256 amount0, uint256 amount1) = _addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);

		pool.flash(amount0, amount1, abi.encode(amount0, amount1));
		_swap(true, 0.1 ether);
	}

	/// Refuses liquidity for a pool without a price, whose value the first price could change.
	function testPoolRejectsLiquidityBeforeItHasAPrice() public
	{
		pool = UniswapV3Pool(factory.createPool(address(weth), address(usdc), 500));

		vm.expectRevert(IUniswapV3Pool.NotInitialized.selector);
		pool.mint(address(this), TICK_4545, TICK_5500, 1 ether, "");

		pool.initialize(_sqrtPrice(5000));
		pool.mint(address(this), TICK_4545, TICK_5500, 1 ether, "");
	}

	/// Accepts every valid range after fees have accrued, including those whose fee counter starts below zero.
	function testEveryRangeOpensAfterFeesHaveAccrued() public
	{
		_addLiquidity(TICK_4000, TICK_6250, 100 ether, 500_000 ether);
		_addLiquidity(TICK_4545, TICK_5500, 10 ether, 50_000 ether);
		_swap(true, 20 ether);
		_swap(false, 150_000 ether);
		_swap(true, 15 ether);

		for (int24 lowerTick = TICK_4545; lowerTick < TICK_5500; lowerTick += 180) {
			for (int24 upperTick = lowerTick + 60; upperTick <= TICK_5500; upperTick += 240) {
				pool.mint(address(this), lowerTick, upperTick, 1 ether, "");
				pool.burn(lowerTick, upperTick, 1 ether);
			}
		}
	}

	/// Works with tokens that answer transfers with nothing at all and refuse to move zero tokens.
	function testUnusualTokensWork() public
	{
		UnusualToken[2] memory tokens = _useUnusualTokens();
		tokens[0].setReply(UnusualToken.Reply.Nothing);
		tokens[1].setReply(UnusualToken.Reply.Nothing);

		_swap(true, 1 ether);
		_swap(false, 1 ether);
		pool.mint(address(this), 600, 1200, 1 ether, "");
		pool.mint(address(this), -1200, -600, 1 ether, "");
		pool.burn(-6000, 6000, 1 ether);
		pool.collect(makeAddr("recipient"), -6000, 6000, 1, 0);
		pool.collect(makeAddr("recipient"), -6000, 6000, 0, 1);
		pool.flash(1, 0, abi.encode(1, 0));
		pool.flash(0, 1, abi.encode(0, 1));

		assertEq(tokens[0].balanceOf(makeAddr("recipient")), 1);
		assertEq(tokens[1].balanceOf(makeAddr("recipient")), 1);
	}

	/// Cancels every payout when a token reports that it could not be sent.
	function testTokensThatReportFailureAreRejected() public
	{
		UnusualToken[2] memory tokens = _useUnusualTokens();
		pool.burn(-6000, 6000, 1 ether);

		for (uint256 i = 0; i < 2; ++i) {
			bytes memory reason = abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(tokens[i]));
			tokens[i].setReply(UnusualToken.Reply.Failure);

			vm.expectRevert(reason);
			this.swapInDirection(i == 1);

			vm.expectRevert(reason);
			pool.collect(address(this), -6000, 6000, uint128(1 - i), uint128(i));

			vm.expectRevert(reason);
			pool.flash(1 - i, i, "");

			tokens[i].setReply(UnusualToken.Reply.Success);
		}
	}

	/// Swaps in a separate call, so that a test can expect it to fail.
	function swapInDirection(bool zeroForOne) external
	{
		_swap(zeroForOne, 1 ether);
	}

	/// Replaces the pool with one that holds two unusual tokens, and returns them in the order of the pool.
	function _useUnusualTokens() private returns (UnusualToken[2] memory tokens)
	{
		tokens = [new UnusualToken(), new UnusualToken()];
		if (address(tokens[0]) > address(tokens[1])) (tokens[0], tokens[1]) = (tokens[1], tokens[0]);

		for (uint256 i = 0; i < 2; ++i) {
			tokens[i].setReply(UnusualToken.Reply.Success);
			tokens[i].mint(address(this), 1_000 ether);
		}

		pool = UniswapV3Pool(factory.createPool(address(tokens[0]), address(tokens[1]), FEE));
		pool.initialize(_sqrtPrice(1));
		pool.mint(address(this), -6000, 6000, 100 ether, "");
	}

	/// Fails to withdraw an oversized deposit at once and succeeds in two parts.
	function _checkOversizedWithdrawal(uint24 fee, int24 tick, int24 lowerTick, int24 upperTick) private
	{
		pool = UniswapV3Pool(factory.createPool(address(weth), address(usdc), fee));
		pool.initialize(TickMath.getSqrtRatioAtTick(tick));
		weth.mint(address(this), 1e39);
		usdc.mint(address(this), 1e39);

		(uint256 paid0, uint256 paid1) = pool.mint(address(this), lowerTick, upperTick, 4e25, "");
		uint256 paid = paid0 + paid1;
		assertGt(paid, type(uint128).max);

		vm.expectRevert(abi.encodeWithSelector(SafeCast.SafeCastOverflowedUintDowncast.selector, 128, paid - 1));
		pool.burn(lowerTick, upperTick, 4e25);

		uint256 collected;
		for (uint256 i = 0; i < 2; ++i) {
			pool.burn(lowerTick, upperTick, 2e25);
			(uint128 amount0, uint128 amount1) =
				pool.collect(address(this), lowerTick, upperTick, type(uint128).max, type(uint128).max);
			collected += uint256(amount0) + amount1;
		}
		assertApproxEqAbs(collected, paid, 2);
	}

	/// Expects each function that changes the pool to report that it is locked.
	function _expectEveryCallToBeLocked() private
	{
		uint160 limit = TickMath.MIN_SQRT_RATIO + 1;

		vm.expectRevert(IUniswapV3Pool.PoolLocked.selector);
		pool.mint(address(this), TICK_4545, TICK_5500, 1, "");

		vm.expectRevert(IUniswapV3Pool.PoolLocked.selector);
		pool.burn(TICK_4545, TICK_5500, 0);

		vm.expectRevert(IUniswapV3Pool.PoolLocked.selector);
		pool.collect(address(this), TICK_4545, TICK_5500, 1, 1);

		vm.expectRevert(IUniswapV3Pool.PoolLocked.selector);
		pool.swap(address(this), true, 1, limit, "");

		vm.expectRevert(IUniswapV3Pool.PoolLocked.selector);
		pool.flash(1, 1, "");
	}

	/// Pays the calling pool in its own two tokens.
	function _payToCaller(uint256 amount0, uint256 amount1) private
	{
		if (amount0 > 0) UnusualToken(pool.token0()).transfer(msg.sender, amount0);
		if (amount1 > 0) UnusualToken(pool.token1()).transfer(msg.sender, amount1);
	}
}
