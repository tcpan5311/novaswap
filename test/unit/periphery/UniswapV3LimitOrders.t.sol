// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IUniswapV3LimitOrders} from "../../../contracts/interfaces/IUniswapV3LimitOrders.sol";
import {IUniswapV3Manager} from "../../../contracts/interfaces/IUniswapV3Manager.sol";
import {ERC20Mintable} from "../../helpers/ERC20Mintable.sol";
import {RouteFixture} from "../../helpers/RouteFixture.sol";
import {TaxedToken} from "../../helpers/TaxedToken.sol";

contract UniswapV3LimitOrdersTest is RouteFixture {
	uint64 private constant ONE_DAY = 1 days;

	address private filler;
	bytes private directPath;

	/// Prepares an account without tokens that fills the orders of others.
	function setUp() public override
	{
		super.setUp();

		filler = makeAddr("filler");
		directPath = _onePool(weth, usdc, FEE).path;
	}

	/// Stores an order and leaves the tokens in the wallet of its owner.
	function testPlaceOrderStoresTheRequest() public
	{
		uint256 balance = weth.balanceOf(trader);

		vm.expectEmit(address(limitOrders));
		emit IUniswapV3LimitOrders.PlaceOrder(0, trader, address(weth), address(usdc), 1 ether, 5_500 ether, _tomorrow());
		uint256 orderId = _place(weth, usdc, 1 ether, 5_500 ether);

		assertEq(orderId, 0);
		assertEq(limitOrders.manager(), address(manager));
		assertEq(weth.balanceOf(trader), balance);
		assertEq(weth.balanceOf(address(limitOrders)), 0);

		IUniswapV3LimitOrders.Order memory order = limitOrders.getOrdersOf(trader)[0];
		assertEq(order.id, 0);
		assertEq(order.owner, trader);
		assertEq(order.expiry, _tomorrow());
		assertEq(order.tokenIn, address(weth));
		assertEq(order.tokenOut, address(usdc));
		assertEq(order.amountIn, 1 ether);
		assertEq(order.minAmountOut, 5_500 ether);
		assertEq(order.amountOut, 0);
		_assertStatus(0, IUniswapV3LimitOrders.OrderStatus.Open);
	}

	/// Rejects orders that can never be filled in a sensible way.
	function testPlaceOrderRejectsInvalidRequests() public
	{
		vm.expectRevert(IUniswapV3LimitOrders.InvalidOrder.selector);
		_place(weth, weth, 1 ether, 1 ether);

		vm.expectRevert(IUniswapV3LimitOrders.InvalidOrder.selector);
		_place(weth, usdc, 0, 1 ether);

		vm.expectRevert(IUniswapV3LimitOrders.InvalidOrder.selector);
		_place(weth, usdc, 1 ether, 0);

		vm.expectRevert(IUniswapV3LimitOrders.OrderExpired.selector);
		_placeUntil(uint64(block.timestamp));
	}

	/// Lets anybody fill an order once the price is right, and pays everything to its owner.
	function testFillOrderPaysTheOwner() public
	{
		_place(weth, usdc, 1 ether, 4_900 ether);
		(uint256 quoted, , , ) = quoter.quoteExactInput(directPath, 1 ether);
		uint256 wethBefore = weth.balanceOf(trader);
		uint256 usdcBefore = usdc.balanceOf(trader);
		assertGt(quoted, 4_900 ether);

		vm.expectEmit(address(limitOrders));
		emit IUniswapV3LimitOrders.FillOrder(0, trader, quoted);
		uint256 amountOut = _fill(0, directPath);

		assertEq(amountOut, quoted);
		assertEq(wethBefore - weth.balanceOf(trader), 1 ether);
		assertEq(usdc.balanceOf(trader) - usdcBefore, quoted);
		assertEq(limitOrders.getOrdersOf(trader)[0].amountOut, quoted);
		assertEq(limitOrders.getOpenOrderCount(), 0);
		_assertStatus(0, IUniswapV3LimitOrders.OrderStatus.Filled);
		_assertKeepsNothing();
	}

	/// Fills an order along several pools.
	function testFillOrderAlongSeveralPools() public
	{
		_place(uni, dai, 3 ether, 1_400 ether);

		assertEq(_fill(0, _threePools(false).path), 1489.219708222488920424 ether);
		_assertKeepsNothing();
	}

	/// Leaves an order open as long as the pools offer a single unit less than its owner asks for.
	function testFillOrderWaitsForThePrice() public
	{
		(uint256 quoted, , , ) = quoter.quoteExactInput(directPath, 1 ether);
		_place(weth, usdc, 1 ether, quoted + 1);
		_place(weth, usdc, 1 ether, quoted);

		vm.expectRevert(abi.encodeWithSelector(IUniswapV3Manager.TooLittleReceived.selector, quoted));
		_fill(0, directPath);
		_assertStatus(0, IUniswapV3LimitOrders.OrderStatus.Open);

		assertEq(_fill(1, directPath), quoted);
	}

	/// Rejects paths that do not lead from the token of the order to the wanted one.
	function testFillOrderRejectsWrongPaths() public
	{
		_place(weth, usdc, 1 ether, 1);

		bytes[4] memory paths = [
			_onePool(usdc, weth, FEE).path,
			_onePool(weth, uni, FEE).path,
			abi.encodePacked(weth, FEE, uni, usdc),
			bytes("")
		];
		for (uint256 i = 0; i < paths.length; ++i) {
			vm.expectRevert(IUniswapV3LimitOrders.WrongPath.selector);
			_fill(0, paths[i]);
		}
	}

	/// Fills every order at most once and never after it has expired.
	function testFillOrderRejectsClosedOrders() public
	{
		vm.expectRevert(IUniswapV3LimitOrders.OrderNotOpen.selector);
		_fill(0, directPath);

		_place(weth, usdc, 1 ether, 1);
		_fill(0, directPath);
		vm.expectRevert(IUniswapV3LimitOrders.OrderNotOpen.selector);
		_fill(0, directPath);

		_place(weth, usdc, 1 ether, 1);
		vm.warp(_tomorrow());
		uint256 snapshot = vm.snapshotState();
		_fill(1, directPath);
		vm.revertToState(snapshot);

		skip(1);
		vm.expectRevert(IUniswapV3LimitOrders.OrderExpired.selector);
		_fill(1, directPath);
	}

	/// Cannot fill an order whose owner has spent the tokens or withdrawn the approval.
	function testFillOrderNeedsTheTokensOfTheOwner() public
	{
		_place(weth, usdc, 1 ether, 1);
		uint256 snapshot = vm.snapshotState();

		vm.prank(trader);
		weth.approve(address(limitOrders), 1 ether - 1);
		vm.expectRevert();
		_fill(0, directPath);
		vm.revertToState(snapshot);

		uint256 balance = weth.balanceOf(trader);
		vm.prank(trader);
		weth.transfer(provider, balance);
		vm.expectRevert();
		_fill(0, directPath);
		_assertStatus(0, IUniswapV3LimitOrders.OrderStatus.Open);
	}

	/// Counts what arrives at the owner when a token keeps a part of every transfer.
	function testFillOrderCountsWhatTheOwnerReceives() public
	{
		TaxedToken taxed = new TaxedToken("TAX");
		_fund(provider, taxed);
		(ERC20Mintable token0, ERC20Mintable token1) = address(taxed) < address(weth) ? (ERC20Mintable(taxed), weth) : (weth, ERC20Mintable(taxed));
		_createPool(token0, token1, FEE, 1);
		_provide(token0, token1, FEE, -887220, 887220, 1_000 ether, 1_000 ether);
		bytes memory path = _onePool(weth, taxed, FEE).path;
		(uint256 quoted, , , ) = quoter.quoteExactInput(path, 1 ether);
		_place(weth, taxed, 1 ether, quoted * 95 / 100);

		taxed.setTax(6);
		vm.expectRevert(abi.encodeWithSelector(IUniswapV3LimitOrders.TooLittleReceived.selector, quoted - quoted * 6 / 100));
		_fill(0, path);

		taxed.setTax(4);
		assertEq(_fill(0, path), quoted - quoted * 4 / 100);
		assertEq(taxed.balanceOf(trader), quoted - quoted * 4 / 100);
	}

	/// Lets the owner cancel an order at any time, and anybody else once it has expired.
	function testCancelOrder() public
	{
		_place(weth, usdc, 1 ether, 5_500 ether);
		_place(weth, usdc, 1 ether, 5_500 ether);

		vm.warp(_tomorrow());
		vm.expectRevert(IUniswapV3LimitOrders.NotAuthorized.selector);
		_cancel(filler, 0);

		vm.expectEmit(address(limitOrders));
		emit IUniswapV3LimitOrders.CancelOrder(0, trader);
		_cancel(trader, 0);
		_assertStatus(0, IUniswapV3LimitOrders.OrderStatus.Cancelled);

		skip(1);
		_cancel(filler, 1);
		_assertStatus(1, IUniswapV3LimitOrders.OrderStatus.Expired);

		vm.expectRevert(IUniswapV3LimitOrders.OrderNotOpen.selector);
		_cancel(trader, 1);
	}

	/// Lists the waiting orders in sections and the orders of an account completely.
	function testListsOrders() public
	{
		for (uint256 i = 0; i < 5; ++i) {
			_place(weth, usdc, 1 ether, 5_500 ether + i);
		}
		_cancel(trader, 1);

		assertEq(limitOrders.getOpenOrderCount(), 4);
		assertEq(limitOrders.getOpenOrders(0, 4).length, 4);
		assertEq(limitOrders.getOpenOrders(0, 100).length, 4);
		assertEq(limitOrders.getOpenOrders(3, 100).length, 1);
		assertEq(limitOrders.getOpenOrders(4, 100).length, 0);
		assertEq(limitOrders.getOrdersOf(filler).length, 0);

		IUniswapV3LimitOrders.Order[] memory orders = limitOrders.getOrdersOf(trader);
		assertEq(orders.length, 5);
		for (uint256 i = 0; i < 5; ++i) {
			assertEq(orders[i].id, i);
			assertEq(orders[i].minAmountOut, 5_500 ether + i);
		}
	}

	/// Keeps the list of waiting orders complete, whichever orders are closed first.
	function testFuzzListsExactlyTheWaitingOrders(uint8 closedOrders) public
	{
		for (uint256 i = 0; i < 8; ++i) {
			_place(weth, usdc, 1 ether, 5_500 ether);
		}
		uint256 waiting = 8;
		for (uint256 i = 0; i < 8; ++i) {
			if (closedOrders >> i & 1 == 0) continue;
			_cancel(trader, i);
			--waiting;
		}

		IUniswapV3LimitOrders.Order[] memory orders = limitOrders.getOpenOrders(0, 8);
		uint256 found;
		for (uint256 i = 0; i < orders.length; ++i) {
			assertEq(closedOrders >> orders[i].id & 1, 0);
			assertEq(found >> orders[i].id & 1, 0);
			found |= 1 << orders[i].id;
		}
		assertEq(orders.length, waiting);
		assertEq(limitOrders.getOpenOrderCount(), waiting);
	}

	/// Never pays less than the owner asks for and never takes more than the order allows.
	function testFuzzFillOrderKeepsTheTerms(uint256 amountIn, uint256 minAmountOut) public
	{
		amountIn = bound(amountIn, 1e6, 20 ether);
		(uint256 quoted, , , ) = quoter.quoteExactInput(directPath, amountIn);
		minAmountOut = bound(minAmountOut, 1, quoted * 2);
		uint256 wethBefore = weth.balanceOf(trader);
		uint256 usdcBefore = usdc.balanceOf(trader);
		_place(weth, usdc, amountIn, minAmountOut);

		if (minAmountOut > quoted) vm.expectRevert();
		_fill(0, directPath);

		bool isFilled = minAmountOut <= quoted;
		assertEq(wethBefore - weth.balanceOf(trader), isFilled ? amountIn : 0);
		assertGe(usdc.balanceOf(trader) - usdcBefore, isFilled ? minAmountOut : 0);
		_assertKeepsNothing();
	}

	/// Places an order of the trader that is valid for one day.
	function _place(ERC20Mintable tokenIn, ERC20Mintable tokenOut, uint256 amountIn, uint256 minAmountOut) private returns (uint256 orderId)
	{
		vm.prank(trader);
		return limitOrders.placeOrder(IUniswapV3LimitOrders.PlaceOrderParams({
			tokenIn: address(tokenIn),
			tokenOut: address(tokenOut),
			amountIn: amountIn,
			minAmountOut: minAmountOut,
			expiry: _tomorrow()
		}));
	}

	/// Places an order of the trader that is valid until the given time.
	function _placeUntil(uint64 expiry) private
	{
		vm.prank(trader);
		limitOrders.placeOrder(IUniswapV3LimitOrders.PlaceOrderParams({
			tokenIn: address(weth),
			tokenOut: address(usdc),
			amountIn: 1 ether,
			minAmountOut: 1,
			expiry: expiry
		}));
	}

	/// Fills an order as an account that holds no tokens.
	function _fill(uint256 orderId, bytes memory path) private returns (uint256 amountOut)
	{
		vm.prank(filler);
		return limitOrders.fillOrder(orderId, path);
	}

	/// Cancels an order as the given account.
	function _cancel(address account, uint256 orderId) private
	{
		vm.prank(account);
		limitOrders.cancelOrder(orderId);
	}

	/// Checks the status of an order of the trader.
	function _assertStatus(uint256 orderId, IUniswapV3LimitOrders.OrderStatus expected) private view
	{
		assertEq(uint256(limitOrders.getOrdersOf(trader)[orderId].status), uint256(expected));
	}

	/// Checks that the order book holds no tokens and leaves no approval behind.
	function _assertKeepsNothing() private view
	{
		ERC20Mintable[4] memory tokens = [weth, usdc, uni, dai];
		for (uint256 i = 0; i < tokens.length; ++i) {
			assertEq(tokens[i].balanceOf(address(limitOrders)), 0);
			assertEq(tokens[i].allowance(address(limitOrders), address(manager)), 0);
		}
	}

	/// Returns the time one day after the start of the test.
	function _tomorrow() private pure returns (uint64)
	{
		return 1 + ONE_DAY;
	}
}
