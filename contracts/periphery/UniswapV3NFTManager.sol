// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.39;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {ERC721} from "solmate/src/tokens/ERC721.sol";

import {Position} from "../core/libraries/Position.sol";
import {IUniswapV3NFTManager} from "../interfaces/IUniswapV3NFTManager.sol";
import {IUniswapV3Pool} from "../interfaces/IUniswapV3Pool.sol";
import {LiquidityManagement} from "./base/LiquidityManagement.sol";
import {Multicall} from "./base/Multicall.sol";
import {PoolInitializer} from "./base/PoolInitializer.sol";
import {PoolResolver} from "./base/PoolResolver.sol";
import {SelfPermit} from "./base/SelfPermit.sol";
import {TokenLists} from "./base/TokenLists.sol";
import {NFTRenderer} from "./libraries/NFTRenderer.sol";

contract UniswapV3NFTManager is
	IUniswapV3NFTManager,
	TokenLists,
	LiquidityManagement,
	PoolInitializer,
	Multicall,
	SelfPermit
{
	using Position for Position.Info;
	using SafeCast for int256;

	uint256 public totalSupply;
	uint256 private nextTokenId;
	mapping(uint256 => TokenPosition) public positions;
	mapping(uint256 => Position.Info) public shares;

	/// Names the token and connects the manager to the factory whose pools it uses.
	constructor(address factoryAddress) ERC721("UniswapV3 NFT Positions", "UNIV3") PoolResolver(factoryAddress)
	{}

	/// Returns the metadata of a token, including its picture, as a data URI.
	function tokenURI(uint256 tokenId) public view override returns (string memory)
	{
		TokenPosition memory position = _getPosition(tokenId);

		return NFTRenderer.render(NFTRenderer.RenderParams({
			pool: position.pool,
			owner: address(this),
			lowerTick: position.lowerTick,
			upperTick: position.upperTick,
			fee: IUniswapV3Pool(position.pool).fee()
		}));
	}

	/// Returns the tokens in a section of the list of an account with everything that is known about them.
	function getPositionsOf(address owner, uint256 start, uint256 end) external view returns (OwnedPosition[] memory selection)
	{
		uint256[] memory tokenIds = _getTokenIds(owner, start, end);
		selection = new OwnedPosition[](tokenIds.length);
		for (uint256 i = 0; i < tokenIds.length; ++i) {
			selection[i] = _describePosition(tokenIds[i]);
		}
	}

	/// Adds liquidity to a pool and gives the recipient a new token for it.
	function mint(MintParams calldata params) external returns (uint256 tokenId)
	{
		TokenPosition memory position = TokenPosition({
			pool: address(_getPool(params.tokenA, params.tokenB, params.fee)),
			lowerTick: params.lowerTick,
			upperTick: params.upperTick
		});

		tokenId = nextTokenId++;
		(uint128 liquidity, uint256 amount0, uint256 amount1) = _increaseShare(
			tokenId,
			position,
			params.amount0Desired,
			params.amount1Desired,
			params.amount0Min,
			params.amount1Min
		);

		positions[tokenId] = position;
		++totalSupply;
		_mint(params.recipient, tokenId);

		emit AddLiquidity(tokenId, liquidity, amount0, amount1);
	}

	/// Adds liquidity to the position of an existing token, paid by the caller.
	function addLiquidity(AddLiquidityParams calldata params) external returns (uint128 liquidity, uint256 amount0, uint256 amount1)
	{
		(liquidity, amount0, amount1) = _increaseShare(
			params.tokenId,
			_getPosition(params.tokenId),
			params.amount0Desired,
			params.amount1Desired,
			params.amount0Min,
			params.amount1Min
		);

		emit AddLiquidity(params.tokenId, liquidity, amount0, amount1);
	}

	/// Removes liquidity from the position of a token, enforces the minimum amounts and records the freed tokens as owed.
	function removeLiquidity(RemoveLiquidityParams calldata params) external returns (uint256 amount0, uint256 amount1)
	{
		_requireApprovedOrOwner(params.tokenId);

		TokenPosition memory position = _getPosition(params.tokenId);
		Position.Info storage share = shares[params.tokenId];
		if (params.liquidity > share.liquidity) revert NotEnoughLiquidity();

		(amount0, amount1) = IUniswapV3Pool(position.pool).burn(position.lowerTick, position.upperTick, params.liquidity);
		if (amount0 < params.amount0Min || amount1 < params.amount1Min) revert SlippageCheckFailed(amount0, amount1);

		_updateShare(share, position, -int256(uint256(params.liquidity)).toInt128());
		share.tokensOwed0 += uint128(amount0);
		share.tokensOwed1 += uint128(amount1);

		emit RemoveLiquidity(params.tokenId, params.liquidity, amount0, amount1);
	}

	/// Sends the caller tokens owed to the position of a token, up to the requested amounts.
	function collect(CollectParams calldata params) external returns (uint128 amount0, uint128 amount1)
	{
		_requireApprovedOrOwner(params.tokenId);

		TokenPosition memory position = _getPosition(params.tokenId);
		Position.Info storage share = shares[params.tokenId];
		amount0 = uint128(Math.min(params.amount0, share.tokensOwed0));
		amount1 = uint128(Math.min(params.amount1, share.tokensOwed1));

		share.tokensOwed0 -= amount0;
		share.tokensOwed1 -= amount1;

		return IUniswapV3Pool(position.pool).collect(msg.sender, position.lowerTick, position.upperTick, amount0, amount1);
	}

	/// Destroys a token whose position holds no liquidity and is owed nothing.
	function burn(uint256 tokenId) external
	{
		_requireApprovedOrOwner(tokenId);

		Position.Info storage share = shares[tokenId];
		if (share.liquidity > 0 || share.tokensOwed0 > 0 || share.tokensOwed1 > 0) revert PositionNotCleared();

		delete positions[tokenId];
		delete shares[tokenId];
		--totalSupply;
		_burn(tokenId);
	}

	/// Adds liquidity paid by the caller and credits it to a token.
	function _increaseShare(
		uint256 tokenId,
		TokenPosition memory position,
		uint256 amount0Desired,
		uint256 amount1Desired,
		uint256 amount0Min,
		uint256 amount1Min
	) private returns (uint128 liquidity, uint256 amount0, uint256 amount1)
	{
		(liquidity, amount0, amount1) = _addLiquidity(LiquidityRequest({
			pool: IUniswapV3Pool(position.pool),
			owner: address(this),
			lowerTick: position.lowerTick,
			upperTick: position.upperTick,
			amount0Desired: amount0Desired,
			amount1Desired: amount1Desired,
			amount0Min: amount0Min,
			amount1Min: amount1Min
		}));

		_updateShare(shares[tokenId], position, int256(uint256(liquidity)).toInt128());
	}

	/// Credits a share with its fees up to the latest pool update and applies a liquidity change to it.
	function _updateShare(Position.Info storage share, TokenPosition memory position, int128 liquidityDelta) private
	{
		bytes32 key = Position.key(address(this), position.lowerTick, position.upperTick);
		(, uint256 feeGrowthInside0X128, uint256 feeGrowthInside1X128, , ) = IUniswapV3Pool(position.pool).positions(key);

		share.update(liquidityDelta, feeGrowthInside0X128, feeGrowthInside1X128);
	}

	/// Returns the pool, the range and the share of a token in one record.
	function _describePosition(uint256 tokenId) private view returns (OwnedPosition memory)
	{
		TokenPosition memory position = positions[tokenId];
		Position.Info memory share = shares[tokenId];

		return OwnedPosition({
			tokenId: tokenId,
			pool: position.pool,
			lowerTick: position.lowerTick,
			upperTick: position.upperTick,
			liquidity: share.liquidity,
			feeGrowthInside0LastX128: share.feeGrowthInside0LastX128,
			feeGrowthInside1LastX128: share.feeGrowthInside1LastX128,
			tokensOwed0: share.tokensOwed0,
			tokensOwed1: share.tokensOwed1
		});
	}

	/// Returns the pool and the range of a token, and fails when the token does not exist.
	function _getPosition(uint256 tokenId) private view returns (TokenPosition memory position)
	{
		position = positions[tokenId];
		if (position.pool == address(0)) revert WrongToken();
	}

	/// Rejects callers that neither own a token nor have approval to manage it.
	function _requireApprovedOrOwner(uint256 tokenId) private view
	{
		address owner = ownerOf(tokenId);
		if (msg.sender != owner && !isApprovedForAll[owner][msg.sender] && msg.sender != getApproved[tokenId]) revert NotAuthorized();
	}
}
