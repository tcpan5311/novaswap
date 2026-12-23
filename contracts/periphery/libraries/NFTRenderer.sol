// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

import {IUniswapV3Pool} from "../../interfaces/IUniswapV3Pool.sol";

library NFTRenderer {
	struct RenderParams {
		address pool;
		address owner;
		int24 lowerTick;
		int24 upperTick;
		uint24 fee;
	}

	/// Returns the metadata of a position, including its picture, as a data URI.
	function render(RenderParams memory params) internal view returns (string memory)
	{
		string memory pair = string.concat(
			IERC20Metadata(IUniswapV3Pool(params.pool).token0()).symbol(),
			"/",
			IERC20Metadata(IUniswapV3Pool(params.pool).token1()).symbol()
		);

		string memory json = string.concat(
			'{"name":"Uniswap V3 Position","description":"',
			_renderDescription(pair, params),
			'","image":"data:image/svg+xml;base64,',
			Base64.encode(bytes(_renderImage(pair, params))),
			'"}'
		);

		return string.concat("data:application/json;base64,", Base64.encode(bytes(json)));
	}

	/// Returns the sentence that describes a position.
	function _renderDescription(string memory pair, RenderParams memory params) private pure returns (string memory)
	{
		return string.concat(
			pair,
			" ",
			_feeToText(params.fee),
			", Lower tick: ",
			Strings.toStringSigned(params.lowerTick),
			", Upper tick: ",
			Strings.toStringSigned(params.upperTick)
		);
	}

	/// Returns the picture of a position as an SVG document.
	function _renderImage(string memory pair, RenderParams memory params) private pure returns (string memory)
	{
		return string.concat(
			"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 480'>",
			"<style>.tokens { font: bold 30px sans-serif; }",
			".fee { font: normal 26px sans-serif; }",
			".tick { font: normal 18px sans-serif; }</style>",
			_renderBackground(params),
			_renderTop(pair, params.fee),
			_renderBottom(params.lowerTick, params.upperTick),
			"</svg>"
		);
	}

	/// Returns the card behind the text, in a colour derived from the position.
	function _renderBackground(RenderParams memory params) private pure returns (string memory)
	{
		bytes32 key = keccak256(abi.encodePacked(params.owner, params.lowerTick, params.upperTick));
		string memory hue = Strings.toString(uint256(key) % 360);

		return string.concat(
			'<rect width="300" height="480" fill="hsl(',
			hue,
			',40%,40%)"/><rect x="30" y="30" width="240" height="420" rx="15" ry="15" fill="hsl(',
			hue,
			',100%,50%)" stroke="#000"/>'
		);
	}

	/// Returns the lines that show the token pair and the fee.
	function _renderTop(string memory pair, uint24 fee) private pure returns (string memory)
	{
		return string.concat(
			'<rect x="30" y="87" width="240" height="42"/><text x="39" y="120" class="tokens" fill="#fff">',
			pair,
			'</text><rect x="30" y="132" width="240" height="30"/><text x="39" y="120" dy="36" class="fee" fill="#fff">',
			_feeToText(fee),
			"</text>"
		);
	}

	/// Returns the lines that show both ends of the range.
	function _renderBottom(int24 lowerTick, int24 upperTick) private pure returns (string memory)
	{
		return string.concat(
			'<rect x="30" y="342" width="240" height="24"/><text x="39" y="360" class="tick" fill="#fff">Lower tick: ',
			Strings.toStringSigned(lowerTick),
			'</text><rect x="30" y="372" width="240" height="24"/><text x="39" y="360" dy="30" class="tick" fill="#fff">Upper tick: ',
			Strings.toStringSigned(upperTick),
			"</text>"
		);
	}

	/// Returns the label of a fee tier, or an empty text for a tier without one.
	function _feeToText(uint24 fee) private pure returns (string memory)
	{
		if (fee == 100) return "0.01%";
		if (fee == 500) return "0.05%";
		if (fee == 3000) return "0.3%";
		if (fee == 10000) return "1%";
		return "";
	}
}
