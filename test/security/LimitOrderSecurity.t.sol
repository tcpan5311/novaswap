// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IUniswapV3LimitOrders} from "../../contracts/interfaces/IUniswapV3LimitOrders.sol";
import {IUniswapV3Manager} from "../../contracts/interfaces/IUniswapV3Manager.sol";
import {ERC20Mintable} from "../helpers/ERC20Mintable.sol";
import {HookedToken} from "../helpers/HookedToken.sol";
import {RouteFixture} from "../helpers/RouteFixture.sol";

contract LimitOrderSecurityTest is RouteFixture {
	address private attacker;
	HookedToken private evil;

	/// Creates an attacker with a worthless token and pools that trade it one to one for real ones.
	function setUp() public override
	{
		super.setUp();

		attacker = makeAddr("attacker");
		evil = new HookedToken("EVIL");
		_createEvilPool(weth);
		_createEvilPool(usdc);
	}

	/// Protects an order from a path that hides the worthless token which it really buys behind stray bytes.
	function testStrayBytesCannotDivertAnOrder() public
	{
		_place(1 ether, 0.5 ether);
		bytes memory path = abi.encodePacked(weth, FEE, evil, usdc);

		vm.expectRevert(IUniswapV3LimitOrders.WrongPath.selector);
		vm.prank(attacker);
		limitOrders.fillOrder(0, path);
	}

	/// Protects an order from a token on its route that fills a second order to make up for the first one.
	function testReentrantTokenCannotPayWithASecondOrder() public
	{
		_place(1 ether, 1);
		_place(1 ether, 4_900 ether);
		bytes memory directPath = _onePool(weth, usdc, FEE).path;
		evil.setRemoteHook(address(manager), address(limitOrders), abi.encodeCall(limitOrders.fillOrder, (1, directPath)));

		vm.expectRevert(IUniswapV3LimitOrders.OrderBookLocked.selector);
		vm.prank(attacker);
		limitOrders.fillOrder(0, abi.encodePacked(weth, FEE, evil, FEE, usdc));
	}

	/// Keeps approved tokens out of reach of anything but the orders of their owner.
	function testApprovalsServeOnlyTheOrdersOfTheirOwner() public
	{
		uint256 balance = weth.balanceOf(trader);
		vm.startPrank(attacker);
		limitOrders.placeOrder(_request(1 ether, 1));

		vm.expectRevert();
		limitOrders.fillOrder(0, _onePool(weth, usdc, FEE).path);
		vm.expectRevert();
		manager.swapExactInput(IUniswapV3Manager.SwapExactInputParams({
			path: _onePool(weth, usdc, FEE).path,
			recipient: attacker,
			amountIn: 1 ether,
			minAmountOut: 0
		}));
		vm.stopPrank();

		assertEq(weth.balanceOf(trader), balance);
	}

	/// Places an order of the trader that sells WETH for USDC.
	function _place(uint256 amountIn, uint256 minAmountOut) private
	{
		vm.prank(trader);
		limitOrders.placeOrder(_request(amountIn, minAmountOut));
	}

	/// Returns an order that sells WETH for USDC within one day.
	function _request(uint256 amountIn, uint256 minAmountOut) private view returns (IUniswapV3LimitOrders.PlaceOrderParams memory)
	{
		return IUniswapV3LimitOrders.PlaceOrderParams({
			tokenIn: address(weth),
			tokenOut: address(usdc),
			amountIn: amountIn,
			minAmountOut: minAmountOut,
			expiry: uint64(block.timestamp + 1 days)
		});
	}

	/// Creates a pool that trades the worthless token one to one for a real one.
	function _createEvilPool(ERC20Mintable token) private
	{
		(ERC20Mintable token0, ERC20Mintable token1) = address(evil) < address(token) ? (ERC20Mintable(evil), token) : (token, ERC20Mintable(evil));
		_fund(provider, evil);
		_fund(provider, token);
		_createPool(token0, token1, FEE, 1);
		_provide(token0, token1, FEE, -887220, 887220, 1_000 ether, 1_000 ether);
	}
}
