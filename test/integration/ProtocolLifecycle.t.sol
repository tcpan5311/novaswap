// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {UniswapV3Pool} from "../../contracts/core/UniswapV3Pool.sol";
import {SqrtPriceMath} from "../../contracts/core/libraries/SqrtPriceMath.sol";
import {TickMath} from "../../contracts/core/libraries/TickMath.sol";
import {IUniswapV3Manager} from "../../contracts/interfaces/IUniswapV3Manager.sol";
import {IUniswapV3NFTManager} from "../../contracts/interfaces/IUniswapV3NFTManager.sol";
import {IUniswapV3Pool} from "../../contracts/interfaces/IUniswapV3Pool.sol";
import {ERC20Mintable} from "../helpers/ERC20Mintable.sol";
import {ProtocolFixture} from "../helpers/ProtocolFixture.sol";

contract ProtocolLifecycleTest is ProtocolFixture {
	uint256 private constant FUNDS = 1_000_000 ether;
	int24 private constant TICK_7 = 19440;
	int24 private constant TICK_13 = 25680;

	UniswapV3Pool private usdcPool;
	UniswapV3Pool private uniPool;
	address private alice;
	address private bob;
	address private trader;
	uint256 private aliceToken;
	uint256 private bobToken;
	uint160 private firstPriceImpact;

	/// Creates the two liquidity providers and the trader of the scenario.
	function setUp() public override
	{
		super.setUp();

		alice = _createUser("alice");
		bob = _createUser("bob");
		trader = _createUser("trader");
	}

	/// Step 1: a user creates pools and provides their first liquidity.
	function testStep1CreatePoolsWithInitialLiquidity() public
	{
		_runSteps(1);
	}

	/// Step 2: the user mints a liquidity position as a token.
	function testStep2MintPosition() public
	{
		_runSteps(2);
	}

	/// Step 3: a trader swaps through one pool in both directions.
	function testStep3SwapThroughOnePool() public
	{
		_runSteps(3);
	}

	/// Step 4: the trader swaps through two pools in both directions.
	function testStep4SwapThroughTwoPools() public
	{
		_runSteps(4);
	}

	/// Step 5: a second user adds liquidity to the existing pool.
	function testStep5SecondUserAddsLiquidity() public
	{
		_runSteps(5);
	}

	/// Step 6: the trader swaps again and profits from the deeper pool.
	function testStep6SwapAfterLiquidityWasAdded() public
	{
		_runSteps(6);
	}

	/// Step 7: both users withdraw their liquidity and fees, which completes the whole scenario.
	function testStep7RemoveAllLiquidity() public
	{
		_runSteps(7);
	}

	/// Runs the scenario from its start up to the given step, with the checks of every step on the way.
	function _runSteps(uint256 lastStep) private
	{
		_createPoolsWithInitialLiquidity();
		if (lastStep >= 2) _mintPosition();
		if (lastStep >= 3) _swapThroughOnePool();
		if (lastStep >= 4) _swapThroughTwoPools();
		if (lastStep >= 5) _addSecondProvider();
		if (lastStep >= 6) _swapAgain();
		if (lastStep >= 7) _removeAllLiquidity();
	}

	/// Creates the WETH and USDC pool and the WETH and UNI pool, each with a price and a first position.
	function _createPoolsWithInitialLiquidity() private
	{
		vm.startPrank(alice);
		usdcPool = UniswapV3Pool(factory.createPool(address(weth), address(usdc), FEE));
		usdcPool.initialize(_sqrtPrice(5000));
		uniPool = UniswapV3Pool(factory.createPool(address(weth), address(uni), FEE));
		uniPool.initialize(_sqrtPrice(10));
		vm.stopPrank();

		(uint256 wethPaid, uint256 usdcPaid) = _provideDirectly(usdc, TICK_4545, TICK_5500, 10 ether, 50_000 ether);
		assertEq(wethPaid, 9.870783484441374448 ether);
		assertEq(usdcPaid, 50_000 ether);
		assertEq(usdcPool.liquidity(), _positionLiquidity(usdcPool, alice, TICK_4545, TICK_5500));
		assertEq(_currentPrice(usdcPool), _sqrtPrice(5000));

		(uint256 moreWethPaid, uint256 uniPaid) = _provideDirectly(uni, TICK_7, TICK_13, 100 ether, 1_000 ether);
		assertEq(uniPool.liquidity(), _positionLiquidity(uniPool, alice, TICK_7, TICK_13));
		assertEq(weth.balanceOf(address(usdcPool)), wethPaid);
		assertEq(weth.balanceOf(address(uniPool)), moreWethPaid);
		assertEq(weth.balanceOf(alice), FUNDS - wethPaid - moreWethPaid);
		assertEq(usdc.balanceOf(alice), FUNDS - usdcPaid);
		assertEq(uni.balanceOf(alice), FUNDS - uniPaid);
	}

	/// Mints a token for Alice with a wider range around the price.
	function _mintPosition() private
	{
		uint128 liquidityBefore = usdcPool.liquidity();

		aliceToken = _mintToken(alice, 5 ether, 25_000 ether);

		(uint128 liquidity, , , , ) = nftManager.shares(aliceToken);
		assertEq(nftManager.ownerOf(aliceToken), alice);
		assertEq(nftManager.totalSupply(), 1);
		assertGt(liquidity, 0);
		assertEq(usdcPool.liquidity(), liquidityBefore + liquidity);
		assertEq(_positionLiquidity(usdcPool, address(nftManager), TICK_4000, TICK_6250), liquidity);
	}

	/// Sells and buys both tokens of the WETH and USDC pool and follows the price.
	function _swapThroughOnePool() private
	{
		uint160 price = _currentPrice(usdcPool);
		assertEq(_sell(weth, usdc, 1 ether), 4966.354183581802489682 ether);
		assertLt(_currentPrice(usdcPool), price);
		firstPriceImpact = price - _currentPrice(usdcPool);

		price = _currentPrice(usdcPool);
		assertEq(_sell(usdc, weth, 5_000 ether), 1.000729110915727595 ether);
		assertGt(_currentPrice(usdcPool), price);

		assertEq(_buy(weth, usdc, 1_000 ether), 0.200747361164450593 ether);
		assertEq(_buy(usdc, weth, 0.5 ether), 2508.53704690168723519 ether);
	}

	/// Swaps between UNI and USDC through WETH, with exact inputs and exact outputs both ways.
	function _swapThroughTwoPools() private
	{
		bytes memory uniToUsdc = abi.encodePacked(uni, FEE, weth, FEE, usdc);
		bytes memory usdcToUni = abi.encodePacked(usdc, FEE, weth, FEE, uni);

		assertEq(_sellAlongPath(uniToUsdc, 10 ether), 4954.750223857424023687 ether);
		assertEq(_sellAlongPath(usdcToUni, 5_000 ether), 9.970546190863768257 ether);
		assertEq(_buyAlongPath(uniToUsdc, 1_000 ether), 2.009536707931491774 ether);
		assertEq(_buyAlongPath(usdcToUni, 5 ether), 2522.329012482359083312 ether);
	}

	/// Mints a token for Bob in the same pool and range as the token of Alice.
	function _addSecondProvider() private
	{
		uint128 liquidityBefore = usdcPool.liquidity();
		uint160 price = _currentPrice(usdcPool);
		(uint128 aliceLiquidity, , , , ) = nftManager.shares(aliceToken);

		bobToken = _mintToken(bob, 20 ether, 100_000 ether);

		(uint128 bobLiquidity, , , , ) = nftManager.shares(bobToken);
		(uint128 aliceLiquidityAfter, , , , ) = nftManager.shares(aliceToken);
		assertEq(nftManager.ownerOf(bobToken), bob);
		assertEq(aliceLiquidityAfter, aliceLiquidity);
		assertGt(bobLiquidity, aliceLiquidity);
		assertEq(usdcPool.liquidity(), liquidityBefore + bobLiquidity);
		assertEq(_currentPrice(usdcPool), price);
		assertEq(_positionLiquidity(usdcPool, address(nftManager), TICK_4000, TICK_6250), aliceLiquidity + bobLiquidity);
	}

	/// Repeats swaps of both kinds and checks that the added liquidity softens the price impact.
	function _swapAgain() private
	{
		uint160 price = _currentPrice(usdcPool);
		assertEq(_sell(weth, usdc, 1 ether), 4996.919206837834536572 ether);
		assertLt(price - _currentPrice(usdcPool), firstPriceImpact);

		assertEq(_sell(usdc, weth, 5_000 ether), 0.994627112561219212 ether);
		assertEq(_sellAlongPath(abi.encodePacked(uni, FEE, weth, FEE, usdc), 10 ether), 4978.669016852867255758 ether);
		assertEq(_buyAlongPath(abi.encodePacked(usdc, FEE, weth, FEE, uni), 5 ether), 2514.612119633436144896 ether);
	}

	/// Withdraws every position and checks what each owner receives and what is left behind.
	function _removeAllLiquidity() private
	{
		(uint128 bobLiquidity, , , , ) = nftManager.shares(bobToken);
		vm.expectRevert(IUniswapV3NFTManager.NotEnoughLiquidity.selector);
		vm.prank(bob);
		nftManager.removeLiquidity(IUniswapV3NFTManager.RemoveLiquidityParams({
			tokenId: bobToken,
			liquidity: bobLiquidity + 1,
			amount0Min: 0,
			amount1Min: 0
		}));

		_withdrawToken(bob, bobToken, 19.257021176298044925 ether, 98994.300639530635699559 ether);
		_withdrawToken(alice, aliceToken, 4.919691679543597376 ether, 25292.026417603918876474 ether);
		_withdrawDirectPosition(usdcPool, TICK_4545, TICK_5500, 9.617066442022074296 ether, 51362.458490752999581657 ether);
		_withdrawDirectPosition(uniPool, TICK_7, TICK_13, 75.471505241849469036 ether, 1002.038990517067723514 ether);

		assertEq(nftManager.totalSupply(), 0);
		assertEq(usdcPool.liquidity(), 0);
		assertEq(uniPool.liquidity(), 0);
		assertLt(weth.balanceOf(address(usdcPool)), 10);
		assertLt(usdc.balanceOf(address(usdcPool)), 10);
		assertLt(weth.balanceOf(address(uniPool)), 10);
		assertLt(uni.balanceOf(address(uniPool)), 10);

		vm.expectRevert(IUniswapV3Pool.NotEnoughLiquidity.selector);
		_sell(weth, usdc, 1 ether);
	}

	/// Removes the liquidity of a token, collects everything, destroys the token and checks the payout.
	function _withdrawToken(address owner, uint256 tokenId, uint256 expected0, uint256 expected1) private
	{
		(uint128 liquidity, , , , ) = nftManager.shares(tokenId);
		uint256 wethBefore = weth.balanceOf(owner);
		uint256 usdcBefore = usdc.balanceOf(owner);

		vm.startPrank(owner);
		(uint256 principal0, uint256 principal1) = nftManager.removeLiquidity(
			IUniswapV3NFTManager.RemoveLiquidityParams({
				tokenId: tokenId,
				liquidity: liquidity,
				amount0Min: 0,
				amount1Min: 0
			})
		);
		(uint128 amount0, uint128 amount1) = nftManager.collect(
			IUniswapV3NFTManager.CollectParams({tokenId: tokenId, amount0: type(uint128).max, amount1: type(uint128).max})
		);
		nftManager.burn(tokenId);
		vm.stopPrank();

		_assertPrincipal(usdcPool, TICK_4000, TICK_6250, liquidity, principal0, principal1);
		assertGt(amount0, principal0);
		assertGt(amount1, principal1);
		assertEq(amount0, expected0);
		assertEq(amount1, expected1);
		assertEq(weth.balanceOf(owner) - wethBefore, amount0);
		assertEq(usdc.balanceOf(owner) - usdcBefore, amount1);
	}

	/// Removes a position that Alice holds directly in a pool and checks the payout.
	function _withdrawDirectPosition(
		UniswapV3Pool pool,
		int24 lowerTick,
		int24 upperTick,
		uint256 expected0,
		uint256 expected1
	) private
	{
		uint128 liquidity = _positionLiquidity(pool, alice, lowerTick, upperTick);

		vm.startPrank(alice);
		(uint256 principal0, uint256 principal1) = pool.burn(lowerTick, upperTick, liquidity);
		(uint128 amount0, uint128 amount1) = pool.collect(alice, lowerTick, upperTick, type(uint128).max, type(uint128).max);
		vm.stopPrank();

		_assertPrincipal(pool, lowerTick, upperTick, liquidity, principal0, principal1);
		assertGt(amount0, principal0);
		assertGt(amount1, principal1);
		assertEq(amount0, expected0);
		assertEq(amount1, expected1);
	}

	/// Compares withdrawn liquidity with the tokens that it holds at the current price.
	function _assertPrincipal(
		UniswapV3Pool pool,
		int24 lowerTick,
		int24 upperTick,
		uint128 liquidity,
		uint256 principal0,
		uint256 principal1
	) private view
	{
		uint160 price = _currentPrice(pool);

		assertEq(principal0, SqrtPriceMath.calcAmount0Delta(price, TickMath.getSqrtRatioAtTick(upperTick), liquidity, false));
		assertEq(principal1, SqrtPriceMath.calcAmount1Delta(TickMath.getSqrtRatioAtTick(lowerTick), price, liquidity, false));
	}

	/// Adds liquidity with WETH and another token as a position that Alice holds directly.
	function _provideDirectly(
		ERC20Mintable token,
		int24 lowerTick,
		int24 upperTick,
		uint256 wethDesired,
		uint256 tokenDesired
	) private returns (uint256 wethPaid, uint256 tokenPaid)
	{
		vm.prank(alice);
		return manager.mint(IUniswapV3Manager.MintParams({
			tokenA: address(weth),
			tokenB: address(token),
			fee: FEE,
			lowerTick: lowerTick,
			upperTick: upperTick,
			amount0Desired: wethDesired,
			amount1Desired: tokenDesired,
			amount0Min: 0,
			amount1Min: 0
		}));
	}

	/// Mints a token with WETH and USDC between prices of about 4000 and 6250.
	function _mintToken(address owner, uint256 wethDesired, uint256 usdcDesired) private returns (uint256 tokenId)
	{
		vm.prank(owner);
		return nftManager.mint(IUniswapV3NFTManager.MintParams({
			recipient: owner,
			tokenA: address(weth),
			tokenB: address(usdc),
			fee: FEE,
			lowerTick: TICK_4000,
			upperTick: TICK_6250,
			amount0Desired: wethDesired,
			amount1Desired: usdcDesired,
			amount0Min: 0,
			amount1Min: 0
		}));
	}

	/// Sells an exact amount through one pool as the trader.
	function _sell(ERC20Mintable tokenIn, ERC20Mintable tokenOut, uint256 amountIn) private returns (uint256 amountOut)
	{
		vm.prank(trader);
		return manager.swapExactInputSingle(IUniswapV3Manager.SwapExactInputSingleParams({
			tokenIn: address(tokenIn),
			tokenOut: address(tokenOut),
			fee: FEE,
			amountIn: amountIn,
			sqrtPriceLimitX96: 0
		}));
	}

	/// Buys an exact amount through one pool as the trader.
	function _buy(ERC20Mintable tokenIn, ERC20Mintable tokenOut, uint256 amountOut) private returns (uint256 amountIn)
	{
		vm.prank(trader);
		return manager.swapExactOutputSingle(IUniswapV3Manager.SwapExactOutputSingleParams({
			tokenIn: address(tokenIn),
			tokenOut: address(tokenOut),
			fee: FEE,
			amountOut: amountOut,
			amountInMaximum: type(uint256).max,
			sqrtPriceLimitX96: 0
		}));
	}

	/// Sells an exact amount along a path as the trader, for no less than the quoted output.
	function _sellAlongPath(bytes memory path, uint256 amountIn) private returns (uint256 amountOut)
	{
		(uint256 quoted, , , ) = quoter.quoteExactInput(path, amountIn);

		vm.prank(trader);
		return manager.swapExactInput(IUniswapV3Manager.SwapExactInputParams({
			path: path,
			recipient: trader,
			amountIn: amountIn,
			minAmountOut: quoted
		}));
	}

	/// Buys an exact amount along a path as the trader, for no more than the quoted cost.
	function _buyAlongPath(bytes memory path, uint256 amountOut) private returns (uint256 amountIn)
	{
		(uint256 quoted, , , ) = quoter.quoteExactOutput(path, amountOut);

		vm.prank(trader);
		return manager.swapExactOutput(IUniswapV3Manager.SwapExactOutputParams({
			path: path,
			recipient: trader,
			amountOut: amountOut,
			maxAmountIn: quoted
		}));
	}

	/// Returns the current square root price of a pool.
	function _currentPrice(UniswapV3Pool pool) private view returns (uint160 sqrtPriceX96)
	{
		(sqrtPriceX96, , , , ) = pool.slot0();
	}
}
