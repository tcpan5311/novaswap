// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";

import {NFTRenderer} from "../../../../contracts/periphery/libraries/NFTRenderer.sol";
import {ProtocolFixture} from "../../../helpers/ProtocolFixture.sol";

contract NFTRendererTest is ProtocolFixture {
	address private constant OWNER = address(0x1234);

	/// Describes and draws a position with every fee tier and with negative ticks.
	function testRenderEveryFee() public
	{
		factory.createPool(address(weth), address(usdc), 3000);

		_assertRendering(3000, 84240, 86100, "0.3%", "84240", "86100", "70");
		_assertRendering(500, -520, 520, "0.05%", "-520", "520", "169");
		_assertRendering(100, -5, 5, "0.01%", "-5", "5", "195");
		_assertRendering(10000, -200, 0, "1%", "-200", "0", "193");
	}

	/// Leaves the label empty for a fee that has none.
	function testRenderUnknownFee() public
	{
		factory.createPool(address(weth), address(usdc), 3000);

		_assertRendering(1234, -5, 5, "", "-5", "5", "195");
	}

	/// Renders a position and compares it with the expected description and picture.
	function _assertRendering(
		uint24 fee,
		int24 lowerTick,
		int24 upperTick,
		string memory feeText,
		string memory lowerText,
		string memory upperText,
		string memory hue
	) private view
	{
		string memory actual = NFTRenderer.render(NFTRenderer.RenderParams({
			pool: factory.getPoolAddress(address(weth), address(usdc), 3000),
			owner: OWNER,
			lowerTick: lowerTick,
			upperTick: upperTick,
			fee: fee
		}));

		string memory json = string.concat(
			'{"name":"Uniswap V3 Position","description":"WETH/USDC ',
			feeText,
			", Lower tick: ",
			lowerText,
			", Upper tick: ",
			upperText,
			'","image":"data:image/svg+xml;base64,',
			Base64.encode(bytes(_picture(feeText, lowerText, upperText, hue))),
			'"}'
		);

		assertEq(actual, string.concat("data:application/json;base64,", Base64.encode(bytes(json))));
	}

	/// Returns the expected picture.
	function _picture(
		string memory feeText,
		string memory lowerText,
		string memory upperText,
		string memory hue
	) private pure returns (string memory)
	{
		string memory card = string.concat(
			"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 480'>",
			"<style>.tokens { font: bold 30px sans-serif; }",
			".fee { font: normal 26px sans-serif; }",
			".tick { font: normal 18px sans-serif; }</style>",
			'<rect width="300" height="480" fill="hsl(', hue, ',40%,40%)"/>',
			'<rect x="30" y="30" width="240" height="420" rx="15" ry="15" fill="hsl(', hue, ',100%,50%)" stroke="#000"/>'
		);
		string memory title = string.concat(
			'<rect x="30" y="87" width="240" height="42"/>',
			'<text x="39" y="120" class="tokens" fill="#fff">WETH/USDC</text>',
			'<rect x="30" y="132" width="240" height="30"/>',
			'<text x="39" y="120" dy="36" class="fee" fill="#fff">', feeText, "</text>"
		);
		string memory range = string.concat(
			'<rect x="30" y="342" width="240" height="24"/>',
			'<text x="39" y="360" class="tick" fill="#fff">Lower tick: ', lowerText, "</text>",
			'<rect x="30" y="372" width="240" height="24"/>',
			'<text x="39" y="360" dy="30" class="tick" fill="#fff">Upper tick: ', upperText, "</text></svg>"
		);

		return string.concat(card, title, range);
	}
}
