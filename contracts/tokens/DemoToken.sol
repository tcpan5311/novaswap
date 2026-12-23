// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {Nonces} from "@openzeppelin/contracts/utils/Nonces.sol";

contract DemoToken is ERC20, IERC20Permit, EIP712, Nonces {
	bytes32 private constant PERMIT_TYPEHASH =
		keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)");

	uint8 private immutable tokenDecimals;
	mapping(address => bool) private isTrusted;

	error InvalidSignature();
	error SignatureExpired();

	/// Creates a token for test networks whose holders need no approvals for the trusted contracts, which only spend what their caller owns.
	constructor(
		string memory name_,
		string memory symbol_,
		uint8 decimals_,
		address[] memory trustedSpenders
	) ERC20(name_, symbol_) EIP712(name_, "1")
	{
		tokenDecimals = decimals_;
		for (uint256 i = 0; i < trustedSpenders.length; ++i) {
			isTrusted[trustedSpenders[i]] = true;
		}
	}

	/// Returns the value that ties signatures to this token and this blockchain.
	function DOMAIN_SEPARATOR() external view returns (bytes32)
	{
		return _domainSeparatorV4();
	}

	/// Lets a spender move tokens of a holder who has signed this permission.
	function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s) external
	{
		if (block.timestamp > deadline) revert SignatureExpired();

		bytes32 permission = keccak256(abi.encode(PERMIT_TYPEHASH, owner, spender, value, _useNonce(owner), deadline));
		address signer = ecrecover(_hashTypedDataV4(permission), v, r, s);
		if (signer == address(0) || signer != owner) revert InvalidSignature();

		_approve(owner, spender, value);
	}

	/// Gives new tokens to an account.
	function mint(address to, uint256 amount) external
	{
		_mint(to, amount);
	}

	/// Returns how much a spender may move for a holder, which is unlimited for the trusted contracts.
	function allowance(address owner, address spender) public view override returns (uint256)
	{
		return isTrusted[spender] ? type(uint256).max : super.allowance(owner, spender);
	}

	/// Returns the number of decimals in which amounts are displayed.
	function decimals() public view override returns (uint8)
	{
		return tokenDecimals;
	}

	/// Returns the number that the next signature of a holder has to contain.
	function nonces(address owner) public view override(IERC20Permit, Nonces) returns (uint256)
	{
		return super.nonces(owner);
	}
}
