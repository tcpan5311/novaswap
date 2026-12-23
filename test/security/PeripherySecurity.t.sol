// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {UniswapV3Pool} from "../../contracts/core/UniswapV3Pool.sol";
import {TickMath} from "../../contracts/core/libraries/TickMath.sol";
import {ILiquidityManagement} from "../../contracts/interfaces/base/ILiquidityManagement.sol";
import {IUniswapV3Manager} from "../../contracts/interfaces/IUniswapV3Manager.sol";
import {IUniswapV3NFTManager} from "../../contracts/interfaces/IUniswapV3NFTManager.sol";
import {IUniswapV3Pool} from "../../contracts/interfaces/IUniswapV3Pool.sol";
import {ERC20Mintable} from "../helpers/ERC20Mintable.sol";
import {FakePool} from "../helpers/FakePool.sol";
import {HookedToken} from "../helpers/HookedToken.sol";
import {ProtocolFixture} from "../helpers/ProtocolFixture.sol";
import {UnusualToken} from "../helpers/UnusualToken.sol";

contract PeripherySecurityTest is ProtocolFixture {
	address private victim;
	address private attacker;
	FakePool private fakePool;

	/// Creates a user with open approvals, an attacker and a contract that looks like the real pool.
	function setUp() public override
	{
		super.setUp();

		_createPool(weth, usdc, FEE, 5000);
		victim = _createUser("victim");
		attacker = _createUser("attacker");
		fakePool = new FakePool(address(weth), address(usdc), FEE);
	}

	/// Protects approved tokens from a fake pool that asks either manager to pay for liquidity.
	function testFakePoolsCannotCollectMintPayments() public
	{
		bytes memory data = abi.encode(IUniswapV3Pool.CallbackData({
			token0: address(weth),
			token1: address(usdc),
			payer: victim
		}));

		vm.expectRevert(ILiquidityManagement.CallerIsNotPool.selector);
		fakePool.requestMintPayment(address(manager), 1 ether, 1 ether, data);

		vm.expectRevert(ILiquidityManagement.CallerIsNotPool.selector);
		fakePool.requestMintPayment(address(nftManager), 1 ether, 1 ether, data);
	}

	/// Protects approved tokens from a fake pool that asks the manager to pay for a swap.
	function testFakePoolsCannotCollectSwapPayments() public
	{
		bytes memory data = abi.encode(IUniswapV3Manager.SwapCallbackData({
			path: abi.encodePacked(weth, FEE, usdc),
			payer: victim
		}));

		vm.expectRevert(ILiquidityManagement.CallerIsNotPool.selector);
		fakePool.requestSwapPayment(address(manager), 1 ether, -1, data);

		vm.expectRevert(ILiquidityManagement.CallerIsNotPool.selector);
		fakePool.requestSwapPayment(address(manager), -1, 1 ether, data);
	}

	/// Stops a malicious token on a route from hiding the real cost behind a cheap swap of its own.
	function testReentrantTokenCannotHideTheCostOfASwap() public
	{
		HookedToken evil = new HookedToken("EVIL");
		_fundPool(weth, usdc);
		_fundPool(weth, evil);
		_fundPool(evil, uni);

		weth.mint(address(evil), 1 ether);
		vm.prank(address(evil));
		weth.approve(address(manager), type(uint256).max);
		evil.setHook(address(manager), abi.encodeCall(manager.swapExactOutputSingle, (IUniswapV3Manager.SwapExactOutputSingleParams({
			tokenIn: address(weth),
			tokenOut: address(usdc),
			fee: FEE,
			amountOut: 1,
			amountInMaximum: 1 ether,
			sqrtPriceLimitX96: 0
		}))));

		vm.expectPartialRevert(IUniswapV3Manager.TooMuchRequested.selector);
		vm.prank(victim);
		manager.swapExactOutput(IUniswapV3Manager.SwapExactOutputParams({
			path: abi.encodePacked(weth, FEE, evil, FEE, uni),
			recipient: victim,
			amountOut: 1 ether,
			maxAmountIn: 0.5 ether
		}));
	}

	/// Stops a pool with almost no liquidity from charging for a purchase that it can only deliver in part.
	function testThinPoolsCannotChargeForPartOfAPurchase() public
	{
		int24 tick = 880000;
		UniswapV3Pool thinPool = UniswapV3Pool(factory.createPool(address(weth), address(usdc), 100));
		thinPool.initialize(TickMath.getSqrtRatioAtTick(tick));

		vm.prank(attacker);
		manager.mint(IUniswapV3Manager.MintParams({
			tokenA: address(weth),
			tokenB: address(usdc),
			fee: 100,
			lowerTick: tick - 1,
			upperTick: TickMath.MAX_TICK,
			amount0Desired: 1 ether,
			amount1Desired: 0.01 ether,
			amount0Min: 0,
			amount1Min: 0
		}));
		bytes memory reason = abi.encodeWithSelector(IUniswapV3Manager.TooLittleReceived.selector, 0);

		vm.expectRevert(reason);
		vm.prank(victim);
		manager.swapExactOutputSingle(IUniswapV3Manager.SwapExactOutputSingleParams({
			tokenIn: address(usdc),
			tokenOut: address(weth),
			fee: 100,
			amountOut: 1 ether,
			amountInMaximum: 100 ether,
			sqrtPriceLimitX96: 0
		}));

		vm.expectRevert(reason);
		vm.prank(victim);
		manager.swapExactOutput(IUniswapV3Manager.SwapExactOutputParams({
			path: abi.encodePacked(usdc, uint24(100), weth),
			recipient: victim,
			amountOut: 1 ether,
			maxAmountIn: 100 ether
		}));
	}

	/// Trades through a token that returns nothing on transfers, with exact inputs and exact outputs.
	function testTokensWithoutReturnValuesWorkOnRoutes() public
	{
		UnusualToken quiet = new UnusualToken();
		quiet.mint(address(this), 1_000_000 ether);
		_fundPool(weth, ERC20Mintable(address(quiet)));
		_fundPool(ERC20Mintable(address(quiet)), uni);
		bytes memory path = abi.encodePacked(weth, FEE, quiet, FEE, uni);

		vm.startPrank(victim);
		uint256 amountOut = manager.swapExactInput(IUniswapV3Manager.SwapExactInputParams({
			path: path,
			recipient: victim,
			amountIn: 1 ether,
			minAmountOut: 0.9 ether
		}));
		uint256 amountIn = manager.swapExactOutput(IUniswapV3Manager.SwapExactOutputParams({
			path: path,
			recipient: victim,
			amountOut: 1 ether,
			maxAmountIn: 1.1 ether
		}));
		vm.stopPrank();

		assertLt(amountOut, 1 ether);
		assertGt(amountIn, 1 ether);
	}

	/// Keeps the deposit and the fees of one token out of reach of another token with the same range.
	function testTokenHoldersCannotTakeTheLiquidityOfOthers() public
	{
		uint256 victimToken = _mintToken(victim, 10 ether, 50_000 ether);
		uint256 attackerToken = _mintToken(attacker, 0.001 ether, 5 ether);
		uint256 attackerWeth = weth.balanceOf(attacker);
		uint256 attackerUsdc = usdc.balanceOf(attacker);
		(uint128 victimShare, , , , ) = nftManager.shares(victimToken);
		(uint128 attackerShare, , , , ) = nftManager.shares(attackerToken);

		vm.startPrank(attacker);
		vm.expectRevert(IUniswapV3NFTManager.NotEnoughLiquidity.selector);
		nftManager.removeLiquidity(IUniswapV3NFTManager.RemoveLiquidityParams({
			tokenId: attackerToken,
			liquidity: victimShare,
			amount0Min: 0,
			amount1Min: 0
		}));
		vm.stopPrank();

		vm.prank(victim);
		nftManager.removeLiquidity(IUniswapV3NFTManager.RemoveLiquidityParams({
			tokenId: victimToken,
			liquidity: victimShare,
			amount0Min: 0,
			amount1Min: 0
		}));

		vm.startPrank(attacker);
		nftManager.removeLiquidity(IUniswapV3NFTManager.RemoveLiquidityParams({
			tokenId: attackerToken,
			liquidity: attackerShare,
			amount0Min: 0,
			amount1Min: 0
		}));
		nftManager.collect(IUniswapV3NFTManager.CollectParams({
			tokenId: attackerToken,
			amount0: type(uint128).max,
			amount1: type(uint128).max
		}));
		vm.stopPrank();

		assertLe(weth.balanceOf(attacker) - attackerWeth, 0.001 ether);
		assertLe(usdc.balanceOf(attacker) - attackerUsdc, 5 ether);
	}

	/// Creates a pool at a price of one if it does not exist yet, and fills it with liquidity.
	function _fundPool(ERC20Mintable tokenA, ERC20Mintable tokenB) private
	{
		bool exists = factory.getPoolAddress(address(tokenA), address(tokenB), FEE) != address(0);
		if (!exists) _createPool(tokenA, tokenB, FEE, 1);

		ERC20Mintable[2] memory tokens = [tokenA, tokenB];
		for (uint256 i = 0; i < 2; ++i) {
			tokens[i].mint(address(this), 1_000_000 ether);
			tokens[i].approve(address(manager), type(uint256).max);
		}

		manager.mint(IUniswapV3Manager.MintParams({
			tokenA: address(tokenA),
			tokenB: address(tokenB),
			fee: FEE,
			lowerTick: -887220,
			upperTick: 887220,
			amount0Desired: 1_000 ether,
			amount1Desired: 1_000 ether,
			amount0Min: 0,
			amount1Min: 0
		}));
	}

	/// Mints a token around the current price for a user.
	function _mintToken(address user, uint256 wethDesired, uint256 usdcDesired) private returns (uint256 tokenId)
	{
		vm.prank(user);
		return nftManager.mint(IUniswapV3NFTManager.MintParams({
			recipient: user,
			tokenA: address(weth),
			tokenB: address(usdc),
			fee: FEE,
			lowerTick: TICK_4545,
			upperTick: TICK_5500,
			amount0Desired: wethDesired,
			amount1Desired: usdcDesired,
			amount0Min: 0,
			amount1Min: 0
		}));
	}
}
