// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

import {ILiquidityManagement} from "./base/ILiquidityManagement.sol";
import {IMulticall} from "./base/IMulticall.sol";
import {IPoolInitializer} from "./base/IPoolInitializer.sol";
import {ISelfPermit} from "./base/ISelfPermit.sol";

interface IUniswapV3NFTManager is ILiquidityManagement, IPoolInitializer, IMulticall, ISelfPermit {
	struct TokenPosition {
		address pool;
		int24 lowerTick;
		int24 upperTick;
	}

	struct OwnedPosition {
		uint256 tokenId;
		address pool;
		int24 lowerTick;
		int24 upperTick;
		uint128 liquidity;
		uint256 feeGrowthInside0LastX128;
		uint256 feeGrowthInside1LastX128;
		uint128 tokensOwed0;
		uint128 tokensOwed1;
	}

	struct MintParams {
		address recipient;
		address tokenA;
		address tokenB;
		uint24 fee;
		int24 lowerTick;
		int24 upperTick;
		uint256 amount0Desired;
		uint256 amount1Desired;
		uint256 amount0Min;
		uint256 amount1Min;
	}

	struct AddLiquidityParams {
		uint256 tokenId;
		uint256 amount0Desired;
		uint256 amount1Desired;
		uint256 amount0Min;
		uint256 amount1Min;
	}

	struct RemoveLiquidityParams {
		uint256 tokenId;
		uint128 liquidity;
		uint256 amount0Min;
		uint256 amount1Min;
	}

	struct CollectParams {
		uint256 tokenId;
		uint128 amount0;
		uint128 amount1;
	}

	error NotAuthorized();
	error NotEnoughLiquidity();
	error PositionNotCleared();
	error WrongToken();

	event AddLiquidity(uint256 indexed tokenId, uint128 liquidity, uint256 amount0, uint256 amount1);

	event RemoveLiquidity(uint256 indexed tokenId, uint128 liquidity, uint256 amount0, uint256 amount1);

	/// Returns the number of position tokens in existence.
	function totalSupply() external view returns (uint256);

	/// Returns the pool and the range that a token stands for.
	function positions(uint256 tokenId) external view returns (address pool, int24 lowerTick, int24 upperTick);

	/// Returns the part of the pool position that belongs to a token.
	function shares(uint256 tokenId) external view returns (
		uint128 liquidity,
		uint256 feeGrowthInside0LastX128,
		uint256 feeGrowthInside1LastX128,
		uint128 tokensOwed0,
		uint128 tokensOwed1
	);

	/// Returns the tokens in a section of the list of an account with everything that is known about them.
	function getPositionsOf(address owner, uint256 start, uint256 end) external view returns (OwnedPosition[] memory);

	/// Adds liquidity to a pool and gives the recipient a new token for it.
	function mint(MintParams calldata params) external returns (uint256 tokenId);

	/// Adds liquidity to the position of an existing token, paid by the caller.
	function addLiquidity(AddLiquidityParams calldata params) external returns (uint128 liquidity, uint256 amount0, uint256 amount1);

	/// Removes liquidity from the position of a token, enforces the minimum amounts and records the freed tokens as owed.
	function removeLiquidity(RemoveLiquidityParams calldata params) external returns (uint256 amount0, uint256 amount1);

	/// Sends the caller tokens owed to the position of a token, up to the requested amounts.
	function collect(CollectParams calldata params) external returns (uint128 amount0, uint128 amount1);

	/// Destroys a token whose position holds no liquidity and is owed nothing.
	function burn(uint256 tokenId) external;
}
