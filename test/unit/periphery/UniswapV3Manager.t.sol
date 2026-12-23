// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";

import {UniswapV3Pool} from "../../../contracts/core/UniswapV3Pool.sol";
import {TickMath} from "../../../contracts/core/libraries/TickMath.sol";
import {ILiquidityManagement} from "../../../contracts/interfaces/base/ILiquidityManagement.sol";
import {IUniswapV3Manager} from "../../../contracts/interfaces/IUniswapV3Manager.sol";
import {IUniswapV3Pool} from "../../../contracts/interfaces/IUniswapV3Pool.sol";
import {ERC20Mintable} from "../../helpers/ERC20Mintable.sol";
import {ProtocolFixture} from "../../helpers/ProtocolFixture.sol";

contract UniswapV3ManagerTest is ProtocolFixture {
	uint256 private constant FUNDS = 1_000_000 ether;

	UniswapV3Pool private pool;
	address private provider;
	address private trader;

	/// Creates an empty WETH and USDC pool at a price of 5000, a liquidity provider and a trader.
	function setUp() public override
	{
		super.setUp();

		pool = _createPool(weth, usdc, FEE, 5000);
		provider = _createUser("provider");
		trader = _createUser("trader");
	}

	/// Opens a position that belongs to the caller and takes exactly the tokens that it needs.
	function testMintOpensAPositionOfTheCaller() public
	{
		(uint256 amount0, uint256 amount1) = _mint(_mintParams());

		assertEq(amount0, 0.987078348444137445 ether);
		assertEq(amount1, 5000 ether);
		assertEq(weth.balanceOf(provider), FUNDS - amount0);
		assertEq(usdc.balanceOf(provider), FUNDS - amount1);
		assertEq(weth.balanceOf(address(pool)), amount0);
		assertEq(usdc.balanceOf(address(pool)), amount1);

		(uint128 liquidity, , , uint128 owed0, uint128 owed1) = manager.getPosition(_positionParams(FEE));
		assertEq(liquidity, pool.liquidity());
		assertEq(liquidity, _positionLiquidity(pool, provider, TICK_4545, TICK_5500));
		assertEq(owed0, 0);
		assertEq(owed1, 0);
	}

	/// Accepts the two tokens in any order, with the amounts always in the order of the pool.
	function testMintAcceptsBothTokenOrders() public
	{
		IUniswapV3Manager.MintParams memory params = _mintParams();
		(params.tokenA, params.tokenB) = (params.tokenB, params.tokenA);

		(uint256 amount0, uint256 amount1) = _mint(params);

		assertEq(amount0, 0.987078348444137445 ether);
		assertEq(amount1, 5000 ether);
	}

	/// Deposits into the pool of the requested fee and finds the position there.
	function testMintUsesThePoolOfTheFee() public
	{
		UniswapV3Pool cheapPool = _createPool(weth, usdc, 500, 5000);
		IUniswapV3Manager.MintParams memory params = _mintParams();
		params.fee = 500;
		_mint(params);

		(uint128 liquidity, , , , ) = manager.getPosition(_positionParams(500));
		(uint128 elsewhere, , , , ) = manager.getPosition(_positionParams(FEE));
		assertGt(liquidity, 0);
		assertEq(liquidity, cheapPool.liquidity());
		assertEq(elsewhere, 0);
	}

	/// Uses only token1 when the price sits exactly at the upper end of the range.
	function testMintAtTheUpperEdgeOfTheRange() public
	{
		UniswapV3Pool edgePool = UniswapV3Pool(factory.createPool(address(weth), address(uni), FEE));
		edgePool.initialize(TickMath.getSqrtRatioAtTick(600));
		IUniswapV3Manager.MintParams memory params = _mintParams();
		(params.tokenB, params.lowerTick, params.upperTick) = (address(uni), 0, 600);

		(uint256 amount0, uint256 amount1) = _mint(params);

		assertEq(amount0, 0);
		assertApproxEqAbs(amount1, 5000 ether, 100);
	}

	/// Cancels a deposit that would use less than either minimum amount.
	function testMintRejectsSlippage() public
	{
		bytes memory reason = abi.encodeWithSelector(
			ILiquidityManagement.SlippageCheckFailed.selector,
			0.987078348444137445 ether,
			5000 ether
		);

		IUniswapV3Manager.MintParams memory params = _mintParams();
		params.amount0Min = 0.987078348444137446 ether;
		vm.expectRevert(reason);
		_mint(params);

		params = _mintParams();
		params.amount1Min = 5000 ether + 1;
		vm.expectRevert(reason);
		_mint(params);

		params = _mintParams();
		(params.amount0Min, params.amount1Min) = (0.987078348444137445 ether, 5000 ether);
		_mint(params);
	}

	/// Passes on the reason when a range is invalid or the caller cannot pay.
	function testMintPassesOnFailures() public
	{
		IUniswapV3Manager.MintParams memory params = _mintParams();
		(params.lowerTick, params.upperTick) = (params.upperTick, params.lowerTick);
		vm.expectRevert(IUniswapV3Pool.InvalidTickRange.selector);
		_mint(params);

		params.upperTick = TickMath.MAX_TICK + 1;
		vm.expectRevert(bytes("T"));
		_mint(params);

		params = _mintParams();
		params.amount1Desired = 0;
		vm.expectRevert(IUniswapV3Pool.ZeroLiquidity.selector);
		_mint(params);

		params.amount1Desired = 5000 ether;
		vm.prank(provider);
		usdc.approve(address(manager), 5000 ether - 1);
		vm.expectRevert(_insufficientAllowance(5000 ether - 1, 5000 ether));
		_mint(params);
	}

	/// Sells exact amounts through one pool in both directions.
	function testSwapExactInputSingle() public
	{
		_mint(_mintParams());
		uint256 snapshot = vm.snapshotState();

		assertEq(_sell(weth, usdc, 0.01337 ether, 0), 66.608848079558229697 ether);
		_assertTraderBalances(-0.01337 ether, 66.608848079558229697 ether);

		vm.revertToState(snapshot);
		assertEq(_sell(usdc, weth, 42 ether, 0), 0.008371593947078467 ether);
		_assertTraderBalances(0.008371593947078467 ether, -42 ether);
	}

	/// Accepts a single unit of either token, even though it only covers the fee.
	function testSwapTheSmallestAmount() public
	{
		_mint(_mintParams());

		assertEq(_sell(weth, usdc, 1, 0), 0);
		assertEq(_sell(usdc, weth, 1, 0), 0);
		_assertTraderBalances(-1, -1);
	}

	/// Sells only as much as a price limit allows and leaves the rest with the trader.
	function testSwapExactInputSingleStopsAtThePriceLimit() public
	{
		_mint(_mintParams());

		assertEq(_sell(usdc, weth, 42 ether, _sqrtPrice(5003)), 0.006557492291469845 ether);
		_assertTraderBalances(0.006557492291469845 ether, -32.895984173313069971 ether);
	}

	/// Buys exact amounts through one pool in both directions.
	function testSwapExactOutputSingle() public
	{
		_mint(_mintParams());
		uint256 snapshot = vm.snapshotState();

		assertEq(_buy(weth, usdc, 100 ether, type(uint256).max), 0.020078543823289708 ether);
		_assertTraderBalances(-0.020078543823289708 ether, 100 ether);

		vm.revertToState(snapshot);
		assertEq(_buy(usdc, weth, 0.1 ether, type(uint256).max), 503.808359599840999612 ether);
		_assertTraderBalances(0.1 ether, -503.808359599840999612 ether);
	}

	/// Cancels a purchase that costs more than the maximum, through one pool and along a path.
	function testExactOutputRejectsTooHighCosts() public
	{
		_mint(_mintParams());
		bytes memory reason = abi.encodeWithSelector(
			IUniswapV3Manager.TooMuchRequested.selector,
			0.020078543823289708 ether,
			0.020078543823289707 ether
		);

		vm.expectRevert(reason);
		_buy(weth, usdc, 100 ether, 0.020078543823289707 ether);

		vm.expectRevert(reason);
		_buyAlongPath(abi.encodePacked(weth, FEE, usdc), 100 ether, 0.020078543823289707 ether, trader);

		assertEq(_buy(weth, usdc, 100 ether, 0.020078543823289708 ether), 0.020078543823289708 ether);
	}

	/// Cancels a purchase when the pool delivers less than was ordered.
	function testExactOutputRejectsPartialDelivery() public
	{
		bytes memory result = abi.encode(int256(1 ether), -int256(3 ether));
		vm.mockCall(address(pool), abi.encodeWithSelector(IUniswapV3Pool.swap.selector), result);

		assertEq(_buy(weth, usdc, 3 ether, type(uint256).max), 1 ether);

		vm.expectRevert(abi.encodeWithSelector(IUniswapV3Manager.TooLittleReceived.selector, 3 ether));
		_buy(weth, usdc, 3 ether + 1, type(uint256).max);
	}

	/// Cancels a sale along a path that returns less than the minimum.
	function testExactInputRejectsTooLowProceeds() public
	{
		_mint(_mintParams());
		bytes memory path = abi.encodePacked(weth, FEE, usdc);

		vm.expectRevert(abi.encodeWithSelector(IUniswapV3Manager.TooLittleReceived.selector, 66.608848079558229697 ether));
		_sellAlongPath(path, 0.01337 ether, 66.608848079558229698 ether, trader);

		assertEq(_sellAlongPath(path, 0.01337 ether, 66.608848079558229697 ether, trader), 66.608848079558229697 ether);
	}

	/// Sends the output of a path to the recipient and charges the caller.
	function testPathSwapsPayTheRecipient() public
	{
		_mint(_mintParams());
		address recipient = makeAddr("recipient");

		_sellAlongPath(abi.encodePacked(weth, FEE, usdc), 0.01337 ether, 0, recipient);
		assertEq(usdc.balanceOf(recipient), 66.608848079558229697 ether);
		_assertTraderBalances(-0.01337 ether, 0);

		uint256 amountIn = _buyAlongPath(abi.encodePacked(usdc, FEE, weth), 0.1 ether, type(uint256).max, recipient);
		assertEq(weth.balanceOf(recipient), 0.1 ether);
		_assertTraderBalances(-0.01337 ether, -int256(amountIn));
	}

	/// Refuses to swap nothing, through every swap function.
	function testSwapsRejectZeroAmounts() public
	{
		_mint(_mintParams());
		bytes memory path = abi.encodePacked(weth, FEE, usdc);

		vm.expectRevert(bytes("No payment required"));
		_sell(weth, usdc, 0, 0);

		vm.expectRevert(bytes("No payment required"));
		_buy(weth, usdc, 0, type(uint256).max);

		vm.expectRevert(bytes("No payment required"));
		_sellAlongPath(path, 0, 0, trader);

		vm.expectRevert(bytes("No payment required"));
		_buyAlongPath(path, 0, type(uint256).max, trader);
	}

	/// Refuses amounts that do not fit in a signed number instead of reading them as negative.
	function testSwapsRejectOversizedAmounts() public
	{
		_mint(_mintParams());
		uint256 amount = uint256(type(int256).max) + 1;

		vm.expectRevert(abi.encodeWithSelector(SafeCast.SafeCastOverflowedUintToInt.selector, amount));
		_sell(weth, usdc, amount, 0);

		vm.expectRevert(abi.encodeWithSelector(SafeCast.SafeCastOverflowedUintToInt.selector, amount));
		_buy(weth, usdc, amount, type(uint256).max);
	}

	/// Passes on the reason when a pool is missing or too small, or when the trader cannot pay.
	function testSwapsPassOnFailures() public
	{
		_mint(_mintParams());

		vm.expectRevert(bytes(""));
		_sell(weth, uni, 1 ether, 0);

		vm.expectRevert(IUniswapV3Pool.NotEnoughLiquidity.selector);
		_sell(weth, usdc, 1.1 ether, 0);

		vm.prank(trader);
		weth.approve(address(manager), 0.01 ether);
		vm.expectRevert(_insufficientAllowance(0.01 ether, 0.01337 ether));
		_sell(weth, usdc, 0.01337 ether, 0);
	}

	/// Returns the address of created and future pools in both token orders.
	function testGetPoolAddress() public
	{
		assertEq(manager.getPoolAddress(address(weth), address(usdc), FEE), address(pool));
		assertEq(manager.getPoolAddress(address(usdc), address(weth), FEE), address(pool));

		address future = manager.getPoolAddress(address(uni), address(usdc), 500);
		assertEq(factory.createPool(address(usdc), address(uni), 500), future);

		vm.expectRevert(bytes(""));
		manager.getPoolAddress(address(weth), address(weth), FEE);
	}

	/// Returns the reason that a token gives when the manager may not spend as much as it needs.
	function _insufficientAllowance(uint256 available, uint256 needed) private view returns (bytes memory)
	{
		return abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, address(manager), available, needed);
	}

	/// Adds liquidity through the manager as the provider.
	function _mint(IUniswapV3Manager.MintParams memory params) private returns (uint256 amount0, uint256 amount1)
	{
		vm.prank(provider);
		return manager.mint(params);
	}

	/// Sells an exact amount through one pool as the trader.
	function _sell(ERC20Mintable tokenIn, ERC20Mintable tokenOut, uint256 amountIn, uint160 limit) private returns (uint256 amountOut)
	{
		vm.prank(trader);
		return manager.swapExactInputSingle(IUniswapV3Manager.SwapExactInputSingleParams({
			tokenIn: address(tokenIn),
			tokenOut: address(tokenOut),
			fee: FEE,
			amountIn: amountIn,
			sqrtPriceLimitX96: limit
		}));
	}

	/// Buys an exact amount through one pool as the trader.
	function _buy(ERC20Mintable tokenIn, ERC20Mintable tokenOut, uint256 amountOut, uint256 maximum) private returns (uint256 amountIn)
	{
		vm.prank(trader);
		return manager.swapExactOutputSingle(IUniswapV3Manager.SwapExactOutputSingleParams({
			tokenIn: address(tokenIn),
			tokenOut: address(tokenOut),
			fee: FEE,
			amountOut: amountOut,
			amountInMaximum: maximum,
			sqrtPriceLimitX96: 0
		}));
	}

	/// Sells an exact amount along a path as the trader.
	function _sellAlongPath(bytes memory path, uint256 amountIn, uint256 minimum, address recipient) private returns (uint256 amountOut)
	{
		vm.prank(trader);
		return manager.swapExactInput(IUniswapV3Manager.SwapExactInputParams({
			path: path,
			recipient: recipient,
			amountIn: amountIn,
			minAmountOut: minimum
		}));
	}

	/// Buys an exact amount along a path as the trader.
	function _buyAlongPath(bytes memory path, uint256 amountOut, uint256 maximum, address recipient) private returns (uint256 amountIn)
	{
		vm.prank(trader);
		return manager.swapExactOutput(IUniswapV3Manager.SwapExactOutputParams({
			path: path,
			recipient: recipient,
			amountOut: amountOut,
			maxAmountIn: maximum
		}));
	}

	/// Checks how far the trader balances moved from where they started and that the manager kept nothing.
	function _assertTraderBalances(int256 wethChange, int256 usdcChange) private view
	{
		assertEq(int256(weth.balanceOf(trader)) - int256(FUNDS), wethChange);
		assertEq(int256(usdc.balanceOf(trader)) - int256(FUNDS), usdcChange);
		assertEq(weth.balanceOf(address(manager)), 0);
		assertEq(usdc.balanceOf(address(manager)), 0);
	}

	/// Returns the settings that describe the deposit of the provider in the pool with the given fee.
	function _positionParams(uint24 fee) private view returns (IUniswapV3Manager.GetPositionParams memory)
	{
		return IUniswapV3Manager.GetPositionParams({
			tokenA: address(usdc),
			tokenB: address(weth),
			fee: fee,
			owner: provider,
			lowerTick: TICK_4545,
			upperTick: TICK_5500
		});
	}

	/// Returns a deposit of up to 1 WETH and 5000 USDC around the current price.
	function _mintParams() private view returns (IUniswapV3Manager.MintParams memory)
	{
		return IUniswapV3Manager.MintParams({
			tokenA: address(weth),
			tokenB: address(usdc),
			fee: FEE,
			lowerTick: TICK_4545,
			upperTick: TICK_5500,
			amount0Desired: 1 ether,
			amount1Desired: 5000 ether,
			amount0Min: 0,
			amount1Min: 0
		});
	}
}
