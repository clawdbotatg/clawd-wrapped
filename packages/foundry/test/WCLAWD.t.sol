// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
import "forge-std/Test.sol";
import "../contracts/WCLAWD.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockCLAWD is ERC20 {
    constructor() ERC20("CLAWD", "CLAWD") { _mint(msg.sender, 100e27); }
}

contract WCLAWDTest is Test {
    WCLAWD public w;
    MockCLAWD public clawd;
    address owner = address(0xBEEF);
    address alice = address(0xA11CE);
    address constant DEAD = 0x000000000000000000000000000000000000dEaD;
    uint256 constant AMT = 1_000_000 * 1e18;

    function setUp() public {
        clawd = new MockCLAWD();
        w = new WCLAWD(address(clawd), 100, owner); // 1%
        clawd.transfer(alice, 10e24);
        vm.prank(alice); clawd.approve(address(w), type(uint256).max);
    }

    function test_Wrap() public {
        vm.prank(alice);
        w.wrap(AMT);
        assertEq(w.balanceOf(alice), AMT);
        assertEq(w.totalWrapped(), AMT);
    }

    function test_Unwrap() public {
        vm.prank(alice); w.wrap(AMT);
        uint256 before = clawd.balanceOf(alice);
        uint256 deadBefore = clawd.balanceOf(DEAD);
        vm.prank(alice); w.unwrap(AMT);
        uint256 burn = AMT * 100 / 10000; // 1%
        assertEq(clawd.balanceOf(alice), before + AMT - burn);
        assertEq(clawd.balanceOf(DEAD), deadBefore + burn);
        assertEq(w.balanceOf(alice), 0);
        assertEq(w.totalBurned(), burn);
    }

    function test_WrapUnwrapRoundTrip() public {
        uint256 start = clawd.balanceOf(alice);
        vm.prank(alice); w.wrap(AMT);
        vm.prank(alice); w.unwrap(AMT);
        uint256 burn = AMT / 100;
        assertEq(clawd.balanceOf(alice), start - burn);
    }

    function test_NameSymbol() public view {
        assertEq(w.name(), "Wrapped CLAWD");
        assertEq(w.symbol(), "wCLAWD");
    }

    function test_RevertZeroWrap() public {
        vm.prank(alice);
        vm.expectRevert("Amount > 0");
        w.wrap(0);
    }

    function test_RevertInsufficientUnwrap() public {
        vm.prank(alice);
        vm.expectRevert("Insufficient wCLAWD");
        w.unwrap(AMT);
    }

    function test_AdminSetBps() public {
        vm.prank(owner);
        w.setUnwrapBurnBps(200);
        assertEq(w.unwrapBurnBps(), 200);
    }
}
