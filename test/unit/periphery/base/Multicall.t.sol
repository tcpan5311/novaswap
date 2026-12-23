// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IMulticall} from "../../../../contracts/interfaces/base/IMulticall.sol";
import {IUniswapV3Manager} from "../../../../contracts/interfaces/IUniswapV3Manager.sol";
import {IUniswapV3NFTManager} from "../../../../contracts/interfaces/IUniswapV3NFTManager.sol";
import {RouteFixture} from "../../../helpers/RouteFixture.sol";

contract MulticallTest is RouteFixture {
	/// Sells one amount along two routes and returns the result of each of them.
	function testRunsSeveralSwapsForTheCaller() public
	{
		(uint256 quotedDirect, , , ) = quoter.quoteExactInput(_onePool(weth, usdc, FEE).path, 1 ether);
		(uint256 quotedOther, , , ) = quoter.quoteExactInput(_onePool(weth, uni, FEE).path, 2 ether);
		uint256 wethBefore = weth.balanceOf(trader);
		uint256 usdcBefore = usdc.balanceOf(trader);
		uint256 uniBefore = uni.balanceOf(trader);

		bytes[] memory calls = new bytes[](2);
		calls[0] = _sale(_onePool(weth, usdc, FEE).path, 1 ether, quotedDirect);
		calls[1] = _sale(_onePool(weth, uni, FEE).path, 2 ether, quotedOther);
		vm.prank(trader);
		bytes[] memory results = manager.multicall(block.timestamp, calls);

		assertEq(results.length, 2);
		assertEq(abi.decode(results[0], (uint256)), quotedDirect);
		assertEq(abi.decode(results[1], (uint256)), quotedOther);
		assertEq(wethBefore - weth.balanceOf(trader), 3 ether);
		assertEq(usdc.balanceOf(trader) - usdcBefore, quotedDirect);
		assertEq(uni.balanceOf(trader) - uniBefore, quotedOther);
	}

	/// Undoes the first call and passes on the reason when the second one fails.
	function testCancelsEverythingWhenOneCallFails() public
	{
		(uint256 quoted, , , ) = quoter.quoteExactInput(_onePool(weth, uni, FEE).path, 2 ether);
		uint256 wethBefore = weth.balanceOf(trader);

		bytes[] memory calls = new bytes[](2);
		calls[0] = _sale(_onePool(weth, usdc, FEE).path, 1 ether, 0);
		calls[1] = _sale(_onePool(weth, uni, FEE).path, 2 ether, quoted + 1);

		vm.expectRevert(abi.encodeWithSelector(IUniswapV3Manager.TooLittleReceived.selector, quoted));
		vm.prank(trader);
		manager.multicall(block.timestamp, calls);

		assertEq(weth.balanceOf(trader), wethBefore);
	}

	/// Accepts calls up to the deadline and rejects them one second later, in both managers.
	function testRejectsCallsAfterTheDeadline() public
	{
		uint256 deadline = block.timestamp + 30 minutes;
		bytes[] memory calls = new bytes[](0);

		vm.warp(deadline);
		assertEq(manager.multicall(deadline, calls).length, 0);
		assertEq(nftManager.multicall(deadline, calls).length, 0);

		vm.warp(deadline + 1);
		vm.expectRevert(IMulticall.DeadlinePassed.selector);
		manager.multicall(deadline, calls);

		vm.expectRevert(IMulticall.DeadlinePassed.selector);
		nftManager.multicall(deadline, calls);
	}

	/// Removes the liquidity of a token and pays it out in one transaction.
	function testRemovesAndCollectsLiquidityAtOnce() public
	{
		uint256 tokenId = _mintToken();
		(uint128 liquidity, , , , ) = nftManager.shares(tokenId);
		uint256 wethBefore = weth.balanceOf(trader);

		bytes[] memory calls = _withdrawal(tokenId, liquidity);
		vm.prank(trader);
		bytes[] memory results = nftManager.multicall(block.timestamp, calls);

		(uint256 removed0, uint256 removed1) = abi.decode(results[0], (uint256, uint256));
		(uint128 collected0, uint128 collected1) = abi.decode(results[1], (uint128, uint128));
		assertEq(collected0, removed0);
		assertEq(collected1, removed1);
		assertGt(collected0, 0);
		assertEq(weth.balanceOf(trader) - wethBefore, collected0);
	}

	/// Checks the rights of whoever sends the batch, not those of the contract that runs it.
	function testKeepsTheRightsOfTheCaller() public
	{
		uint256 tokenId = _mintToken();
		(uint128 liquidity, , , , ) = nftManager.shares(tokenId);
		bytes[] memory calls = _withdrawal(tokenId, liquidity);

		vm.expectRevert(IUniswapV3NFTManager.NotAuthorized.selector);
		vm.prank(provider);
		nftManager.multicall(block.timestamp, calls);
	}

	/// Mints a token around the current WETH price for the trader.
	function _mintToken() private returns (uint256 tokenId)
	{
		vm.prank(trader);
		return nftManager.mint(IUniswapV3NFTManager.MintParams({
			recipient: trader,
			tokenA: address(weth),
			tokenB: address(usdc),
			fee: FEE,
			lowerTick: TICK_4545,
			upperTick: TICK_5500,
			amount0Desired: 1 ether,
			amount1Desired: 5000 ether,
			amount0Min: 0,
			amount1Min: 0
		}));
	}

	/// Returns the calls that remove liquidity from a token and collect everything that it is owed.
	function _withdrawal(uint256 tokenId, uint128 liquidity) private view returns (bytes[] memory calls)
	{
		calls = new bytes[](2);
		calls[0] = abi.encodeCall(nftManager.removeLiquidity, (IUniswapV3NFTManager.RemoveLiquidityParams({
			tokenId: tokenId,
			liquidity: liquidity,
			amount0Min: 0,
			amount1Min: 0
		})));
		calls[1] = abi.encodeCall(nftManager.collect, (IUniswapV3NFTManager.CollectParams({
			tokenId: tokenId,
			amount0: type(uint128).max,
			amount1: type(uint128).max
		})));
	}

	/// Returns the call that sells an exact amount along a path for the trader.
	function _sale(bytes memory path, uint256 amountIn, uint256 minAmountOut) private view returns (bytes memory)
	{
		return abi.encodeCall(manager.swapExactInput, (IUniswapV3Manager.SwapExactInputParams({
			path: path,
			recipient: trader,
			amountIn: amountIn,
			minAmountOut: minAmountOut
		})));
	}
}
