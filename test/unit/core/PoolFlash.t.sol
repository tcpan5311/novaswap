// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IUniswapV3Pool} from "../../../contracts/interfaces/IUniswapV3Pool.sol";
import {PoolFixture} from "../../helpers/PoolFixture.sol";

contract PoolFlashTest is PoolFixture {
	uint256 private receivedFee0;
	uint256 private receivedFee1;
	uint256 private borrowed0;
	uint256 private borrowed1;

	/// Fills the pool with tokens to lend.
	function setUp() public override
	{
		super.setUp();
		_addLiquidity(TICK_4545, TICK_5500, 1 ether, 5000 ether);
	}

	/// Notes what the pool lent and charged before paying it back.
	function uniswapV3FlashCallback(uint256 fee0, uint256 fee1, bytes calldata data) external override
	{
		(receivedFee0, receivedFee1) = (fee0, fee1);
		borrowed0 = weth.balanceOf(address(this));
		borrowed1 = usdc.balanceOf(address(this));

		(uint256 amount0, uint256 amount1) = abi.decode(data, (uint256, uint256));
		if (paysToken0) weth.transfer(msg.sender, amount0 + fee0);
		if (paysToken1) usdc.transfer(msg.sender, amount1 + fee1);
	}

	/// Lends both tokens for the length of the callback and keeps the fee, rounded up.
	function testFlashLendsBothTokensForAFee() public
	{
		_assertFlash(0.1 ether, 1000 ether, 0.0003 ether, 3 ether);
		_assertFlash(1, 1001, 1, 4);
		_assertFlash(1001, 1, 4, 1);
	}

	/// Lends a single token without charging for the other one.
	function testFlashLendsOneToken() public
	{
		_assertFlash(0.1 ether, 0, 0.0003 ether, 0);
		_assertFlash(0, 1000 ether, 0, 3 ether);
	}

	/// Refuses to finish a loan when either token does not come back.
	function testFlashRejectsUnpaidLoans() public
	{
		paysToken0 = false;
		vm.expectRevert(IUniswapV3Pool.FlashLoanNotPaid.selector);
		pool.flash(0.1 ether, 1000 ether, abi.encode(0.1 ether, 1000 ether));

		(paysToken0, paysToken1) = (true, false);
		vm.expectRevert(IUniswapV3Pool.FlashLoanNotPaid.selector);
		pool.flash(0.1 ether, 1000 ether, abi.encode(0.1 ether, 1000 ether));
	}

	/// Refuses a loan that comes back without its fee.
	function testFlashRejectsMissingFees() public
	{
		vm.expectRevert(IUniswapV3Pool.FlashLoanNotPaid.selector);
		pool.flash(0.1 ether, 0, abi.encode(0.1 ether - 1, 0));

		vm.expectRevert(IUniswapV3Pool.FlashLoanNotPaid.selector);
		pool.flash(0, 1000 ether, abi.encode(0, 1000 ether - 1));
	}

	/// Takes a flash loan and checks what was lent, what it cost and where the fee went.
	function _assertFlash(uint256 amount0, uint256 amount1, uint256 fee0, uint256 fee1) private
	{
		uint256 own0 = weth.balanceOf(address(this));
		uint256 own1 = usdc.balanceOf(address(this));
		uint256 pool0 = weth.balanceOf(address(pool));
		uint256 pool1 = usdc.balanceOf(address(pool));

		vm.expectEmit(address(pool));
		emit IUniswapV3Pool.Flash(address(this), amount0, amount1);
		pool.flash(amount0, amount1, abi.encode(amount0, amount1));

		assertEq(borrowed0 - own0, amount0);
		assertEq(borrowed1 - own1, amount1);
		assertEq(receivedFee0, fee0);
		assertEq(receivedFee1, fee1);
		assertEq(weth.balanceOf(address(pool)) - pool0, fee0);
		assertEq(usdc.balanceOf(address(pool)) - pool1, fee1);
	}
}
