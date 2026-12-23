// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {ISelfPermit} from "../../contracts/interfaces/base/ISelfPermit.sol";
import {DemoToken} from "../../contracts/tokens/DemoToken.sol";
import {RouteFixture} from "./RouteFixture.sol";

abstract contract PermitFixture is RouteFixture {
	struct Signature {
		uint8 v;
		bytes32 r;
		bytes32 s;
	}

	bytes32 private constant PERMIT_TYPEHASH =
		keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)");

	address internal holder;
	uint256 private holderKey;

	/// Creates funded pools and an account that holds tokens, can sign, and has approved nothing.
	function setUp() public virtual override
	{
		super.setUp();

		(holder, holderKey) = makeAddrAndKey("holder");
		weth.mint(holder, 100 ether);
		usdc.mint(holder, 500_000 ether);
	}

	/// Signs the permission of the holder that lets a spender move an amount of a token.
	function _sign(DemoToken token, address spender, uint256 value, uint256 deadline) internal view returns (Signature memory signature)
	{
		bytes32 permission = keccak256(abi.encode(PERMIT_TYPEHASH, holder, spender, value, token.nonces(holder), deadline));
		bytes32 digest = keccak256(abi.encodePacked(hex"1901", token.DOMAIN_SEPARATOR(), permission));

		(signature.v, signature.r, signature.s) = vm.sign(holderKey, digest);
	}

	/// Returns the call that presents a permission of the holder, valid until now, to the spender itself.
	function _permitCall(DemoToken token, address spender, uint256 value) internal view returns (bytes memory)
	{
		return _permitCallWith(token, value, _sign(token, spender, value, block.timestamp));
	}

	/// Returns the call that presents a given signature, valid until now, to the contract that receives the call.
	function _permitCallWith(DemoToken token, uint256 value, Signature memory signature) internal view returns (bytes memory)
	{
		return abi.encodeCall(
			ISelfPermit.selfPermitIfNecessary,
			(address(token), value, block.timestamp, signature.v, signature.r, signature.s)
		);
	}
}
