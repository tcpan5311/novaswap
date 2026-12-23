// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {UniswapV3Pool} from "../../contracts/core/UniswapV3Pool.sol";
import {IUniswapV3LimitOrders} from "../../contracts/interfaces/IUniswapV3LimitOrders.sol";
import {IUniswapV3NFTManager} from "../../contracts/interfaces/IUniswapV3NFTManager.sol";
import {TrustedFixture} from "../helpers/TrustedFixture.sol";

contract SingleTransactionsTest is TrustedFixture {
	uint256 private constant LARGEST_TRANSACTION = 1 << 24;

	address private user;

	/// Creates a user who holds both tokens and has approved nothing.
	function setUp() public override
	{
		super.setUp();

		user = _createHolder("user");
	}

	/// Creates a pool and its first position with one transaction.
	function testCreatePool() public
	{
		_createPoolAsUser();

		UniswapV3Pool pool = UniswapV3Pool(factory.pools(address(token0), address(token1), FEE));
		assertGt(pool.liquidity(), 0);
		assertEq(nftManager.getPositionsOf(user, 0, 10).length, 1);
	}

	/// Adds to a position with one transaction.
	function testAddLiquidity() public
	{
		_createPoolAsUser();

		vm.prank(user);
		(uint128 added, uint256 amount0, uint256 amount1) = nftManager.addLiquidity(IUniswapV3NFTManager.AddLiquidityParams({
			tokenId: 0,
			amount0Desired: 500 ether,
			amount1Desired: 500 ether,
			amount0Min: 499 ether,
			amount1Min: 499 ether
		}));

		assertGt(added, 0);
		assertApproxEqAbs(amount0, 500 ether, 1);
		assertApproxEqAbs(amount1, 500 ether, 1);
	}

	/// Swaps with one transaction, also when the swap consists of several parts.
	function testSwap() public
	{
		_createPoolAsUser();
		uint256 balance = token0.balanceOf(user);

		bytes[] memory calls = new bytes[](2);
		calls[0] = abi.encodeCall(manager.swapExactInput, (_saleParams(user, 6 ether)));
		calls[1] = abi.encodeCall(manager.swapExactInput, (_saleParams(user, 4 ether)));
		vm.prank(user);
		manager.multicall(block.timestamp, calls);

		assertEq(balance - token0.balanceOf(user), 10 ether);
	}

	/// Collects the fees of a position with one transaction.
	function testCollectFees() public
	{
		_createPoolAsUser();
		vm.prank(user);
		manager.swapExactInput(_saleParams(user, 100 ether));
		uint256 balance = token0.balanceOf(user);

		vm.prank(user);
		nftManager.multicall(block.timestamp, _withdrawalCalls(0));

		assertApproxEqAbs(token0.balanceOf(user) - balance, 0.3 ether, 1);
	}

	/// Withdraws a whole position with one transaction.
	function testRemoveLiquidity() public
	{
		_createPoolAsUser();
		(uint128 liquidity, , , , ) = nftManager.shares(0);

		vm.prank(user);
		nftManager.multicall(block.timestamp, _withdrawalCalls(liquidity));

		assertApproxEqAbs(token0.balanceOf(user), FUNDS, 2);
		assertApproxEqAbs(token1.balanceOf(user), FUNDS, 2);
	}

	/// Places several orders with one transaction, takes them back with another one, and has one of them filled without doing anything.
	function testLimitOrders() public
	{
		_createPoolAsUser();

		bytes[] memory calls = new bytes[](3);
		calls[0] = abi.encodeCall(limitOrders.placeOrder, (_orderParams(1 ether, 0.9 ether)));
		calls[1] = abi.encodeCall(limitOrders.placeOrder, (_orderParams(1 ether, 2 ether)));
		calls[2] = abi.encodeCall(limitOrders.placeOrder, (_orderParams(1 ether, 3 ether)));
		vm.prank(user);
		limitOrders.multicall(block.timestamp, calls);
		assertEq(limitOrders.getOpenOrderCount(), 3);

		limitOrders.fillOrder(0, abi.encodePacked(token0, FEE, token1));

		calls = new bytes[](2);
		calls[0] = abi.encodeCall(limitOrders.cancelOrder, (1));
		calls[1] = abi.encodeCall(limitOrders.cancelOrder, (2));
		vm.prank(user);
		limitOrders.multicall(block.timestamp, calls);

		IUniswapV3LimitOrders.Order[] memory orders = limitOrders.getOrdersOf(user);
		assertEq(uint256(orders[0].status), uint256(IUniswapV3LimitOrders.OrderStatus.Filled));
		assertEq(uint256(orders[1].status), uint256(IUniswapV3LimitOrders.OrderStatus.Cancelled));
		assertEq(uint256(orders[2].status), uint256(IUniswapV3LimitOrders.OrderStatus.Cancelled));
		assertEq(limitOrders.getOpenOrderCount(), 0);
	}

	/// Keeps the creation of a pool below the largest transaction that Ethereum accepts.
	function testCreationFitsIntoATransaction() public
	{
		bytes[] memory calls = _creationCalls(user, 1_000 ether);

		vm.prank(user);
		uint256 gasBefore = gasleft();
		nftManager.multicall(block.timestamp, calls);

		assertLt(gasBefore - gasleft(), LARGEST_TRANSACTION);
	}

	/// Creates the pool of both tokens with a first position of the user.
	function _createPoolAsUser() private
	{
		bytes[] memory calls = _creationCalls(user, 1_000 ether);

		vm.prank(user);
		nftManager.multicall(block.timestamp, calls);
	}

	/// Returns the calls that take liquidity out of the first position and pay out all that it is owed.
	function _withdrawalCalls(uint128 liquidity) private view returns (bytes[] memory calls)
	{
		calls = new bytes[](2);
		calls[0] = abi.encodeCall(nftManager.removeLiquidity, (IUniswapV3NFTManager.RemoveLiquidityParams({
			tokenId: 0,
			liquidity: liquidity,
			amount0Min: 0,
			amount1Min: 0
		})));
		calls[1] = abi.encodeCall(nftManager.collect, (IUniswapV3NFTManager.CollectParams({
			tokenId: 0,
			amount0: type(uint128).max,
			amount1: type(uint128).max
		})));
	}
}
