// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IUniswapV3LimitOrders} from "../../../../contracts/interfaces/IUniswapV3LimitOrders.sol";
import {IUniswapV3Manager} from "../../../../contracts/interfaces/IUniswapV3Manager.sol";
import {IUniswapV3NFTManager} from "../../../../contracts/interfaces/IUniswapV3NFTManager.sol";
import {DemoToken} from "../../../../contracts/tokens/DemoToken.sol";
import {PermitFixture} from "../../../helpers/PermitFixture.sol";

contract SelfPermitTest is PermitFixture {
	/// Pays for a swap with a signature instead of an approval, all in one transaction.
	function testSignaturePaysForASwap() public
	{
		(uint256 quoted, , , ) = quoter.quoteExactInput(_onePool(weth, usdc, FEE).path, 1 ether);
		uint256 usdcBefore = usdc.balanceOf(holder);
		assertEq(weth.allowance(holder, address(manager)), 0);

		bytes[] memory calls = _pair(_permitCall(weth, address(manager), 1 ether), _saleCall(1 ether));
		vm.prank(holder);
		manager.multicall(block.timestamp, calls);

		assertEq(weth.balanceOf(holder), 99 ether);
		assertEq(usdc.balanceOf(holder) - usdcBefore, quoted);
		assertEq(weth.allowance(holder, address(manager)), 0);
	}

	/// Pays for both tokens of a new position with signatures.
	function testSignaturesOpenAPosition() public
	{
		bytes[] memory calls = new bytes[](3);
		calls[0] = _permitCall(weth, address(nftManager), 1 ether);
		calls[1] = _permitCall(usdc, address(nftManager), 5_000 ether);
		calls[2] = abi.encodeCall(nftManager.mint, (IUniswapV3NFTManager.MintParams({
			recipient: holder,
			tokenA: address(weth),
			tokenB: address(usdc),
			fee: FEE,
			lowerTick: TICK_4545,
			upperTick: TICK_5500,
			amount0Desired: 1 ether,
			amount1Desired: 5_000 ether,
			amount0Min: 0,
			amount1Min: 0
		})));
		vm.prank(holder);
		nftManager.multicall(block.timestamp, calls);

		assertEq(nftManager.ownerOf(0), holder);
		assertLt(weth.balanceOf(holder), 100 ether);
		assertLt(usdc.balanceOf(holder), 500_000 ether);
	}

	/// Places an order together with the permission that lets the order book fill it later.
	function testSignaturePlacesAnOrder() public
	{
		bytes[] memory calls = _pair(
			_permitCall(weth, address(limitOrders), 1 ether),
			abi.encodeCall(limitOrders.placeOrder, (IUniswapV3LimitOrders.PlaceOrderParams({
				tokenIn: address(weth),
				tokenOut: address(usdc),
				amountIn: 1 ether,
				minAmountOut: 4_900 ether,
				expiry: uint64(block.timestamp + 1 days)
			})))
		);
		vm.prank(holder);
		limitOrders.multicall(block.timestamp, calls);
		assertEq(limitOrders.getOrdersOf(holder).length, 1);

		limitOrders.fillOrder(0, _onePool(weth, usdc, FEE).path);
		assertEq(weth.balanceOf(holder), 99 ether);
	}

	/// Continues when somebody else has used the signature first, which already gave the permission.
	function testUsedSignatureDoesNotStopTheCaller() public
	{
		Signature memory signature = _sign(weth, address(manager), 1 ether, block.timestamp);
		bytes[] memory calls = _pair(_permitCallWith(weth, 1 ether, signature), _saleCall(1 ether));

		vm.prank(trader);
		weth.permit(holder, address(manager), 1 ether, block.timestamp, signature.v, signature.r, signature.s);
		vm.prank(holder);
		manager.multicall(block.timestamp, calls);

		assertEq(weth.balanceOf(holder), 99 ether);
		assertEq(weth.nonces(holder), 1);
	}

	/// Refuses a signature in the hands of anybody but the account that has signed.
	function testSignatureServesOnlyItsOwner() public
	{
		address thief = makeAddr("thief");
		bytes[] memory calls = _pair(_permitCall(weth, address(manager), 1 ether), _saleCall(1 ether));

		vm.expectRevert(DemoToken.InvalidSignature.selector);
		vm.prank(thief);
		manager.multicall(block.timestamp, calls);
	}

	/// Refuses a signature for more than the holder has signed.
	function testSignatureServesOnlyItsAmount() public
	{
		Signature memory signature = _sign(weth, address(manager), 1 ether, block.timestamp);
		bytes[] memory calls = _pair(_permitCallWith(weth, 2 ether, signature), _saleCall(2 ether));

		vm.expectRevert(DemoToken.InvalidSignature.selector);
		vm.prank(holder);
		manager.multicall(block.timestamp, calls);
	}

	/// Returns the call that sells WETH for USDC on behalf of the holder.
	function _saleCall(uint256 amountIn) private view returns (bytes memory)
	{
		return abi.encodeCall(manager.swapExactInput, (IUniswapV3Manager.SwapExactInputParams({
			path: _onePool(weth, usdc, FEE).path,
			recipient: holder,
			amountIn: amountIn,
			minAmountOut: 0
		})));
	}

	/// Returns two calls as a list.
	function _pair(bytes memory first, bytes memory second) private pure returns (bytes[] memory calls)
	{
		calls = new bytes[](2);
		(calls[0], calls[1]) = (first, second);
	}
}
