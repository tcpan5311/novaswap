// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IUniswapV3Manager} from "../../contracts/interfaces/IUniswapV3Manager.sol";
import {ERC20Mintable} from "./ERC20Mintable.sol";
import {ProtocolFixture} from "./ProtocolFixture.sol";

abstract contract RouteFixture is ProtocolFixture {
	struct Route {
		bytes path;
		ERC20Mintable tokenIn;
		ERC20Mintable tokenOut;
	}

	uint24 internal constant STABLE_FEE = 500;
	int24 private constant TICK_7 = 19440;
	int24 private constant TICK_13 = 25680;

	ERC20Mintable internal dai;
	address internal provider;
	address internal trader;

	/// Creates three funded pools that link UNI, WETH, USDC and DAI in a row.
	function setUp() public virtual override
	{
		super.setUp();

		dai = _deployTokenAbove(address(usdc), "DAI");
		provider = _createUser("provider");
		trader = _createUser("trader");
		_fund(provider, dai);
		_fund(trader, dai);

		_createPool(weth, uni, FEE, 10);
		_createPool(weth, usdc, FEE, 5000);
		_createPool(usdc, dai, STABLE_FEE, 1);
		_provide(weth, uni, FEE, TICK_7, TICK_13, 100 ether, 1_000 ether);
		_provide(weth, usdc, FEE, TICK_4545, TICK_5500, 100 ether, 500_000 ether);
		_provide(usdc, dai, STABLE_FEE, -520, 520, 500_000 ether, 500_000 ether);
	}

	/// Sells an exact amount along a route and checks the quote and every balance.
	function _checkExactInput(Route memory route, uint256 amountIn) internal returns (uint256 amountOut)
	{
		(uint256 quoted, , , ) = quoter.quoteExactInput(route.path, amountIn);
		uint256 balanceIn = route.tokenIn.balanceOf(trader);
		uint256 balanceOut = route.tokenOut.balanceOf(trader);

		vm.prank(trader);
		amountOut = manager.swapExactInput(IUniswapV3Manager.SwapExactInputParams({
			path: route.path,
			recipient: trader,
			amountIn: amountIn,
			minAmountOut: quoted
		}));

		assertEq(amountOut, quoted);
		assertEq(balanceIn - route.tokenIn.balanceOf(trader), amountIn);
		assertEq(route.tokenOut.balanceOf(trader) - balanceOut, amountOut);
		_assertManagerIsEmpty();
	}

	/// Buys an exact amount along a route and checks the quote and every balance.
	function _checkExactOutput(Route memory route, uint256 amountOut) internal returns (uint256 amountIn)
	{
		(uint256 quoted, , , ) = quoter.quoteExactOutput(route.path, amountOut);
		uint256 balanceIn = route.tokenIn.balanceOf(trader);
		uint256 balanceOut = route.tokenOut.balanceOf(trader);

		vm.prank(trader);
		amountIn = manager.swapExactOutput(IUniswapV3Manager.SwapExactOutputParams({
			path: route.path,
			recipient: trader,
			amountOut: amountOut,
			maxAmountIn: quoted
		}));

		assertEq(amountIn, quoted);
		assertEq(balanceIn - route.tokenIn.balanceOf(trader), amountIn);
		assertEq(route.tokenOut.balanceOf(trader) - balanceOut, amountOut);
		_assertManagerIsEmpty();
	}

	/// Adds liquidity to a pool as the provider.
	function _provide(
		ERC20Mintable token0,
		ERC20Mintable token1,
		uint24 fee,
		int24 lowerTick,
		int24 upperTick,
		uint256 amount0,
		uint256 amount1
	) internal
	{
		vm.prank(provider);
		manager.mint(IUniswapV3Manager.MintParams({
			tokenA: address(token0),
			tokenB: address(token1),
			fee: fee,
			lowerTick: lowerTick,
			upperTick: upperTick,
			amount0Desired: amount0,
			amount1Desired: amount1,
			amount0Min: 0,
			amount1Min: 0
		}));
	}

	/// Returns the route through a single pool.
	function _onePool(ERC20Mintable tokenIn, ERC20Mintable tokenOut, uint24 fee) internal pure returns (Route memory)
	{
		return Route({path: abi.encodePacked(tokenIn, fee, tokenOut), tokenIn: tokenIn, tokenOut: tokenOut});
	}

	/// Returns the route from UNI to USDC through WETH, or the way back.
	function _twoPools(bool back) internal view returns (Route memory)
	{
		return back
			? Route({path: abi.encodePacked(usdc, FEE, weth, FEE, uni), tokenIn: usdc, tokenOut: uni})
			: Route({path: abi.encodePacked(uni, FEE, weth, FEE, usdc), tokenIn: uni, tokenOut: usdc});
	}

	/// Returns the route from UNI to DAI through WETH and USDC, or the way back.
	function _threePools(bool back) internal view returns (Route memory)
	{
		return back
			? Route({path: abi.encodePacked(dai, STABLE_FEE, usdc, FEE, weth, FEE, uni), tokenIn: dai, tokenOut: uni})
			: Route({path: abi.encodePacked(uni, FEE, weth, FEE, usdc, STABLE_FEE, dai), tokenIn: uni, tokenOut: dai});
	}

	/// Gives a user a token and approves the manager to spend it.
	function _fund(address user, ERC20Mintable token) internal
	{
		token.mint(user, 1_000_000 ether);
		vm.prank(user);
		token.approve(address(manager), type(uint256).max);
	}

	/// Deploys a token with a higher address than another one.
	function _deployTokenAbove(address other, string memory symbol) internal returns (ERC20Mintable token)
	{
		do {
			token = new ERC20Mintable(symbol);
		} while (address(token) < other);
	}

	/// Checks that the manager holds none of the tokens.
	function _assertManagerIsEmpty() private view
	{
		assertEq(weth.balanceOf(address(manager)), 0);
		assertEq(usdc.balanceOf(address(manager)), 0);
		assertEq(uni.balanceOf(address(manager)), 0);
		assertEq(dai.balanceOf(address(manager)), 0);
	}
}
