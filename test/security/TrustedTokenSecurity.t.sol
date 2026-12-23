// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";

import {ILiquidityManagement} from "../../contracts/interfaces/base/ILiquidityManagement.sol";
import {IUniswapV3LimitOrders} from "../../contracts/interfaces/IUniswapV3LimitOrders.sol";
import {IUniswapV3Manager} from "../../contracts/interfaces/IUniswapV3Manager.sol";
import {IUniswapV3NFTManager} from "../../contracts/interfaces/IUniswapV3NFTManager.sol";
import {IUniswapV3Pool} from "../../contracts/interfaces/IUniswapV3Pool.sol";
import {FakePool} from "../helpers/FakePool.sol";
import {TrustedFixture} from "../helpers/TrustedFixture.sol";

contract TrustedTokenSecurityTest is TrustedFixture {
	address private victim;
	address private attacker;
	FakePool private fakePool;

	/// Creates a funded pool, a victim whose tokens the protocol may move without an approval, and an attacker without tokens.
	function setUp() public override
	{
		super.setUp();

		address provider = _createHolder("provider");
		bytes[] memory calls = _creationCalls(provider, 1_000 ether);
		vm.prank(provider);
		nftManager.multicall(block.timestamp, calls);

		victim = _createHolder("victim");
		attacker = makeAddr("attacker");
		fakePool = new FakePool(address(token0), address(token1), FEE);
	}

	/// Checks after every attack that the victim still holds everything.
	modifier keepsTokensOfTheVictim() {
		_;
		assertEq(token0.balanceOf(victim), FUNDS);
		assertEq(token1.balanceOf(victim), FUNDS);
	}

	/// Charges only whoever sends a swap, a deposit or an order.
	function testOperationsChargeOnlyTheirSender() public keepsTokensOfTheVictim
	{
		bytes memory reason = abi.encodeWithSelector(IERC20Errors.ERC20InsufficientBalance.selector, attacker, 0, 1 ether);
		IUniswapV3Manager.SwapExactInputParams memory sale = _saleParams(attacker, 1 ether);
		IUniswapV3NFTManager.MintParams memory deposit = _mintParams(attacker, 1 ether);
		IUniswapV3LimitOrders.PlaceOrderParams memory order = _orderParams(1 ether, 1);
		vm.startPrank(attacker);

		vm.expectRevert(reason);
		manager.swapExactInput(sale);

		vm.expectPartialRevert(IERC20Errors.ERC20InsufficientBalance.selector);
		nftManager.mint(deposit);

		limitOrders.placeOrder(order);
		vm.expectRevert(reason);
		limitOrders.fillOrder(0, abi.encodePacked(token0, FEE, token1));
		vm.stopPrank();
	}

	/// Refuses payments that anything but a real pool asks for in the name of the victim.
	function testFakePoolsCannotUseTheTrust() public keepsTokensOfTheVictim
	{
		bytes memory deposit = abi.encode(IUniswapV3Pool.CallbackData({token0: address(token0), token1: address(token1), payer: victim}));
		bytes memory sale = abi.encode(IUniswapV3Manager.SwapCallbackData({
			path: abi.encodePacked(token0, FEE, token1),
			payer: victim
		}));

		vm.expectRevert(ILiquidityManagement.CallerIsNotPool.selector);
		fakePool.requestMintPayment(address(manager), 1 ether, 1 ether, deposit);
		vm.expectRevert(ILiquidityManagement.CallerIsNotPool.selector);
		fakePool.requestMintPayment(address(nftManager), 1 ether, 1 ether, deposit);
		vm.expectRevert(ILiquidityManagement.CallerIsNotPool.selector);
		fakePool.requestSwapPayment(address(manager), 1 ether, -1, sale);
	}

	/// Keeps the tokens out of reach of an attacker who moves them directly.
	function testStrangersCannotMoveTokens() public keepsTokensOfTheVictim
	{
		vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, attacker, 0, 1));
		vm.prank(attacker);
		token0.transferFrom(victim, attacker, 1);
	}

	/// Charges the sender of a batch exactly what it sells, whoever receives the proceeds.
	function testFuzzBatchesChargeOnlyTheirSender(uint256 firstAmount, uint256 secondAmount, bool paysVictim) public
	{
		(firstAmount, secondAmount) = (bound(firstAmount, 1, 100 ether), bound(secondAmount, 1, 100 ether));
		address recipient = paysVictim ? victim : attacker;
		token0.mint(attacker, 200 ether);

		bytes[] memory calls = new bytes[](2);
		calls[0] = abi.encodeCall(manager.swapExactInput, (_saleParams(recipient, firstAmount)));
		calls[1] = abi.encodeCall(manager.swapExactInput, (_saleParams(recipient, secondAmount)));
		vm.prank(attacker);
		bytes[] memory results = manager.multicall(block.timestamp, calls);

		uint256 proceeds = abi.decode(results[0], (uint256)) + abi.decode(results[1], (uint256));
		assertEq(token0.balanceOf(attacker), 200 ether - firstAmount - secondAmount);
		assertEq(token0.balanceOf(victim), FUNDS);
		assertEq(token1.balanceOf(victim), paysVictim ? FUNDS + proceeds : FUNDS);
	}

	/// Sells tokens of the victim only for an order that the victim has placed, and at no worse price.
	function testOrdersOfTheVictimKeepTheirPrice() public
	{
		vm.prank(victim);
		limitOrders.placeOrder(_orderParams(1 ether, 2 ether));

		vm.expectPartialRevert(IUniswapV3Manager.TooLittleReceived.selector);
		vm.prank(attacker);
		limitOrders.fillOrder(0, abi.encodePacked(token0, FEE, token1));

		assertEq(token0.balanceOf(victim), FUNDS);
	}
}
