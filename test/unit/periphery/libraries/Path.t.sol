// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {Test, stdError} from "forge-std/Test.sol";

import {Path} from "../../../../contracts/periphery/libraries/Path.sol";

contract PathTest is Test {
	using Path for bytes;

	address private constant TOKEN_A = address(0xA);
	address private constant TOKEN_B = address(0xB);
	address private constant TOKEN_C = address(0xC);
	address private constant TOKEN_D = address(0xD);

	/// Counts the pools of paths with one, two and three hops.
	function testCountsPools() public pure
	{
		bytes memory one = abi.encodePacked(TOKEN_A, uint24(500), TOKEN_B);
		bytes memory two = abi.encodePacked(one, uint24(3000), TOKEN_C);
		bytes memory three = abi.encodePacked(two, uint24(100), TOKEN_D);

		assertEq(one.numPools(), 1);
		assertEq(two.numPools(), 2);
		assertEq(three.numPools(), 3);
		assertFalse(one.hasMultiplePools());
		assertTrue(two.hasMultiplePools());
		assertTrue(three.hasMultiplePools());
	}

	/// Reads the tokens and the fee of the first and the last pool.
	function testDecodesPoolsAtBothEnds() public pure
	{
		bytes memory path = abi.encodePacked(TOKEN_A, uint24(500), TOKEN_B, uint24(3000), TOKEN_C, uint24(10000), TOKEN_D);

		(address tokenIn, address tokenOut, uint24 fee) = path.decodeFirstPool();
		assertEq(tokenIn, TOKEN_A);
		assertEq(tokenOut, TOKEN_B);
		assertEq(fee, 500);

		(tokenIn, tokenOut, fee) = path.decodeLastPool();
		assertEq(tokenIn, TOKEN_C);
		assertEq(tokenOut, TOKEN_D);
		assertEq(fee, 10000);
	}

	/// Shortens a path by one hop from either end.
	function testShortensPathsFromBothEnds() public pure
	{
		bytes memory first = abi.encodePacked(TOKEN_A, uint24(500), TOKEN_B);
		bytes memory last = abi.encodePacked(TOKEN_B, uint24(3000), TOKEN_C);
		bytes memory path = abi.encodePacked(first, uint24(3000), TOKEN_C);

		assertEq(path.getFirstPool(), first);
		assertEq(path.skipToken(), last);
		assertEq(path.skipLastToken(), first);
	}

	/// Accepts complete paths between two tokens and nothing else.
	function testConnectsTheEndsOfCompletePaths() public pure
	{
		bytes memory one = abi.encodePacked(TOKEN_A, uint24(500), TOKEN_B);
		bytes memory two = abi.encodePacked(one, uint24(3000), TOKEN_C);

		assertTrue(one.connects(TOKEN_A, TOKEN_B));
		assertTrue(two.connects(TOKEN_A, TOKEN_C));
		assertFalse(two.connects(TOKEN_A, TOKEN_B));
		assertFalse(two.connects(TOKEN_B, TOKEN_C));
		assertFalse(bytes("").connects(TOKEN_A, TOKEN_B));
		assertFalse(abi.encodePacked(TOKEN_A).connects(TOKEN_A, TOKEN_A));
		assertFalse(abi.encodePacked(TOKEN_A, uint24(500)).connects(TOKEN_A, TOKEN_B));
		assertFalse(abi.encodePacked(one, TOKEN_C).connects(TOKEN_A, TOKEN_C));
	}

	/// Fails for paths that are too short to describe a pool.
	function testRejectsIncompletePaths() public
	{
		vm.expectRevert(bytes("toAddress_outOfBounds"));
		this.decodeFirstPool(hex"0a");

		vm.expectRevert(bytes("toUint24_outOfBounds"));
		this.decodeFirstPool(abi.encodePacked(TOKEN_A, uint16(500)));

		vm.expectRevert(bytes("toAddress_outOfBounds"));
		this.decodeFirstPool(abi.encodePacked(TOKEN_A, uint24(500)));

		vm.expectRevert(stdError.arithmeticError);
		this.decodeLastPool(abi.encodePacked(TOKEN_A, uint24(500)));
	}

	/// Calls the library in a separate call, so that a test can expect it to fail.
	function decodeFirstPool(bytes memory path) external pure
	{
		path.decodeFirstPool();
	}

	/// Calls the library in a separate call, so that a test can expect it to fail.
	function decodeLastPool(bytes memory path) external pure
	{
		path.decodeLastPool();
	}
}
