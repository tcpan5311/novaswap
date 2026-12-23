// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

import {IUniswapV3LimitOrders} from "../interfaces/IUniswapV3LimitOrders.sol";
import {IUniswapV3Manager} from "../interfaces/IUniswapV3Manager.sol";
import {Multicall} from "./base/Multicall.sol";
import {SelfPermit} from "./base/SelfPermit.sol";
import {Path} from "./libraries/Path.sol";

contract UniswapV3LimitOrders is IUniswapV3LimitOrders, Multicall, SelfPermit {
	using Path for bytes;
	using SafeERC20 for IERC20;

	address public immutable manager;
	Order[] private orders;
	uint256[] private openOrderIds;
	mapping(uint256 => uint256) private openPlaces;
	mapping(address => uint256[]) private orderIdsOf;
	bool private transient entered;

	modifier nonReentrant() {
		_enter();
		_;
		entered = false;
	}

	/// Connects the order book to the manager through which orders are filled.
	constructor(address manager_)
	{
		manager = manager_;
	}

	/// Returns the number of orders that wait to be filled, including expired ones that nobody has closed yet.
	function getOpenOrderCount() external view returns (uint256)
	{
		return openOrderIds.length;
	}

	/// Returns the waiting orders in a section of their list, which ends before the second number.
	function getOpenOrders(uint256 start, uint256 end) external view returns (Order[] memory)
	{
		uint256 last = Math.min(end, openOrderIds.length);
		uint256 first = Math.min(start, last);
		uint256[] memory orderIds = new uint256[](last - first);
		for (uint256 i = 0; i < orderIds.length; ++i) {
			orderIds[i] = openOrderIds[first + i];
		}

		return _getOrders(orderIds);
	}

	/// Returns every order that an account has placed, from the oldest to the latest.
	function getOrdersOf(address owner) external view returns (Order[] memory)
	{
		return _getOrders(orderIdsOf[owner]);
	}

	/// Stores an order of the caller, who keeps the tokens until the order is filled.
	function placeOrder(PlaceOrderParams calldata params) external returns (uint256 orderId)
	{
		if (params.tokenIn == params.tokenOut || params.amountIn == 0 || params.minAmountOut == 0) revert InvalidOrder();
		if (params.expiry <= block.timestamp) revert OrderExpired();

		orderId = orders.length;
		orders.push(Order({
			id: orderId,
			owner: msg.sender,
			expiry: params.expiry,
			status: OrderStatus.Open,
			tokenIn: params.tokenIn,
			tokenOut: params.tokenOut,
			amountIn: params.amountIn,
			minAmountOut: params.minAmountOut,
			amountOut: 0
		}));
		orderIdsOf[msg.sender].push(orderId);
		openPlaces[orderId] = openOrderIds.length;
		openOrderIds.push(orderId);

		emit PlaceOrder(
			orderId,
			msg.sender,
			params.tokenIn,
			params.tokenOut,
			params.amountIn,
			params.minAmountOut,
			params.expiry
		);
	}

	/// Sells the tokens of an order along a path when that yields at least what its owner asks for.
	function fillOrder(uint256 orderId, bytes calldata path) external nonReentrant returns (uint256 amountOut)
	{
		_requireOpen(orderId);
		Order storage order = orders[orderId];
		if (block.timestamp > order.expiry) revert OrderExpired();
		if (!path.connects(order.tokenIn, order.tokenOut)) revert WrongPath();

		_closeOrder(order, OrderStatus.Filled);
		uint256 balanceBefore = IERC20(order.tokenOut).balanceOf(order.owner);

		IERC20(order.tokenIn).safeTransferFrom(order.owner, address(this), order.amountIn);
		IERC20(order.tokenIn).forceApprove(manager, order.amountIn);
		IUniswapV3Manager(manager).swapExactInput(IUniswapV3Manager.SwapExactInputParams({
			path: path,
			recipient: order.owner,
			amountIn: order.amountIn,
			minAmountOut: order.minAmountOut
		}));

		amountOut = IERC20(order.tokenOut).balanceOf(order.owner) - balanceBefore;
		if (amountOut < order.minAmountOut) revert TooLittleReceived(amountOut);
		order.amountOut = amountOut;

		emit FillOrder(orderId, order.owner, amountOut);
	}

	/// Closes an order, which only its owner may do before it has expired.
	function cancelOrder(uint256 orderId) external
	{
		_requireOpen(orderId);
		Order storage order = orders[orderId];
		bool hasExpired = block.timestamp > order.expiry;
		if (msg.sender != order.owner && !hasExpired) revert NotAuthorized();

		_closeOrder(order, hasExpired ? OrderStatus.Expired : OrderStatus.Cancelled);

		emit CancelOrder(orderId, order.owner);
	}

	/// Takes an order off the list of waiting orders, where the last one moves into its place, and remembers why.
	function _closeOrder(Order storage order, OrderStatus status) private
	{
		uint256 place = openPlaces[order.id];
		uint256 lastOrderId = openOrderIds[openOrderIds.length - 1];

		openOrderIds[place] = lastOrderId;
		openPlaces[lastOrderId] = place;
		openOrderIds.pop();
		order.status = status;
	}

	/// Marks the order book as busy and rejects orders that somebody tries to fill while it already is.
	function _enter() private
	{
		if (entered) revert OrderBookLocked();
		entered = true;
	}

	/// Returns the orders with the given numbers.
	function _getOrders(uint256[] memory orderIds) private view returns (Order[] memory selection)
	{
		selection = new Order[](orderIds.length);
		for (uint256 i = 0; i < orderIds.length; ++i) {
			selection[i] = orders[orderIds[i]];
		}
	}

	/// Rejects orders that do not exist or have been closed.
	function _requireOpen(uint256 orderId) private view
	{
		if (orderId >= orders.length || orders[orderId].status != OrderStatus.Open) revert OrderNotOpen();
	}
}
