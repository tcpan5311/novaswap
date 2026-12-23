// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity >=0.8.4;

interface IUniswapV3Pool {
	struct CallbackData {
		address token0;
		address token1;
		address payer;
	}

	error AlreadyInitialized();
	error FlashLoanNotPaid();
	error InsufficientInputAmount();
	error InvalidPriceLimit();
	error InvalidTickRange();
	error NotEnoughLiquidity();
	error NotInitialized();
	error PoolLocked();
	error TooMuchLiquidity();
	error ZeroLiquidity();

	event Burn(
		address indexed owner,
		int24 indexed tickLower,
		int24 indexed tickUpper,
		uint128 amount,
		uint256 amount0,
		uint256 amount1
	);

	event Collect(
		address indexed owner,
		address recipient,
		int24 indexed tickLower,
		int24 indexed tickUpper,
		uint256 amount0,
		uint256 amount1
	);

	event Flash(address indexed recipient, uint256 amount0, uint256 amount1);

	event IncreaseObservationCardinalityNext(uint16 observationCardinalityNextOld, uint16 observationCardinalityNextNew);

	event Mint(
		address sender,
		address indexed owner,
		int24 indexed tickLower,
		int24 indexed tickUpper,
		uint128 amount,
		uint256 amount0,
		uint256 amount1
	);

	event Swap(
		address indexed sender,
		address indexed recipient,
		int256 amount0,
		int256 amount1,
		uint160 sqrtPriceX96,
		uint128 liquidity,
		int24 tick
	);

	/// Returns the factory that deployed the pool.
	function factory() external view returns (address);

	/// Returns the token of the pair with the lower address.
	function token0() external view returns (address);

	/// Returns the token of the pair with the higher address.
	function token1() external view returns (address);

	/// Returns the distance between two usable ticks.
	function tickSpacing() external view returns (uint24);

	/// Returns the swap fee in hundredths of a basis point.
	function fee() external view returns (uint24);

	/// Returns the most liquidity that a single tick may hold.
	function maxLiquidityPerTick() external view returns (uint128);

	/// Returns the total fees earned in token0 per unit of liquidity.
	function feeGrowthGlobal0X128() external view returns (uint256);

	/// Returns the total fees earned in token1 per unit of liquidity.
	function feeGrowthGlobal1X128() external view returns (uint256);

	/// Returns the current price, tick and oracle settings.
	function slot0() external view returns (
		uint160 sqrtPriceX96,
		int24 tick,
		uint16 observationIndex,
		uint16 observationCardinality,
		uint16 observationCardinalityNext
	);

	/// Returns the liquidity that is active at the current price.
	function liquidity() external view returns (uint128);

	/// Returns the liquidity and fee records of a tick.
	function ticks(int24 tick) external view returns (
		bool initialized,
		uint128 liquidityGross,
		int128 liquidityNet,
		uint256 feeGrowthOutside0X128,
		uint256 feeGrowthOutside1X128
	);

	/// Returns one word of the bitmap that marks the ticks in use.
	function tickBitmap(int16 wordPosition) external view returns (uint256);

	/// Returns the liquidity, fee checkpoints and owed tokens of a position.
	function positions(bytes32 key) external view returns (
		uint128 liquidity,
		uint256 feeGrowthInside0LastX128,
		uint256 feeGrowthInside1LastX128,
		uint128 tokensOwed0,
		uint128 tokensOwed1
	);

	/// Returns one stored price observation.
	function observations(uint256 index) external view returns (uint32 timestamp, int56 tickCumulative, bool initialized);

	/// Sets the starting price, which a pool needs before it accepts liquidity.
	function initialize(uint160 sqrtPriceX96) external;

	/// Adds liquidity to a range for an owner and collects the tokens from the caller through the mint callback.
	function mint(
		address owner,
		int24 lowerTick,
		int24 upperTick,
		uint128 amount,
		bytes calldata data
	) external returns (uint256 amount0, uint256 amount1);

	/// Removes liquidity from a position of the caller and records the freed tokens as owed.
	function burn(int24 lowerTick, int24 upperTick, uint128 amount) external returns (uint256 amount0, uint256 amount1);

	/// Sends tokens owed to a position of the caller, up to the requested amounts.
	function collect(
		address recipient,
		int24 lowerTick,
		int24 upperTick,
		uint128 amount0Requested,
		uint128 amount1Requested
	) external returns (uint128 amount0, uint128 amount1);

	/// Swaps one token for the other and collects the input from the caller through the swap callback.
	function swap(
		address recipient,
		bool zeroForOne,
		int256 amountSpecified,
		uint160 sqrtPriceLimitX96,
		bytes calldata data
	) external returns (int256 amount0, int256 amount1);

	/// Lends tokens to the caller for the duration of the flash callback.
	function flash(uint256 amount0, uint256 amount1, bytes calldata data) external;

	/// Returns the cumulative tick as it was at each of the given numbers of seconds ago.
	function observe(uint32[] calldata secondsAgos) external view returns (int56[] memory tickCumulatives);

	/// Raises the number of price observations that the pool will store.
	function increaseObservationCardinalityNext(uint16 observationCardinalityNext) external;
}
