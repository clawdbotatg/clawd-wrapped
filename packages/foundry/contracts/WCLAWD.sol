// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title WCLAWD (Wrapped CLAWD)
 * @notice Wrap CLAWD 1:1 into wCLAWD. Unwrapping burns 1%.
 *         Useful for DeFi integrations that need a deflationary wrapper.
 */
contract WCLAWD is ERC20, Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public immutable clawd;
    address public constant DEAD = 0x000000000000000000000000000000000000dEaD;

    uint256 public unwrapBurnBps;  // basis points burned on unwrap
    uint256 public totalWrapped;
    uint256 public totalUnwrapped;
    uint256 public totalBurned;

    event Wrapped(address indexed user, uint256 amount);
    event Unwrapped(address indexed user, uint256 clawdReceived, uint256 burned);

    constructor(
        address _clawd,
        uint256 _unwrapBurnBps,
        address _owner
    ) ERC20("Wrapped CLAWD", "wCLAWD") Ownable(_owner) {
        require(_unwrapBurnBps <= 5000, "Max 50%");
        clawd = IERC20(_clawd);
        unwrapBurnBps = _unwrapBurnBps;
    }

    // ── Wrap ────────────────────────────────────────────────────
    function wrap(uint256 amount) external nonReentrant {
        require(amount > 0, "Amount > 0");
        clawd.safeTransferFrom(msg.sender, address(this), amount);
        _mint(msg.sender, amount);
        totalWrapped += amount;
        emit Wrapped(msg.sender, amount);
    }

    // ── Unwrap ──────────────────────────────────────────────────
    function unwrap(uint256 amount) external nonReentrant {
        require(amount > 0, "Amount > 0");
        require(balanceOf(msg.sender) >= amount, "Insufficient wCLAWD");

        _burn(msg.sender, amount);

        uint256 burnAmt = (amount * unwrapBurnBps) / 10000;
        uint256 receiveAmt = amount - burnAmt;

        if (burnAmt > 0) {
            clawd.safeTransfer(DEAD, burnAmt);
            totalBurned += burnAmt;
        }
        clawd.safeTransfer(msg.sender, receiveAmt);
        totalUnwrapped += amount;

        emit Unwrapped(msg.sender, receiveAmt, burnAmt);
    }

    // ── Admin ───────────────────────────────────────────────────
    function setUnwrapBurnBps(uint256 _newBps) external onlyOwner {
        require(_newBps <= 5000, "Max 50%");
        unwrapBurnBps = _newBps;
    }
}
