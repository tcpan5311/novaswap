// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity 0.8.39;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ERC721} from "solmate/src/tokens/ERC721.sol";

abstract contract TokenLists is ERC721 {
	mapping(address => uint256[]) private tokenIdsOf;
	mapping(uint256 => uint256) private places;

	/// Moves a token to another account and from one list of tokens to the other.
	function transferFrom(address from, address to, uint256 tokenId) public override
	{
		super.transferFrom(from, to, tokenId);
		_removeFromList(from, tokenId);
		_addToList(to, tokenId);
	}

	/// Creates a token and adds it to the list of its owner.
	function _mint(address to, uint256 tokenId) internal override
	{
		super._mint(to, tokenId);
		_addToList(to, tokenId);
	}

	/// Destroys a token and takes it off the list of its owner.
	function _burn(uint256 tokenId) internal override
	{
		_removeFromList(ownerOf(tokenId), tokenId);
		super._burn(tokenId);
	}

	/// Returns the tokens in a section of the list of an account, which ends before the second number.
	function _getTokenIds(address owner, uint256 start, uint256 end) internal view returns (uint256[] memory tokenIds)
	{
		uint256[] storage list = tokenIdsOf[owner];
		uint256 last = Math.min(end, list.length);
		uint256 first = Math.min(start, last);

		tokenIds = new uint256[](last - first);
		for (uint256 i = 0; i < tokenIds.length; ++i) {
			tokenIds[i] = list[first + i];
		}
	}

	/// Adds a token to the end of the list of an account.
	function _addToList(address owner, uint256 tokenId) private
	{
		places[tokenId] = tokenIdsOf[owner].length;
		tokenIdsOf[owner].push(tokenId);
	}

	/// Takes a token off the list of an account, where the last one moves into its place.
	function _removeFromList(address owner, uint256 tokenId) private
	{
		uint256[] storage list = tokenIdsOf[owner];
		uint256 place = places[tokenId];
		uint256 lastTokenId = list[list.length - 1];

		list[place] = lastTokenId;
		places[lastTokenId] = place;
		list.pop();
	}
}
