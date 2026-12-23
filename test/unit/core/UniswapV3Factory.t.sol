// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {UniswapV3Pool} from "../../../contracts/core/UniswapV3Pool.sol";
import {IUniswapV3Factory} from "../../../contracts/interfaces/IUniswapV3Factory.sol";
import {ProtocolFixture} from "../../helpers/ProtocolFixture.sol";

contract UniswapV3FactoryTest is ProtocolFixture {
	/// Creates a pool for every fee tier and checks its settings.
	function testCreatePoolForEveryFeeTier() public
	{
		uint24[4] memory fees = [uint24(100), 500, 3000, 10000];
		uint24[4] memory tickSpacings = [uint24(1), 10, 60, 200];

		for (uint256 i = 0; i < fees.length; ++i) {
			UniswapV3Pool pool = UniswapV3Pool(factory.createPool(address(usdc), address(weth), fees[i]));

			assertEq(factory.fees(fees[i]), tickSpacings[i]);
			assertEq(pool.factory(), address(factory));
			assertEq(pool.token0(), address(weth));
			assertEq(pool.token1(), address(usdc));
			assertEq(pool.fee(), fees[i]);
			assertEq(pool.tickSpacing(), tickSpacings[i]);
		}
	}

	/// Finds a pool in the registry for both orders of its tokens.
	function testCreatePoolRegistersBothTokenOrders() public
	{
		assertEq(factory.getPoolAddress(address(weth), address(usdc), FEE), address(0));

		address pool = factory.createPool(address(weth), address(usdc), FEE);

		assertEq(factory.pools(address(weth), address(usdc), FEE), pool);
		assertEq(factory.pools(address(usdc), address(weth), FEE), pool);
		assertEq(factory.getPoolAddress(address(weth), address(usdc), FEE), pool);
		assertEq(factory.getPoolAddress(address(usdc), address(weth), FEE), pool);
	}

	/// Announces a new pool at the address that the periphery derives for it, and clears the deployment settings.
	function testCreatePoolUsesThePredictedAddress() public
	{
		address predicted = manager.getPoolAddress(address(usdc), address(weth), FEE);

		vm.expectEmit(address(factory));
		emit IUniswapV3Factory.PoolCreated(address(weth), address(usdc), FEE, predicted);
		assertEq(factory.createPool(address(usdc), address(weth), FEE), predicted);

		(address deployer, address token0, address token1, uint24 tickSpacing, uint24 fee) = factory.parameters();
		assertEq(deployer, address(0));
		assertEq(token0, address(0));
		assertEq(token1, address(0));
		assertEq(tickSpacing, 0);
		assertEq(fee, 0);
	}

	/// Refuses a second pool for the same tokens and fee.
	function testCreatePoolRejectsDuplicates() public
	{
		factory.createPool(address(weth), address(usdc), FEE);

		vm.expectRevert(IUniswapV3Factory.PoolAlreadyExists.selector);
		factory.createPool(address(usdc), address(weth), FEE);
	}

	/// Refuses pairs and fees that cannot form a pool, both when creating a pool and when looking one up.
	function testInvalidPoolsAreRejected() public
	{
		_expectRejection(address(weth), address(weth), FEE, IUniswapV3Factory.TokensMustBeDifferent.selector);
		_expectRejection(address(weth), address(usdc), 300, IUniswapV3Factory.UnsupportedFee.selector);
		_expectRejection(address(weth), address(0), FEE, IUniswapV3Factory.ZeroAddressNotAllowed.selector);
	}

	/// Expects the factory to refuse a pool with the given error.
	function _expectRejection(address tokenA, address tokenB, uint24 fee, bytes4 reason) private
	{
		vm.expectRevert(reason);
		factory.createPool(tokenA, tokenB, fee);

		vm.expectRevert(reason);
		factory.getPoolAddress(tokenA, tokenB, fee);
	}
}
