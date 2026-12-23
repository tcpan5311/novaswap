// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

import {IMulticall} from "./base/IMulticall.sol";
import {ISelfPermit} from "./base/ISelfPermit.sol";

interface IUniswapV3LimitOrders is IMulticall, ISelfPermit {
	enum OrderStatus {
		Open,
		Filled,
		Cancelled,
		Expired
	}

	struct Order {
		uint256 id;
		address owner;
		uint64 expiry;
		OrderStatus status;
		address tokenIn;
		address tokenOut;
		uint256 amountIn;
		uint256 minAmountOut;
		uint256 amountOut;
	}

	struct PlaceOrderParams {
		address tokenIn;
		address tokenOut;
		uint256 amountIn;
		uint256 minAmountOut;
		uint64 expiry;
	}

	error InvalidOrder();
	error NotAuthorized();
	error OrderBookLocked();
	error OrderExpired();
	error OrderNotOpen();
	error TooLittleReceived(uint256 amountOut);
	error WrongPath();

	event PlaceOrder(
		uint256 indexed orderId,
		address indexed owner,
		address tokenIn,
		address tokenOut,
		uint256 amountIn,
		uint256 minAmountOut,
		uint64 expiry
	);

	event FillOrder(uint256 indexed orderId, address indexed owner, uint256 amountOut);

	event CancelOrder(uint256 indexed orderId, address indexed owner);

	/// Returns the manager through which orders are filled.
	function manager() external view returns (address);

	/// Returns the number of orders that wait to be filled, including expired ones that nobody has closed yet.
	function getOpenOrderCount() external view returns (uint256);

	/// Returns the waiting orders in a section of their list, which ends before the second number.
	function getOpenOrders(uint256 start, uint256 end) external view returns (Order[] memory);

	/// Returns every order that an account has placed, from the oldest to the latest.
	function getOrdersOf(address owner) external view returns (Order[] memory);

	/// Stores an order of the caller, who keeps the tokens until the order is filled.
	function placeOrder(PlaceOrderParams calldata params) external returns (uint256 orderId);

	/// Sells the tokens of an order along a path when that yields at least what its owner asks for.
	function fillOrder(uint256 orderId, bytes calldata path) external returns (uint256 amountOut);

	/// Closes an order, which only its owner may do before it has expired.
	function cancelOrder(uint256 orderId) external;
}
