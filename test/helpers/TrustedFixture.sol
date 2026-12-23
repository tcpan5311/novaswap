// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IPoolInitializer} from "../../contracts/interfaces/base/IPoolInitializer.sol";
import {IUniswapV3LimitOrders} from "../../contracts/interfaces/IUniswapV3LimitOrders.sol";
import {IUniswapV3Manager} from "../../contracts/interfaces/IUniswapV3Manager.sol";
import {IUniswapV3NFTManager} from "../../contracts/interfaces/IUniswapV3NFTManager.sol";
import {DemoToken} from "../../contracts/tokens/DemoToken.sol";
import {ProtocolFixture} from "./ProtocolFixture.sol";

abstract contract TrustedFixture is ProtocolFixture {
	uint256 internal constant FUNDS = 1_000_000 ether;
	int24 private constant LOWEST_TICK = -887220;
	int24 private constant HIGHEST_TICK = 887220;

	DemoToken internal token0;
	DemoToken internal token1;

	/// Deploys two tokens that trust the contracts of the protocol, just as the deployment of the application does.
	function setUp() public virtual override
	{
		super.setUp();

		address[] memory trustedSpenders = new address[](3);
		(trustedSpenders[0], trustedSpenders[1], trustedSpenders[2]) = (address(manager), address(nftManager), address(limitOrders));
		DemoToken first = new DemoToken("Ether", "ETH", 18, trustedSpenders);
		DemoToken second = new DemoToken("USD Coin", "USDC", 18, trustedSpenders);
		(token0, token1) = address(first) < address(second) ? (first, second) : (second, first);
	}

	/// Creates a user who holds both tokens and has approved nothing.
	function _createHolder(string memory name) internal returns (address user)
	{
		user = makeAddr(name);
		token0.mint(user, FUNDS);
		token1.mint(user, FUNDS);
	}

	/// Returns the calls that create the pool of both tokens at a price of one and make the first deposit.
	function _creationCalls(address recipient, uint256 amount) internal view returns (bytes[] memory calls)
	{
		calls = new bytes[](2);
		calls[0] = abi.encodeCall(nftManager.createAndInitializePoolIfNecessary, (IPoolInitializer.CreatePoolParams({
			tokenA: address(token0),
			tokenB: address(token1),
			fee: FEE,
			sqrtPriceX96: _sqrtPrice(1),
			observationCardinalityNext: 64
		})));
		calls[1] = abi.encodeCall(nftManager.mint, (_mintParams(recipient, amount)));
	}

	/// Returns a deposit of both tokens over the full range.
	function _mintParams(address recipient, uint256 amount) internal view returns (IUniswapV3NFTManager.MintParams memory)
	{
		return IUniswapV3NFTManager.MintParams({
			recipient: recipient,
			tokenA: address(token0),
			tokenB: address(token1),
			fee: FEE,
			lowerTick: LOWEST_TICK,
			upperTick: HIGHEST_TICK,
			amount0Desired: amount,
			amount1Desired: amount,
			amount0Min: 0,
			amount1Min: 0
		});
	}

	/// Returns a sale of the first token for the second one.
	function _saleParams(address recipient, uint256 amount) internal view returns (IUniswapV3Manager.SwapExactInputParams memory)
	{
		return IUniswapV3Manager.SwapExactInputParams({
			path: abi.encodePacked(token0, FEE, token1),
			recipient: recipient,
			amountIn: amount,
			minAmountOut: 0
		});
	}

	/// Returns an order that sells the first token for the second one within one day.
	function _orderParams(uint256 amount, uint256 minAmountOut) internal view returns (IUniswapV3LimitOrders.PlaceOrderParams memory)
	{
		return IUniswapV3LimitOrders.PlaceOrderParams({
			tokenIn: address(token0),
			tokenOut: address(token1),
			amountIn: amount,
			minAmountOut: minAmountOut,
			expiry: uint64(block.timestamp + 1 days)
		});
	}
}
