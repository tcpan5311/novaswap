// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

contract UnusualToken {
	enum Reply {
		Nothing,
		Success,
		Failure
	}

	Reply public reply;
	mapping(address => uint256) public balanceOf;

	/// Chooses what the token answers to transfers, where a failure moves nothing.
	function setReply(Reply newReply) external
	{
		reply = newReply;
	}

	/// Gives new tokens to an account.
	function mint(address to, uint256 amount) external
	{
		balanceOf[to] += amount;
	}

	/// Moves tokens of the caller and answers in the chosen way.
	function transfer(address to, uint256 amount) external
	{
		_transfer(msg.sender, to, amount);
	}

	/// Moves tokens without asking for an allowance and answers in the chosen way.
	function transferFrom(address from, address to, uint256 amount) external
	{
		_transfer(from, to, amount);
	}

	/// Accepts every approval, because the token never checks allowances.
	function approve(address, uint256) external pure returns (bool)
	{
		return true;
	}

	/// Moves a positive amount unless the token is set to fail, and answers in the chosen way.
	function _transfer(address from, address to, uint256 amount) private
	{
		require(amount > 0);

		if (reply != Reply.Failure) {
			balanceOf[from] -= amount;
			balanceOf[to] += amount;
		}
		if (reply == Reply.Nothing) return;

		bool success = reply == Reply.Success;
		assembly {
			mstore(0, success)
			return(0, 32)
		}
	}
}
