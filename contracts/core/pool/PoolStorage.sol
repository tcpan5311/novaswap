// SPDX-License-Identifier: BUSL-1.1
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {IUniswapV3Pool} from "../../interfaces/IUniswapV3Pool.sol";
import {IUniswapV3PoolDeployer} from "../../interfaces/IUniswapV3PoolDeployer.sol";
import {Oracle} from "../libraries/Oracle.sol";
import {Position} from "../libraries/Position.sol";
import {Tick} from "../libraries/Tick.sol";

abstract contract PoolStorage is IUniswapV3Pool {
	struct Slot0 {
		uint160 sqrtPriceX96;
		int24 tick;
		uint16 observationIndex;
		uint16 observationCardinality;
		uint16 observationCardinalityNext;
	}

	address public immutable factory;
	address public immutable token0;
	address public immutable token1;
	uint24 public immutable tickSpacing;
	uint24 public immutable fee;
	uint128 public immutable maxLiquidityPerTick;

	uint256 public feeGrowthGlobal0X128;
	uint256 public feeGrowthGlobal1X128;
	Slot0 public slot0;
	uint128 public liquidity;
	mapping(int24 => Tick.Info) public ticks;
	mapping(int16 => uint256) public tickBitmap;
	mapping(bytes32 => Position.Info) public positions;
	Oracle.Observation[65535] public observations;
	bool private transient entered;

	modifier nonReentrant() {
		_enter();
		_;
		entered = false;
	}

	/// Reads the settings of the pool from the factory that deploys it.
	constructor()
	{
		(factory, token0, token1, tickSpacing, fee) = IUniswapV3PoolDeployer(msg.sender).parameters();
		maxLiquidityPerTick = Tick.maxLiquidity(tickSpacing);
	}

	/// Marks the pool as busy and rejects calls that arrive while it already is.
	function _enter() private
	{
		if (entered) revert PoolLocked();
		entered = true;
	}

	/// Returns how much of a token the pool holds.
	function _balanceOf(address token) internal view returns (uint256)
	{
		return IERC20(token).balanceOf(address(this));
	}

	/// Returns the current time in the 32 bit format of the oracle.
	function _blockTimestamp() internal view returns (uint32)
	{
		return uint32(block.timestamp);
	}
}
