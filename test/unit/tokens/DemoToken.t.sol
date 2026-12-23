// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";

import {DemoToken} from "../../../contracts/tokens/DemoToken.sol";
import {PermitFixture} from "../../helpers/PermitFixture.sol";

contract DemoTokenTest is PermitFixture {
	/// Keeps the name, the symbol and the decimals that it was created with.
	function testTokenKeepsItsDescription() public
	{
		DemoToken token = new DemoToken("USD Coin", "USDC", 6, new address[](0));

		assertEq(token.name(), "USD Coin");
		assertEq(token.symbol(), "USDC");
		assertEq(token.decimals(), 6);
		assertEq(token.totalSupply(), 0);
	}

	/// Gives new tokens to any account and counts them in the total supply.
	function testMintCreatesTokens() public
	{
		DemoToken token = new DemoToken("Ether", "ETH", 18, new address[](0));
		address receiver = makeAddr("receiver");

		token.mint(receiver, 5 ether);

		assertEq(token.balanceOf(receiver), 5 ether);
		assertEq(token.totalSupply(), 5 ether);
	}

	/// Lets the trusted contracts move tokens without an approval, and nobody else.
	function testTrustedContractsNeedNoApproval() public
	{
		address[] memory trustedSpenders = new address[](2);
		(trustedSpenders[0], trustedSpenders[1]) = (address(manager), address(nftManager));
		DemoToken token = new DemoToken("Ether", "ETH", 18, trustedSpenders);
		token.mint(holder, 5 ether);

		assertEq(token.allowance(holder, address(manager)), type(uint256).max);
		assertEq(token.allowance(holder, address(nftManager)), type(uint256).max);
		assertEq(token.allowance(holder, trader), 0);

		vm.prank(address(manager));
		token.transferFrom(holder, trader, 2 ether);
		assertEq(token.balanceOf(trader), 2 ether);
		assertEq(token.allowance(holder, address(manager)), type(uint256).max);

		vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, trader, 0, 1));
		vm.prank(trader);
		token.transferFrom(holder, trader, 1);
	}

	/// Accepts the signature of a holder in place of an approval, but only once.
	function testPermitReplacesAnApproval() public
	{
		Signature memory signature = _sign(weth, trader, 3 ether, block.timestamp);

		weth.permit(holder, trader, 3 ether, block.timestamp, signature.v, signature.r, signature.s);
		assertEq(weth.allowance(holder, trader), 3 ether);
		assertEq(weth.nonces(holder), 1);

		vm.prank(trader);
		weth.transferFrom(holder, trader, 3 ether);
		vm.expectRevert(DemoToken.InvalidSignature.selector);
		weth.permit(holder, trader, 3 ether, block.timestamp, signature.v, signature.r, signature.s);
		assertEq(weth.allowance(holder, trader), 0);
	}

	/// Refuses signatures of others, for other amounts, for other blockchains, after their deadline or without any sense.
	function testPermitRejectsInvalidSignatures() public
	{
		uint256 deadline = block.timestamp;
		Signature memory signature = _sign(weth, trader, 3 ether, deadline);

		vm.expectRevert(DemoToken.InvalidSignature.selector);
		weth.permit(provider, trader, 3 ether, deadline, signature.v, signature.r, signature.s);

		vm.expectRevert(DemoToken.InvalidSignature.selector);
		weth.permit(holder, trader, 4 ether, deadline, signature.v, signature.r, signature.s);

		vm.expectRevert(DemoToken.InvalidSignature.selector);
		weth.permit(address(0), trader, 3 ether, deadline, 0, signature.r, signature.s);

		uint256 chainId = block.chainid;
		vm.chainId(chainId + 1);
		vm.expectRevert(DemoToken.InvalidSignature.selector);
		weth.permit(holder, trader, 3 ether, deadline, signature.v, signature.r, signature.s);
		vm.chainId(chainId);

		vm.warp(deadline + 1);
		vm.expectRevert(DemoToken.SignatureExpired.selector);
		weth.permit(holder, trader, 3 ether, deadline, signature.v, signature.r, signature.s);
	}
}
