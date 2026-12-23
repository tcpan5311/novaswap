// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {UniswapV3Pool} from "../../../contracts/core/UniswapV3Pool.sol";
import {TickMath} from "../../../contracts/core/libraries/TickMath.sol";
import {IUniswapV3Manager} from "../../../contracts/interfaces/IUniswapV3Manager.sol";
import {IUniswapV3Quoter} from "../../../contracts/interfaces/IUniswapV3Quoter.sol";
import {ERC20Mintable} from "../../helpers/ERC20Mintable.sol";
import {RouteFixture} from "../../helpers/RouteFixture.sol";

contract UniswapV3QuoterTest is RouteFixture {
	struct Quote {
		uint256 amount;
		uint160 sqrtPriceX96After;
		int24 tickAfter;
	}

	/// Predicts the output, the price and the tick of a sale through one pool, in both directions.
	function testQuoteExactInputSingle() public
	{
		_checkSale(weth, usdc, 0);
		_checkSale(usdc, weth, 0);
	}

	/// Predicts the cost, the price and the tick of a purchase through one pool, in both directions.
	function testQuoteExactOutputSingle() public
	{
		_checkPurchase(weth, usdc, 0);
		_checkPurchase(usdc, weth, 0);
	}

	/// Stops a simulated swap at the price limit, just like the real one.
	function testQuotesRespectPriceLimits() public
	{
		assertEq(_checkSale(weth, usdc, _sqrtPrice(4999)), _sqrtPrice(4999));
		assertEq(_checkPurchase(usdc, weth, _sqrtPrice(5001)), _sqrtPrice(5001));
	}

	/// Refuses to quote a purchase that a pool can only deliver in part, unless a price limit asks for just that.
	function testPurchaseQuotesCoverTheFullAmount() public
	{
		int24 tick = 880000;
		UniswapV3Pool thinPool = UniswapV3Pool(factory.createPool(address(weth), address(uni), 100));
		thinPool.initialize(TickMath.getSqrtRatioAtTick(tick));
		uni.mint(provider, 1e37);
		_provide(weth, uni, 100, tick - 1, TickMath.MAX_TICK, 1 ether, 1e37);
		bytes memory reason = abi.encodeWithSelector(IUniswapV3Quoter.TooLittleReceived.selector, 357);

		vm.expectRevert(reason);
		this.quotePurchase(uni, weth, 100, 1 ether, 0);

		vm.expectRevert(reason);
		quoter.quoteExactOutput(abi.encodePacked(uni, uint24(100), weth), 1 ether);

		this.quotePurchase(uni, weth, 100, 1 ether, TickMath.MAX_SQRT_RATIO - 1);
	}

	/// Lists the result of every pool on the route of a sale, each one feeding the next.
	function testQuoteExactInputListsEveryPool() public
	{
		Quote memory first = _quoteSale(uni, weth, FEE, 3 ether, 0);
		Quote memory second = _quoteSale(weth, usdc, FEE, first.amount, 0);
		Quote memory third = _quoteSale(usdc, dai, STABLE_FEE, second.amount, 0);

		(uint256 amountOut, uint160[] memory prices, int24[] memory ticks, uint256[] memory amounts) =
			quoter.quoteExactInput(_threePools(false).path, 3 ether);

		assertEq(amountOut, third.amount);
		_assertList([first, second, third], prices, ticks, amounts);
	}

	/// Answers several quotes at once, where one that fails is left empty and does not disturb the others.
	function testTryMulticallKeepsFailedQuotesEmpty() public
	{
		(uint256 amountOut, , , ) = quoter.quoteExactInput(_onePool(weth, usdc, FEE).path, 1 ether);
		(uint256 amountIn, , , ) = quoter.quoteExactOutput(_threePools(false).path, 1_500 ether);

		bytes[] memory calls = new bytes[](4);
		calls[0] = abi.encodeCall(quoter.quoteExactInput, (_onePool(weth, usdc, FEE).path, 1 ether));
		calls[1] = abi.encodeCall(quoter.quoteExactInput, (_onePool(weth, usdc, 100).path, 1 ether));
		calls[2] = abi.encodeCall(quoter.quoteExactInput, (_onePool(weth, usdc, FEE).path, 1_000_000 ether));
		calls[3] = abi.encodeCall(quoter.quoteExactOutput, (_threePools(false).path, 1_500 ether));
		bytes[] memory results = quoter.tryMulticall(calls);

		(uint256 firstAmount, , , ) = abi.decode(results[0], (uint256, uint160[], int24[], uint256[]));
		(uint256 lastAmount, , , ) = abi.decode(results[3], (uint256, uint160[], int24[], uint256[]));
		assertEq(firstAmount, amountOut);
		assertEq(results[1].length, 0);
		assertEq(results[2].length, 0);
		assertEq(lastAmount, amountIn);
	}

	/// Lists the cost in every pool on the route of a purchase, in the order of the path.
	function testQuoteExactOutputListsEveryPool() public
	{
		Quote memory third = _quotePurchase(usdc, dai, STABLE_FEE, 1_500 ether, 0);
		Quote memory second = _quotePurchase(weth, usdc, FEE, third.amount, 0);
		Quote memory first = _quotePurchase(uni, weth, FEE, second.amount, 0);

		(uint256 amountIn, uint160[] memory prices, int24[] memory ticks, uint256[] memory amounts) =
			quoter.quoteExactOutput(_threePools(false).path, 1_500 ether);

		assertEq(amountIn, first.amount);
		_assertList([first, second, third], prices, ticks, amounts);
	}

	/// Leaves the price, the liquidity and the balances of the pool as they were.
	function testQuotesChangeNothing() public
	{
		UniswapV3Pool pool = UniswapV3Pool(factory.getPoolAddress(address(weth), address(usdc), FEE));
		(uint160 priceBefore, , , , ) = pool.slot0();
		uint256 wethBefore = weth.balanceOf(address(pool));
		uint256 usdcBefore = usdc.balanceOf(address(pool));

		quoter.quoteExactInput(_twoPools(false).path, 3 ether);
		quoter.quoteExactOutput(_twoPools(true).path, 1 ether);

		(uint160 priceAfter, , , , ) = pool.slot0();
		assertEq(priceAfter, priceBefore);
		assertEq(weth.balanceOf(address(pool)), wethBefore);
		assertEq(usdc.balanceOf(address(pool)), usdcBefore);
		assertEq(pool.feeGrowthGlobal0X128(), 0);
		assertEq(pool.feeGrowthGlobal1X128(), 0);
	}

	/// Returns zero and the current price when nothing is swapped.
	function testQuoteOfNothing() public
	{
		Quote memory sale = _quoteSale(weth, usdc, FEE, 0, 0);
		Quote memory purchase = _quotePurchase(weth, usdc, FEE, 0, 0);

		assertEq(sale.amount, 0);
		assertEq(sale.sqrtPriceX96After, _sqrtPrice(5000));
		assertEq(sale.tickAfter, 85176);
		assertEq(purchase.amount, 0);
		assertEq(purchase.sqrtPriceX96After, _sqrtPrice(5000));
	}

	/// Returns zero for a single unit of either token, which only covers the fee.
	function testQuoteTheSmallestAmount() public
	{
		assertEq(_quoteSale(weth, usdc, FEE, 1, 0).amount, 0);
		assertEq(_quoteSale(usdc, weth, FEE, 1, 0).amount, 0);
	}

	/// Fails for swaps that the pools cannot fill, for missing pools and for incomplete paths.
	function testQuotesRejectImpossibleSwaps() public
	{
		vm.expectRevert(bytes(""));
		this.quoteSale(weth, usdc, FEE, 1_000 ether);

		vm.expectRevert(bytes(""));
		this.quoteSale(weth, dai, FEE, 1 ether);

		vm.expectRevert();
		quoter.quoteExactInput(abi.encodePacked(weth, FEE), 1 ether);

		vm.expectRevert();
		quoter.quoteExactOutput(abi.encodePacked(weth, FEE), 1 ether);
	}

	/// Quotes a sale in a separate call, so that a test can expect it to fail.
	function quoteSale(ERC20Mintable tokenIn, ERC20Mintable tokenOut, uint24 fee, uint256 amountIn) external
	{
		_quoteSale(tokenIn, tokenOut, fee, amountIn, 0);
	}

	/// Quotes a purchase in a separate call, so that a test can expect it to fail.
	function quotePurchase(ERC20Mintable tokenIn, ERC20Mintable tokenOut, uint24 fee, uint256 amountOut, uint160 limit) external
	{
		_quotePurchase(tokenIn, tokenOut, fee, amountOut, limit);
	}

	/// Compares the quote for selling 2 tokens with the sale itself and returns the price after it.
	function _checkSale(ERC20Mintable tokenIn, ERC20Mintable tokenOut, uint160 limit) private returns (uint160)
	{
		Quote memory quote = _quoteSale(tokenIn, tokenOut, FEE, 2 ether, limit);

		vm.prank(trader);
		uint256 amountOut = manager.swapExactInputSingle(IUniswapV3Manager.SwapExactInputSingleParams({
			tokenIn: address(tokenIn),
			tokenOut: address(tokenOut),
			fee: FEE,
			amountIn: 2 ether,
			sqrtPriceLimitX96: limit
		}));

		assertGt(amountOut, 0);
		_assertQuote(quote, amountOut);
		return quote.sqrtPriceX96After;
	}

	/// Compares the quote for buying 3 tokens with the purchase itself and returns the price after it.
	function _checkPurchase(ERC20Mintable tokenIn, ERC20Mintable tokenOut, uint160 limit) private returns (uint160)
	{
		Quote memory quote = _quotePurchase(tokenIn, tokenOut, FEE, 3 ether, limit);

		vm.prank(trader);
		uint256 amountIn = manager.swapExactOutputSingle(IUniswapV3Manager.SwapExactOutputSingleParams({
			tokenIn: address(tokenIn),
			tokenOut: address(tokenOut),
			fee: FEE,
			amountOut: 3 ether,
			amountInMaximum: type(uint256).max,
			sqrtPriceLimitX96: limit
		}));

		assertGt(amountIn, 0);
		_assertQuote(quote, amountIn);
		return quote.sqrtPriceX96After;
	}

	/// Asks the quoter for the result of selling through one pool.
	function _quoteSale(
		ERC20Mintable tokenIn,
		ERC20Mintable tokenOut,
		uint24 fee,
		uint256 amountIn,
		uint160 limit
	) private returns (Quote memory quote)
	{
		(quote.amount, quote.sqrtPriceX96After, quote.tickAfter) = quoter.quoteExactInputSingle(
			IUniswapV3Quoter.QuoteExactInputSingleParams({
				tokenIn: address(tokenIn),
				tokenOut: address(tokenOut),
				fee: fee,
				amountIn: amountIn,
				sqrtPriceLimitX96: limit
			})
		);
	}

	/// Asks the quoter for the result of buying through one pool.
	function _quotePurchase(
		ERC20Mintable tokenIn,
		ERC20Mintable tokenOut,
		uint24 fee,
		uint256 amountOut,
		uint160 limit
	) private returns (Quote memory quote)
	{
		(quote.amount, quote.sqrtPriceX96After, quote.tickAfter) = quoter.quoteExactOutputSingle(
			IUniswapV3Quoter.QuoteExactOutputSingleParams({
				tokenIn: address(tokenIn),
				tokenOut: address(tokenOut),
				fee: fee,
				amountOut: amountOut,
				sqrtPriceLimitX96: limit
			})
		);
	}

	/// Checks a quote against the swapped amount and the pool after the swap.
	function _assertQuote(Quote memory quote, uint256 amount) private view
	{
		UniswapV3Pool pool = UniswapV3Pool(factory.getPoolAddress(address(weth), address(usdc), FEE));
		(uint160 sqrtPriceX96, int24 tick, , , ) = pool.slot0();

		assertEq(quote.amount, amount);
		assertEq(quote.sqrtPriceX96After, sqrtPriceX96);
		assertEq(quote.tickAfter, tick);
	}

	/// Checks the lists of a route quote against the quotes of its pools.
	function _assertList(
		Quote[3] memory expected,
		uint160[] memory prices,
		int24[] memory ticks,
		uint256[] memory amounts
	) private pure
	{
		assertEq(prices.length, 3);
		assertEq(ticks.length, 3);
		assertEq(amounts.length, 3);

		for (uint256 i = 0; i < expected.length; ++i) {
			assertEq(amounts[i], expected[i].amount);
			assertEq(prices[i], expected[i].sqrtPriceX96After);
			assertEq(ticks[i], expected[i].tickAfter);
		}
	}
}
